import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Bike, Car, FileText, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { AppLayout } from "@/components/AppLayout";
import { Field } from "@/routes/_authenticated/receitas";
import { Button } from "@/components/ui/button";
import { CompartilharVeiculos } from "@/components/CompartilharModulos";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { appSupabase } from "@/integrations/supabase/app-types";
import { useSession, usePermissoes } from "@/hooks/useAuthData";
import { useVeiculos } from "@/hooks/useFinance";
import { toISODate } from "@/lib/format";
import { alertasDoVeiculo, type AlertaVeiculo } from "@/lib/veiculo-alertas";
import { TIPOS_EVENTO_VEICULO, type TipoEventoVeiculo } from "@/lib/veiculo-eventos";
import { COMBUSTIVEIS, TIPOS_VEICULO, labelCombustivel } from "@/lib/veiculo-regras";
import { mensagemErroVeiculo, registrarEventoVeiculo } from "@/lib/veiculo-dados";
import { PainelVeiculo } from "@/components/veiculos/PainelVeiculo";

export const Route = createFileRoute("/_authenticated/veiculos")({
  head: () => ({
    meta: [
      { title: "Meu veículo | Control ALL" },
      {
        name: "description",
        content:
          "Veículos da casa: plano de manutenção, abastecimento, orçamentos, vencimentos e custo por km.",
      },
      { property: "og:title", content: "Meu veículo | Control ALL" },
      {
        property: "og:description",
        content: "Controle de veículos: manutenção, abastecimento, IPVA, licenciamento, seguro e custos.",
      },
    ],
  }),
  component: VeiculosPage,
});

const schema = z.object({
  nome: z.string().trim().min(2, "Informe um apelido para o veículo").max(80),
  placa: z.string().max(10).nullable(),
  chassi: z.string().max(40).nullable(),
  renavam: z.string().max(20).nullable(),
  marca: z.string().max(40).nullable(),
  modelo: z.string().max(60).nullable(),
  ano: z.number().int().nullable(),
  data_compra: z.string().nullable(),
  km_atual: z.number().int().nonnegative().nullable(),
  km_proxima_troca_oleo: z.number().int().nonnegative().nullable(),
  data_proxima_troca_oleo: z.string().nullable(),
  data_vencimento_ipva: z.string().nullable(),
  data_vencimento_seguro: z.string().nullable(),
  data_vencimento_licenciamento: z.string().nullable(),
  tipo: z.enum(["carro", "moto"]),
  cor: z.string().max(30).nullable(),
  combustivel: z.string().max(20).nullable(),
  motorista_principal: z.string().max(80).nullable(),
  observacoes: z.string().max(500).nullable(),
});

const emptyForm = {
  nome: "",
  placa: "",
  chassi: "",
  renavam: "",
  marca: "",
  modelo: "",
  ano: "",
  data_compra: "",
  km_atual: "",
  km_proxima_troca_oleo: "",
  data_proxima_troca_oleo: "",
  data_vencimento_ipva: "",
  data_vencimento_seguro: "",
  data_vencimento_licenciamento: "",
  tipo: "carro",
  cor: "",
  combustivel: "",
  motorista_principal: "",
  observacoes: "",
};

function faltaColunaNova(erro: any): boolean {
  return ["42703", "PGRST204"].includes(String(erro?.code ?? ""));
}

function urgenciaCor(a: AlertaVeiculo) {
  return a.urgencia === "critica" ? "text-destructive" : "text-warning-foreground dark:text-warning";
}

const eventoSchema = z.object({
  tipo: z.string().min(1, "Selecione o tipo"),
  data: z.string().min(10, "Informe a data"),
  km: z.number().int().nonnegative().nullable(),
  custo: z.number().nonnegative().nullable(),
  descricao: z.string().max(300).nullable(),
  // Bloco 7 (plano-mega-2026-09-14.md): mostrar (ou não) este evento também
  // no painel principal de despesas.
  aparecer_em_despesas: z.boolean(),
  // Só para multa.
  pontos: z.number().int().min(0).max(40).nullable(),
  data_prazo: z.string().nullable(),
});

// Abastecimento tem formulário próprio (aba Abastecimento), com litros e tanque cheio.
const TIPOS_EVENTO_FORM = TIPOS_EVENTO_VEICULO.filter((t) => t.value !== "abastecimento");

const eventoFormVazio = {
  tipo: "troca_oleo" as TipoEventoVeiculo,
  data: toISODate(new Date()),
  km: "",
  custo: "",
  descricao: "",
  aparecer_em_despesas: false,
  pontos: "",
  data_prazo: "",
};

