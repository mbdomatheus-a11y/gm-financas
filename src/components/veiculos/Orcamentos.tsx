import { useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, FileText, Loader2, Paperclip, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { Field } from "@/routes/_authenticated/receitas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { cn } from "@/lib/utils";
import { formatBRL, formatDate, toISODate } from "@/lib/format";
import {
  anexarDocumentoVeiculo,
  aprovarOrcamento,
  criarOrcamento,
  excluirOrcamento,
  mensagemErroVeiculo,
  mudarStatusOrcamento,
  type Orcamento,
} from "@/lib/veiculo-dados";
import {
  TIPOS_EVENTO_VEICULO,
  compararOrcamentos,
  labelTipoEvento,
  type GrupoOrcamentos,
  type OrcamentoRegra,
} from "@/lib/veiculo-regras";
import { numeroBR } from "@/components/veiculos/comum";

const TIPOS_ORCAMENTO = TIPOS_EVENTO_VEICULO.filter((t) => t.value !== "abastecimento");

function novoForm() {
  return {
    tipo: "revisao_preventiva",
    fornecedor: "",
    valor: "",
    data: toISODate(new Date()),
    validade: "",
    descricao: "",
  };
}

export function Orcamentos({
  veiculoId,
  orcamentos,
  documentos,
  kmAtual,
  podeEditar,
  podeExcluir,
  userId,
  onAbrirDocumento,
}: {
  veiculoId: string;
  orcamentos: Orcamento[];
  documentos: any[];
  kmAtual: number | null;
  podeEditar: boolean;
  podeExcluir: boolean;
  userId: string | null;
  onAbrirDocumento: (storagePath: string) => void;
}) {
  const qc = useQueryClient();
  const grupos = useMemo(() => compararOrcamentos(orcamentos), [orcamentos]);
  const decididos = useMemo(() => orcamentos.filter((o) => o.status !== "pendente"), [orcamentos]);
  const docsDe = (id: string) => documentos.filter((d) => d.orcamento_id === id);

  const [aberto, setAberto] = useState(false);
  const [form, setForm] = useState(novoForm);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [aprovando, setAprovando] = useState<{ orcamento: OrcamentoRegra; grupo: GrupoOrcamentos } | null>(null);
  const [aprovacao, setAprovacao] = useState({ data: "", km: "", despesa: false, recusarOutros: true });
  const [enviando, setEnviando] = useState<string | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const atualizar = () => {
    qc.invalidateQueries({ queryKey: ["veiculos"] });
    qc.invalidateQueries({ queryKey: ["despesas"] });
  };

  const salvar = useMutation({
    mutationFn: async () => {
      const valor = numeroBR(form.valor);
      if (form.fornecedor.trim().length < 2) throw new Error("Informe a oficina ou loja.");
      if (valor === null || !(valor >= 0)) throw new Error("Informe o valor do orçamento.");
      if (!form.data) throw new Error("Informe a data.");
      const id = await criarOrcamento(veiculoId, {
        tipo: form.tipo,
        fornecedor: form.fornecedor.trim(),
        valor,
        data: form.data,
        validade: form.validade || null,
        descricao: form.descricao.trim() || null,
      });
      if (arquivo) await anexarDocumentoVeiculo(veiculoId, arquivo, { orcamentoId: id }, userId);
    },
    onSuccess: () => {
      toast.success("Orçamento salvo");
      setAberto(false);
      setArquivo(null);
      atualizar();
    },
    onError: (e: any) => {
      toast.error(mensagemErroVeiculo(e));
      atualizar();
    },
  });

  const aprovar = useMutation({
    mutationFn: async () => {
      if (!aprovando) return;
      const km = numeroBR(aprovacao.km);
      if (!aprovacao.data) throw new Error("Informe a data do serviço.");
      if (km !== null && !(km >= 0)) throw new Error("Confira o km.");
      await aprovarOrcamento(
        aprovando.orcamento,
        {
          data: aprovacao.data,
          km: km !== null ? Math.trunc(km) : null,
          aparecer_em_despesas: aprovacao.despesa,
          recusarOutrosIds: aprovacao.recusarOutros
            ? aprovando.grupo.itens
                .map((i) => i.orcamento.id)
                .filter((id) => id !== aprovando.orcamento.id)
            : [],
        },
        userId,
      );
    },
    onSuccess: () => {
      toast.success("Orçamento aprovado e registrado na manutenção");
      setAprovando(null);
      atualizar();
    },
    onError: (e: any) => {
      toast.error(mensagemErroVeiculo(e));
      atualizar();
    },
  });

  const mudarStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "pendente" | "recusado" }) =>
      mudarStatusOrcamento(id, status),
    onSuccess: atualizar,
    onError: (e: any) => toast.error(mensagemErroVeiculo(e)),
  });

  const excluir = useMutation({
    mutationFn: (o: OrcamentoRegra) => excluirOrcamento(o.id, docsDe(o.id)),
    onSuccess: () => {
      toast.success("Orçamento excluído");
      atualizar();
    },
    onError: (e: any) => toast.error(mensagemErroVeiculo(e)),
  });

  async function anexar(orcamentoId: string, file: File) {
    setEnviando(orcamentoId);
    try {
      await anexarDocumentoVeiculo(veiculoId, file, { orcamentoId }, userId);
      toast.success("Arquivo anexado");
      atualizar();
    } catch (e: any) {
      toast.error(mensagemErroVeiculo(e, "Não foi possível anexar o arquivo"));
    } finally {
      setEnviando(null);
    }
  }

  function anexos(id: string) {
    const docs = docsDe(id);
    if (docs.length === 0) return null;
    return (
      <div className="flex flex-wrap gap-1">
        {docs.map((d) => (
          <Badge
            key={d.id}
            variant="outline"
            className="cursor-pointer gap-1"
            onClick={() => onAbrirDocumento(d.storage_path)}
          >
            <FileText className="size-3" /> <span className="max-w-32 truncate">{d.nome}</span>
          </Badge>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs text-muted-foreground">
          Guarde os orçamentos do mesmo serviço para comparar lado a lado e aprovar um.
        </p>
        {podeEditar && (
          <Button
            size="sm"
            variant="outline"
            className="ml-auto h-8 text-xs"
            onClick={() => {
              setForm(novoForm());
              setArquivo(null);
              setAberto(true);
            }}
          >
            <Plus className="size-3.5" /> Novo orçamento
          </Button>
        )}
      </div>

      {grupos.length === 0 && decididos.length === 0 && (
        <p className="rounded-2xl border border-dashed p-4 text-center text-xs text-muted-foreground">
          Nenhum orçamento guardado.
        </p>
      )}

      {grupos.map((g) => (
        <div key={g.tipo} className="space-y-2">
          <p className="text-sm font-medium">
            {g.label}{" "}
            <span className="text-xs font-normal text-muted-foreground tabular-nums">
              · {g.itens.length} {g.itens.length === 1 ? "orçamento" : "orçamentos"}
              {g.itens.length > 1 ? ` · diferença de ${formatBRL(g.economia)} entre o maior e o menor` : ""}
            </span>
          </p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {g.itens.map(({ orcamento: o, diferenca, menor, vencido }) => (
              <div
                key={o.id}
                className={cn(
                  "flex flex-col gap-2 rounded-xl border p-3 text-xs",
                  menor && g.itens.length > 1 && "border-success/60 bg-success/5",
                )}
              >
                <div>
                  <p className="truncate text-sm font-medium">{o.fornecedor}</p>
                  <p className="text-lg font-semibold tabular-nums">{formatBRL(Number(o.valor))}</p>
                  {g.itens.length > 1 && (
                    <p className={cn("tabular-nums", menor ? "font-medium text-success" : "text-muted-foreground")}>
                      {menor
                        ? "Menor preço"
                        : `${formatBRL(diferenca)} a mais${
                            g.menorValor > 0 ? ` (${Math.round((diferenca / g.menorValor) * 100)}%)` : ""
                          }`}
                    </p>
                  )}
                </div>
                <p className="text-muted-foreground tabular-nums">
                  Recebido em {formatDate(o.data)}
                  {o.validade ? (
                    <span className={cn(vencido && "text-destructive")}>
                      {" "}
                      · {vencido ? "validade vencida em" : "vale até"} {formatDate(o.validade)}
                    </span>
                  ) : null}
                </p>
                {o.descricao && <p className="whitespace-pre-wrap text-muted-foreground">{o.descricao}</p>}
                {anexos(o.id)}
                {podeEditar && (
                  <div className="mt-auto flex flex-wrap items-center gap-1 pt-1">
                    <Button
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => {
                        setAprovando({ orcamento: o, grupo: g });
                        setAprovacao({
                          data: toISODate(new Date()),
                          km: kmAtual != null ? String(kmAtual) : "",
                          despesa: false,
                          recusarOutros: true,
                        });
                      }}
                    >
                      <Check className="size-3" /> Aprovar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      onClick={() => mudarStatus.mutate({ id: o.id, status: "recusado" })}
                    >
                      <X className="size-3" /> Recusar
                    </Button>
                    <input
                      ref={(el) => {
                        inputs.current[o.id] = el;
                      }}
                      type="file"
                      accept=".pdf,image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(ev) => {
                        const file = ev.target.files?.[0];
                        if (file) void anexar(o.id, file);
                        ev.target.value = "";
                      }}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      disabled={enviando === o.id}
                      onClick={() => inputs.current[o.id]?.click()}
                    >
                      {enviando === o.id ? <Loader2 className="size-3 animate-spin" /> : <Paperclip className="size-3" />}{" "}
                      Anexar
                    </Button>
                    {podeExcluir && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="ml-auto size-7 text-muted-foreground hover:text-destructive"
                        onClick={() => excluir.mutate(o)}
                        aria-label="Excluir orçamento"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}

      {decididos.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Já decididos</p>
          {decididos.map((o) => (
            <div key={o.id} className="flex items-start gap-2 rounded-xl border px-3 py-2 text-xs">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-medium">
                  {labelTipoEvento(o.tipo)} · {o.fornecedor}{" "}
                  <span className="font-normal text-muted-foreground tabular-nums">
                    · {formatBRL(Number(o.valor))} · {formatDate(o.data)}
                  </span>
                </p>
                <p className={o.status === "aprovado" ? "text-success" : "text-muted-foreground"}>
                  {o.status === "aprovado" ? "Aprovado, registrado na manutenção" : "Recusado"}
                </p>
                {anexos(o.id)}
              </div>
              {podeEditar && o.status === "recusado" && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  onClick={() => mudarStatus.mutate({ id: o.id, status: "pendente" })}
                >
                  <RotateCcw className="size-3" /> Reabrir
                </Button>
              )}
              {podeExcluir && (
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7 text-muted-foreground hover:text-destructive"
                  onClick={() => excluir.mutate(o)}
                  aria-label="Excluir orçamento"
                >
                  <Trash2 className="size-3.5" />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Novo orçamento</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Serviço" className="sm:col-span-2">
              <Select value={form.tipo} onValueChange={(v) => setForm({ ...form, tipo: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS_ORCAMENTO.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Oficina ou loja">
              <Input value={form.fornecedor} maxLength={80} onChange={(e) => setForm({ ...form, fornecedor: e.target.value })} />
            </Field>
            <Field label="Valor (R$)">
              <Input inputMode="decimal" placeholder="0,00" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} />
            </Field>
            <Field label="Recebido em">
              <Input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} />
            </Field>
            <Field label="Vale até (opcional)">
              <Input type="date" value={form.validade} onChange={(e) => setForm({ ...form, validade: e.target.value })} />
            </Field>
            <Field label="O que está incluído (opcional)" className="sm:col-span-2">
              <Textarea
                rows={2}
                maxLength={300}
                value={form.descricao}
                onChange={(e) => setForm({ ...form, descricao: e.target.value })}
                placeholder="Ex.: pastilhas dianteiras e discos, mão de obra, 6 meses de garantia"
              />
            </Field>
            <Field label="Arquivo do orçamento (opcional)" className="sm:col-span-2">
              <Input
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
              />
            </Field>
          </div>
          <DialogFooter>
            <Button onClick={() => salvar.mutate()} disabled={salvar.isPending}>
              Salvar orçamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!aprovando} onOpenChange={(o) => !o && setAprovando(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Aprovar orçamento</DialogTitle>
          </DialogHeader>
          {aprovando && (
            <div className="grid gap-4 sm:grid-cols-2">
              <p className="text-sm sm:col-span-2">
                {aprovando.orcamento.fornecedor}: {formatBRL(Number(aprovando.orcamento.valor))} em{" "}
                {labelTipoEvento(aprovando.orcamento.tipo).toLowerCase()}. Ele entra no histórico de manutenção.
              </p>
              <Field label="Data do serviço">
                <Input type="date" value={aprovacao.data} onChange={(e) => setAprovacao({ ...aprovacao, data: e.target.value })} />
              </Field>
              <Field label="Km (opcional)">
                <Input inputMode="numeric" value={aprovacao.km} onChange={(e) => setAprovacao({ ...aprovacao, km: e.target.value })} />
              </Field>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <Checkbox checked={aprovacao.despesa} onCheckedChange={(v) => setAprovacao({ ...aprovacao, despesa: !!v })} />
                Mostrar também em Despesas (categoria "Veículo")
              </label>
              {aprovando.grupo.itens.length > 1 && (
                <label className="flex items-center gap-2 text-sm sm:col-span-2">
                  <Checkbox
                    checked={aprovacao.recusarOutros}
                    onCheckedChange={(v) => setAprovacao({ ...aprovacao, recusarOutros: !!v })}
                  />
                  Marcar os outros orçamentos deste serviço como recusados
                </label>
              )}
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => aprovar.mutate()} disabled={aprovar.isPending}>
              Aprovar e registrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