function VeiculosPage() {
  useEffect(() => {
    const abrir = () => abrirNovo();
    window.addEventListener("abrir-novo-veiculo", abrir);
    return () => window.removeEventListener("abrir-novo-veiculo", abrir);
  }, []);
  const qc = useQueryClient();
  const { can } = usePermissoes();
  const { user } = useSession();
  const { data: veiculos = [] } = useVeiculos();

  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<any>(emptyForm);
  const [eventoVeiculoId, setEventoVeiculoId] = useState<string | null>(null);
  const [eventoForm, setEventoForm] = useState<any>(eventoFormVazio);

  function abrirNovo() {
    setEditId(null);
    setForm(emptyForm);
    setOpen(true);
  }

  function abrirEdicao(v: any) {
    if (!can("veiculos", "editar")) return;
    setEditId(v.id);
    setForm({
      nome: v.nome ?? "",
      placa: v.placa ?? "",
      chassi: v.chassi ?? "",
      renavam: v.renavam ?? "",
      marca: v.marca ?? "",
      modelo: v.modelo ?? "",
      ano: v.ano != null ? String(v.ano) : "",
      data_compra: v.data_compra ?? "",
      km_atual: v.km_atual != null ? String(v.km_atual) : "",
      km_proxima_troca_oleo: v.km_proxima_troca_oleo != null ? String(v.km_proxima_troca_oleo) : "",
      data_proxima_troca_oleo: v.data_proxima_troca_oleo ?? "",
      data_vencimento_ipva: v.data_vencimento_ipva ?? "",
      data_vencimento_seguro: v.data_vencimento_seguro ?? "",
      data_vencimento_licenciamento: v.data_vencimento_licenciamento ?? "",
      tipo: v.tipo === "moto" ? "moto" : "carro",
      cor: v.cor ?? "",
      combustivel: v.combustivel ?? "",
      motorista_principal: v.motorista_principal ?? "",
      observacoes: v.observacoes ?? "",
    });
    setOpen(true);
  }

  const salvar = useMutation({
    mutationFn: async () => {
      const parsed = schema.parse({
        nome: form.nome,
        placa: form.placa || null,
        chassi: form.chassi || null,
        renavam: form.renavam || null,
        marca: form.marca || null,
        modelo: form.modelo || null,
        ano: form.ano ? Number(form.ano) : null,
        data_compra: form.data_compra || null,
        km_atual: form.km_atual !== "" ? Number(form.km_atual) : null,
        km_proxima_troca_oleo:
          form.km_proxima_troca_oleo !== "" ? Number(form.km_proxima_troca_oleo) : null,
        data_proxima_troca_oleo: form.data_proxima_troca_oleo || null,
        data_vencimento_ipva: form.data_vencimento_ipva || null,
        data_vencimento_seguro: form.data_vencimento_seguro || null,
        data_vencimento_licenciamento: form.data_vencimento_licenciamento || null,
        tipo: form.tipo === "moto" ? "moto" : "carro",
        cor: form.cor?.trim() || null,
        combustivel: form.combustivel || null,
        motorista_principal: form.motorista_principal || null,
        observacoes: form.observacoes || null,
      });
      // As colunas novas (tipo, cor, combustível, licenciamento) ainda não estão no cliente tipado.
      // Se o SQL novo ainda não rodou, salva sem elas para o cadastro antigo continuar funcionando.
      const { tipo, cor, combustivel, data_vencimento_licenciamento, ...antigos } = parsed;
      const gravar = async (dados: Record<string, unknown>) => {
        if (editId) return (appSupabase as any).from("veiculos").update(dados).eq("id", editId);
        return (appSupabase as any).from("veiculos").insert({ ...dados, created_by: user?.id ?? null });
      };
      let { error } = await gravar(parsed);
      if (error && faltaColunaNova(error)) {
        ({ error } = await gravar(antigos));
        if (!error && (tipo === "moto" || cor || combustivel || data_vencimento_licenciamento)) {
          toast.message("Tipo, cor, combustível e licenciamento ainda não foram ligados no banco.");
        }
      }
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(editId ? "Veículo atualizado" : "Veículo cadastrado");
      setOpen(false);
      setEditId(null);
      setForm(emptyForm);
      qc.invalidateQueries({ queryKey: ["veiculos"] });
    },
    onError: (e: any) => toast.error(e?.errors?.[0]?.message ?? e.message),
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await appSupabase.from("veiculos").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Veículo excluído");
      qc.invalidateQueries({ queryKey: ["veiculos"] });
    },
  });

  const excluirDocumento = useMutation({
    mutationFn: async (doc: { id: string; storage_path: string }) => {
      await supabase.storage.from("anexos").remove([doc.storage_path]);
      const { error } = await appSupabase.from("veiculo_documentos").delete().eq("id", doc.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Documento removido");
      qc.invalidateQueries({ queryKey: ["veiculos"] });
    },
  });

  const salvarEvento = useMutation({
    mutationFn: async () => {
      if (!eventoVeiculoId) return;
      const parsed = eventoSchema.parse({
        tipo: eventoForm.tipo,
        data: eventoForm.data,
        km: eventoForm.km !== "" ? Number(eventoForm.km) : null,
        custo: eventoForm.custo !== "" ? Number(String(eventoForm.custo).replace(",", ".")) : null,
        descricao: eventoForm.descricao || null,
        aparecer_em_despesas: eventoForm.aparecer_em_despesas,
        pontos:
          eventoForm.tipo === "multa" && eventoForm.pontos !== "" ? Number(eventoForm.pontos) : null,
        data_prazo: eventoForm.tipo === "multa" ? eventoForm.data_prazo || null : null,
      });
      await registrarEventoVeiculo(eventoVeiculoId, parsed, user?.id ?? null);
    },
    onSuccess: () => {
      toast.success("Evento registrado");
      setEventoVeiculoId(null);
      setEventoForm(eventoFormVazio);
      qc.invalidateQueries({ queryKey: ["veiculos"] });
      qc.invalidateQueries({ queryKey: ["despesas"] });
    },
    onError: (e: any) => toast.error(mensagemErroVeiculo(e, "Erro ao salvar")),
  });

  const excluirEvento = useMutation({
    mutationFn: async (id: string) => {
      // Se este evento tinha uma despesa espelhada (Bloco 7), remove a
      // despesa (e suas parcelas, por FK cascade) antes de remover o
      // evento — não deixa despesa órfã no painel principal.
      const todosEventos = veiculos.flatMap((v: any) => v.veiculo_eventos ?? []);
      const despesaId = todosEventos.find((e: any) => e.id === id)?.despesa_id;
      if (despesaId) {
        const { error: despesaErr } = await supabase.from("despesas").delete().eq("id", despesaId);
        if (despesaErr) throw despesaErr;
      }
      const { error } = await appSupabase.from("veiculo_eventos").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Evento removido");
      qc.invalidateQueries({ queryKey: ["veiculos"] });
      qc.invalidateQueries({ queryKey: ["despesas"] });
    },
  });

  async function abrirDocumento(storagePath: string) {
    const { data, error } = await supabase.storage
      .from("anexos")
      .createSignedUrl(storagePath, 60 * 5);
    if (error || !data?.signedUrl) {
      toast.error("Não foi possível abrir o documento");
      return;
    }
    window.open(data.signedUrl, "_blank");
  }

  return (
    <AppLayout
      title="Veículo"
      description="Manutenção, abastecimento, orçamentos, vencimentos e custos de cada veículo."
      actions={
        <div className="flex items-center gap-1">
          <CompartilharVeiculos />
          {can("veiculos", "editar") && (
            <Button size="sm" onClick={abrirNovo}>
              <Plus className="size-4" /> Novo veículo
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-6">
        {veiculos.length === 0 && (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-muted">
                <Car className="size-5 text-muted-foreground" />
              </div>
              <p className="text-sm text-muted-foreground">Nenhum veículo cadastrado.</p>
              {can("veiculos", "editar") && (
                <Button size="sm" onClick={abrirNovo}>
                  <Plus className="size-4" /> Novo veículo
                </Button>
              )}
            </CardContent>
          </Card>
        )}
        {veiculos.map((v: any) => {
          const alertas = alertasDoVeiculo(v);
          const documentos = (v.veiculo_documentos ?? []) as any[];
          return (
            <Card key={v.id}>
              <CardContent className="space-y-4 p-6">
                <div className="flex items-start gap-4">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10">
                    {v.tipo === "moto" ? (
                      <Bike className="size-5 text-primary" />
                    ) : (
                      <Car className="size-5 text-primary" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold">{v.nome}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {[v.marca, v.modelo, v.ano].filter(Boolean).join(" ")}
                      {v.cor ? ` · ${v.cor}` : ""}
                      {v.combustivel ? ` · ${labelCombustivel(v.combustivel)}` : ""}
                      {v.placa ? ` · placa ${v.placa}` : ""}
                      {v.motorista_principal ? ` · ${v.motorista_principal}` : ""}
                    </p>
                    {v.km_atual != null && (
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {Number(v.km_atual).toLocaleString("pt-BR")} km
                      </p>
                    )}
                  </div>
                  {can("veiculos", "editar") && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-primary"
                      onClick={() => abrirEdicao(v)}
                      aria-label="Editar veículo"
                    >
                      <Pencil className="size-4" />
                    </Button>
                  )}
                  {can("veiculos", "excluir") && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => excluir.mutate(v.id)}
                      aria-label="Excluir veículo"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>

                {alertas.length > 0 && (
                  <div className="space-y-1.5 rounded-2xl bg-warning/10 p-3">
                    {alertas.map((a, i) => (
                      <p key={i} className={`flex items-center gap-1.5 text-xs ${urgenciaCor(a)}`}>
                        <AlertTriangle className="size-3.5 shrink-0" /> {a.mensagem}
                      </p>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {documentos
                    .filter((d) => !d.evento_id && !d.orcamento_id)
                    .map((d) => (
                      <Badge
                        key={d.id}
                        variant="outline"
                        className="cursor-pointer gap-1"
                        onClick={() => abrirDocumento(d.storage_path)}
                      >
                        <FileText className="size-3" /> {d.nome}
                        {can("veiculos", "excluir") && (
                          <Trash2
                            className="size-3 text-muted-foreground hover:text-destructive"
                            onClick={(e) => {
                              e.stopPropagation();
                              excluirDocumento.mutate(d);
                            }}
                          />
                        )}
                      </Badge>
                    ))}
                </div>

                <PainelVeiculo
                  veiculo={v}
                  podeEditar={can("veiculos", "editar")}
                  podeExcluir={can("veiculos", "excluir")}
                  userId={user?.id ?? null}
                  onNovoEvento={(tipo) => {
                    setEventoVeiculoId(v.id);
                    setEventoForm({
                      ...eventoFormVazio,
                      tipo: tipo ?? eventoFormVazio.tipo,
                      km: v.km_atual != null ? String(v.km_atual) : "",
                    });
                  }}
                  onExcluirEvento={(id) => excluirEvento.mutate(id)}
                  onAbrirDocumento={abrirDocumento}
                  onExcluirDocumento={(doc) => excluirDocumento.mutate(doc)}
                />
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) {
            setEditId(null);
            setForm(emptyForm);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editId ? "Editar veículo" : "Novo veículo"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Apelido do veículo" className="sm:col-span-2">
              <Input
                value={form.nome}
                onChange={(e) => setForm({ ...form, nome: e.target.value })}
                placeholder="Ex.: Carro do Guilherme"
              />
            </Field>
            <Field label="Tipo">
              <Select value={form.tipo} onValueChange={(v) => setForm({ ...form, tipo: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS_VEICULO.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Combustível">
              <Select
                value={form.combustivel || "nao_informado"}
                onValueChange={(v) => setForm({ ...form, combustivel: v === "nao_informado" ? "" : v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nao_informado">Não informado</SelectItem>
                  {COMBUSTIVEIS.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Marca">
              <Input
                value={form.marca}
                onChange={(e) => setForm({ ...form, marca: e.target.value })}
              />
            </Field>
            <Field label="Modelo">
              <Input
                value={form.modelo}
                onChange={(e) => setForm({ ...form, modelo: e.target.value })}
              />
            </Field>
            <Field label="Ano">
              <Input
                inputMode="numeric"
                value={form.ano}
                onChange={(e) => setForm({ ...form, ano: e.target.value })}
              />
            </Field>
            <Field label="Cor">
              <Input
                value={form.cor}
                maxLength={30}
                onChange={(e) => setForm({ ...form, cor: e.target.value })}
              />
            </Field>
            <Field label="Placa">
              <Input
                value={form.placa}
                onChange={(e) => setForm({ ...form, placa: e.target.value })}
              />
            </Field>
            <Field label="Chassi (opcional)">
              <Input
                value={form.chassi}
                onChange={(e) => setForm({ ...form, chassi: e.target.value })}
              />
            </Field>
            <Field label="Renavam">
              <Input
                value={form.renavam}
                onChange={(e) => setForm({ ...form, renavam: e.target.value })}
              />
            </Field>
            <Field label="Data da compra">
              <Input
                type="date"
                value={form.data_compra}
                onChange={(e) => setForm({ ...form, data_compra: e.target.value })}
              />
            </Field>
            <Field label="Motorista principal">
              <Input
                value={form.motorista_principal}
                onChange={(e) => setForm({ ...form, motorista_principal: e.target.value })}
              />
            </Field>
            <Field label="KM atual">
              <Input
                inputMode="numeric"
                value={form.km_atual}
                onChange={(e) => setForm({ ...form, km_atual: e.target.value })}
              />
            </Field>
            <Field label="KM da próxima troca de óleo">
              <Input
                inputMode="numeric"
                value={form.km_proxima_troca_oleo}
                onChange={(e) => setForm({ ...form, km_proxima_troca_oleo: e.target.value })}
              />
            </Field>
            <Field label="Data da próxima troca de óleo">
              <Input
                type="date"
                value={form.data_proxima_troca_oleo}
                onChange={(e) => setForm({ ...form, data_proxima_troca_oleo: e.target.value })}
              />
            </Field>
            <Field label="Vencimento do IPVA">
              <Input
                type="date"
                value={form.data_vencimento_ipva}
                onChange={(e) => setForm({ ...form, data_vencimento_ipva: e.target.value })}
              />
            </Field>
            <Field label="Vencimento do licenciamento">
              <Input
                type="date"
                value={form.data_vencimento_licenciamento}
                onChange={(e) => setForm({ ...form, data_vencimento_licenciamento: e.target.value })}
              />
            </Field>
            <Field label="Vencimento do seguro">
              <Input
                type="date"
                value={form.data_vencimento_seguro}
                onChange={(e) => setForm({ ...form, data_vencimento_seguro: e.target.value })}
              />
            </Field>
            <Field label="Observações" className="sm:col-span-2">
              <Textarea
                rows={2}
                value={form.observacoes}
                onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
              />
            </Field>
          </div>
          <DialogFooter>
            <Button onClick={() => salvar.mutate()} disabled={salvar.isPending}>
              {editId ? "Salvar alterações" : "Salvar veículo"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!eventoVeiculoId}
        onOpenChange={(o) => {
          if (!o) {
            setEventoVeiculoId(null);
            setEventoForm(eventoFormVazio);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Novo evento do veículo</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tipo" className="sm:col-span-2">
              <Select
                value={eventoForm.tipo}
                onValueChange={(v) => setEventoForm({ ...eventoForm, tipo: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS_EVENTO_FORM.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Data">
              <Input
                type="date"
                value={eventoForm.data}
                onChange={(e) => setEventoForm({ ...eventoForm, data: e.target.value })}
              />
            </Field>
            <Field label="KM (opcional)">
              <Input
                inputMode="numeric"
                value={eventoForm.km}
                onChange={(e) => setEventoForm({ ...eventoForm, km: e.target.value })}
              />
            </Field>
            <Field label="Custo (opcional)" className="sm:col-span-2">
              <Input
                inputMode="decimal"
                placeholder="0,00"
                value={eventoForm.custo}
                onChange={(e) => setEventoForm({ ...eventoForm, custo: e.target.value })}
              />
            </Field>
            {eventoForm.tipo === "multa" && (
              <>
                <Field label="Pontos na carteira (opcional)">
                  <Input
                    inputMode="numeric"
                    value={eventoForm.pontos}
                    onChange={(e) => setEventoForm({ ...eventoForm, pontos: e.target.value })}
                  />
                </Field>
                <Field label="Prazo para pagar ou recorrer">
                  <Input
                    type="date"
                    value={eventoForm.data_prazo}
                    onChange={(e) => setEventoForm({ ...eventoForm, data_prazo: e.target.value })}
                  />
                </Field>
              </>
            )}
            <Field label="Descrição (opcional)" className="sm:col-span-2">
              <Textarea
                rows={2}
                value={eventoForm.descricao}
                onChange={(e) => setEventoForm({ ...eventoForm, descricao: e.target.value })}
                placeholder="Ex.: Óleo 5W30 + filtro, oficina do Zé"
              />
            </Field>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <Checkbox
                checked={eventoForm.aparecer_em_despesas}
                onCheckedChange={(v) => setEventoForm({ ...eventoForm, aparecer_em_despesas: !!v })}
              />
              Mostrar também no painel principal de Despesas (categoria "Veículo")
            </label>
          </div>
          <DialogFooter>
            <Button onClick={() => salvarEvento.mutate()} disabled={salvarEvento.isPending}>
              Salvar evento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
