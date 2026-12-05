import { useEffect, useRef, useState } from "react";
import { Paperclip } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  useSalvarConsulta,
  useSalvarEvento,
  useSalvarExame,
  type Consulta,
  type EventoSaude,
  type Exame,
} from "@/hooks/useSaude";
import {
  chavePessoa,
  descricaoDespesaSaude,
  erroArquivoSaude,
  nomePessoa,
  numeroDoTexto,
  PESSOA_EU,
  pessoaIdParaSalvar,
  TIPOS_EVENTO_SAUDE,
  type TipoEventoSaude,
} from "@/lib/saude-regras";

export type AlvoRegistro =
  | { tipo: "consulta"; registro?: Consulta }
  | { tipo: "evento"; registro?: EventoSaude }
  | { tipo: "exame"; registro: Exame };

type Form = {
  pessoa: string;
  data: string;
  titulo: string;
  tipoEvento: TipoEventoSaude;
  especialidade: string;
  profissional: string;
  motivo: string;
  local: string;
  laboratorio: string;
  medico: string;
  anotacoes: string;
  valor: string;
  retorno: string;
  compartilhar: boolean;
  lancar: boolean;
  descricaoDespesa: string;
  arquivo: File | null;
};

const hojeISO = () => new Date().toLocaleDateString("sv-SE");
const valorTexto = (v: unknown) =>
  v == null || v === "" ? "" : String(Number(v).toFixed(2)).replace(".", ",");

function formInicial(alvo: AlvoRegistro, pessoaPadrao: string, meuId: string | null): Form {
  const r: any = alvo.registro ?? null;
  return {
    pessoa: r ? chavePessoa(r, meuId) : pessoaPadrao,
    data: (alvo.tipo === "exame" ? r?.data_exame : r?.data) ?? (r ? "" : hojeISO()),
    titulo: r?.titulo ?? "",
    tipoEvento: (TIPOS_EVENTO_SAUDE.find((t) => t.value === r?.tipo)?.value ??
      "vacina") as TipoEventoSaude,
    especialidade: r?.especialidade ?? "",
    profissional: r?.profissional ?? "",
    motivo: r?.motivo ?? "",
    local: r?.local ?? "",
    laboratorio: r?.laboratorio ?? "",
    medico: r?.medico_solicitante ?? "",
    anotacoes: r?.anotacoes ?? "",
    valor: valorTexto(r?.valor),
    retorno: r?.retorno_previsto ?? "",
    compartilhar: !!r?.compartilhado_grupo,
    lancar: !!r?.despesa_id,
    descricaoDespesa: "",
    arquivo: null,
  };
}

/** Formulário único de consulta, de outro evento (vacina, cirurgia, internação) e de edição dos dados de um exame. */
export function RegistroSaudeDialog({
  alvo,
  pessoaPadrao,
  pessoas,
  meuId,
  onFechar,
}: {
  alvo: AlvoRegistro | null;
  pessoaPadrao: string;
  pessoas: { id: string; nome: string }[];
  meuId: string | null;
  onFechar: () => void;
}) {
  const salvarConsulta = useSalvarConsulta();
  const salvarEvento = useSalvarEvento();
  const salvarExame = useSalvarExame();
  const inputArquivo = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<Form | null>(null);
  useEffect(() => {
    setForm(
      alvo
        ? formInicial(
            alvo,
            pessoaPadrao === PESSOA_EU || pessoas.some((p) => p.id === pessoaPadrao)
              ? pessoaPadrao
              : PESSOA_EU,
            meuId,
          )
        : null,
    );
  }, [alvo]);
  if (!alvo || !form) return null;

  const tipo = alvo.tipo;
  const editando = !!alvo.registro;
  const salvando = salvarConsulta.isPending || salvarEvento.isPending || salvarExame.isPending;
  const set = (parte: Partial<Form>) => setForm({ ...form, ...parte });
  const nome = nomePessoa(form.pessoa, pessoas);
  const tituloDespesa =
    tipo === "consulta"
      ? form.especialidade.trim()
        ? `Consulta: ${form.especialidade.trim()}`
        : "Consulta"
      : form.titulo.trim() || "Saúde";
  const descricaoSugerida = descricaoDespesaSaude(tituloDespesa, nome);
  const chavesPessoa = [PESSOA_EU, ...pessoas.map((p) => p.id)];
  if (!chavesPessoa.includes(form.pessoa)) chavesPessoa.push(form.pessoa);

  function escolherArquivo(files: FileList | null) {
    const a = files?.[0];
    if (!a) return;
    const erro = erroArquivoSaude(a.type, a.size);
    if (erro) toast.error(erro);
    else set({ arquivo: a });
    if (inputArquivo.current) inputArquivo.current.value = "";
  }

  function gravar() {
    if (!form || !alvo) return;
    const valor = form.valor.trim() ? numeroDoTexto(form.valor) : null;
    if (form.valor.trim() && valor == null) {
      toast.error("Confira o valor.");
      return;
    }
    if (form.retorno && form.data && form.retorno < form.data) {
      toast.error("O retorno previsto não pode ser antes da consulta.");
      return;
    }
    const pessoaId = pessoaIdParaSalvar(form.pessoa);
    const fim = {
      onSuccess: () => {
        toast.success("Registro salvo.");
        onFechar();
      },
      onError: (e: any) => toast.error(e?.message ?? "Não foi possível salvar."),
    };
    const despesa = {
      lancarDespesa: form.lancar,
      descricaoDespesa: form.descricaoDespesa.trim() || descricaoSugerida,
    };
    if (alvo.tipo === "consulta") {
      salvarConsulta.mutate(
        {
          id: alvo.registro?.id,
          pessoaId,
          data: form.data,
          especialidade: form.especialidade,
          profissional: form.profissional,
          motivo: form.motivo,
          anotacoes: form.anotacoes,
          valor,
          retorno: form.retorno,
          compartilhar: form.compartilhar,
          arquivo: form.arquivo,
          ...despesa,
          anterior: alvo.registro
            ? {
                despesa_id: alvo.registro.despesa_id,
                arquivo_path: alvo.registro.arquivo_path ?? null,
              }
            : null,
        },
        fim,
      );
    } else if (alvo.tipo === "evento") {
      salvarEvento.mutate(
        {
          id: alvo.registro?.id,
          pessoaId,
          tipo: form.tipoEvento,
          data: form.data,
          titulo: form.titulo,
          local: form.local,
          anotacoes: form.anotacoes,
          valor,
          compartilhar: form.compartilhar,
          arquivo: form.arquivo,
          ...despesa,
          anterior: alvo.registro
            ? {
                despesa_id: alvo.registro.despesa_id,
                arquivo_path: alvo.registro.arquivo_path ?? null,
              }
            : null,
        },
        fim,
      );
    } else {
      salvarExame.mutate(
        {
          id: alvo.registro.id,
          titulo: form.titulo,
          laboratorio: form.laboratorio,
          medico: form.medico,
          data: form.data,
          valor,
          pessoaId,
          compartilhar: form.compartilhar,
          arquivo: form.arquivo,
        },
        fim,
      );
    }
  }

  const campo = (rotulo: string, filho: React.ReactNode, classe = "") => (
    <div className={`space-y-1.5 ${classe}`}>
      <Label className="text-xs">{rotulo}</Label>
      {filho}
    </div>
  );
  const anexoAtual = alvo.registro?.arquivo_path
    ? ((alvo.registro as any).arquivo_nome ?? "arquivo anexado")
    : "";

  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) onFechar();
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {tipo === "consulta"
              ? editando
                ? "Editar consulta"
                : "Nova consulta"
              : tipo === "evento"
                ? editando
                  ? "Editar evento"
                  : "Novo evento de saúde"
                : "Editar exame"}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          {campo(
            "Pessoa",
            <Select value={form.pessoa} onValueChange={(v) => set({ pessoa: v })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {chavesPessoa.map((c) => (
                  <SelectItem key={c} value={c}>
                    {nomePessoa(c, pessoas)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>,
          )}
          {campo(
            "Data",
            <Input type="date" value={form.data} onChange={(e) => set({ data: e.target.value })} />,
          )}

          {tipo === "evento" &&
            campo(
              "Tipo",
              <Select
                value={form.tipoEvento}
                onValueChange={(v) => set({ tipoEvento: v as TipoEventoSaude })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS_EVENTO_SAUDE.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>,
            )}
          {tipo !== "consulta" &&
            campo(
              "Título",
              <Input
                value={form.titulo}
                maxLength={120}
                placeholder={tipo === "evento" ? "Ex.: Vacina da gripe" : "Ex.: Hemograma"}
                onChange={(e) => set({ titulo: e.target.value })}
              />,
            )}
          {tipo === "evento" &&
            campo(
              "Local",
              <Input
                value={form.local}
                maxLength={120}
                onChange={(e) => set({ local: e.target.value })}
              />,
            )}

          {tipo === "consulta" &&
            campo(
              "Especialidade",
              <Input
                value={form.especialidade}
                maxLength={80}
                placeholder="Ex.: Pediatria"
                onChange={(e) => set({ especialidade: e.target.value })}
              />,
            )}
          {tipo === "consulta" &&
            campo(
              "Profissional",
              <Input
                value={form.profissional}
                maxLength={120}
                onChange={(e) => set({ profissional: e.target.value })}
              />,
            )}
          {tipo === "consulta" &&
            campo(
              "Motivo",
              <Input
                value={form.motivo}
                maxLength={160}
                onChange={(e) => set({ motivo: e.target.value })}
              />,
              "sm:col-span-2",
            )}

          {tipo === "exame" &&
            campo(
              "Laboratório",
              <Input
                value={form.laboratorio}
                maxLength={120}
                onChange={(e) => set({ laboratorio: e.target.value })}
              />,
            )}
          {tipo === "exame" &&
            campo(
              "Médico solicitante",
              <Input
                value={form.medico}
                maxLength={120}
                onChange={(e) => set({ medico: e.target.value })}
              />,
            )}

          {tipo !== "exame" &&
            campo(
              "Anotações",
              <Textarea
                rows={3}
                value={form.anotacoes}
                onChange={(e) => set({ anotacoes: e.target.value })}
              />,
              "sm:col-span-2",
            )}
          {campo(
            "Valor pago (opcional)",
            <Input
              inputMode="decimal"
              placeholder="0,00"
              value={form.valor}
              onChange={(e) => set({ valor: e.target.value })}
            />,
          )}
          {tipo === "consulta" &&
            campo(
              "Retorno previsto",
              <Input
                type="date"
                value={form.retorno}
                onChange={(e) => set({ retorno: e.target.value })}
              />,
            )}

          <div className="space-y-2 sm:col-span-2">
            <input
              ref={inputArquivo}
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => escolherArquivo(e.target.files)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => inputArquivo.current?.click()}
            >
              <Paperclip className="size-4" />{" "}
              {form.arquivo || anexoAtual ? "Trocar anexo" : "Anexar PDF ou imagem"}
            </Button>
            {(form.arquivo || anexoAtual) && (
              <p className="truncate text-xs text-muted-foreground">
                Anexo: {form.arquivo?.name ?? anexoAtual}
              </p>
            )}
          </div>

          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <Checkbox
              checked={form.compartilhar}
              onCheckedChange={(v) => set({ compartilhar: v === true })}
            />{" "}
            Compartilhar este registro com a família
          </label>

          {tipo !== "exame" && (
            <div className="space-y-2 rounded-xl border p-3 sm:col-span-2">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={form.lancar}
                  onCheckedChange={(v) => set({ lancar: v === true })}
                />{" "}
                Lançar o valor como despesa em Finanças
              </label>
              {form.lancar && (
                <>
                  {campo(
                    "Descrição da despesa",
                    <Input
                      value={form.descricaoDespesa}
                      maxLength={120}
                      placeholder={descricaoSugerida}
                      onChange={(e) => set({ descricaoDespesa: e.target.value })}
                    />,
                  )}
                  <p className="text-xs text-muted-foreground">
                    A despesa entra na categoria Saúde e aparece para quem divide as finanças com
                    você, com essa descrição. Se preferir discrição, escreva algo genérico. Precisa
                    ter valor.
                  </p>
                </>
              )}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onFechar}>
            Cancelar
          </Button>
          <Button disabled={salvando} onClick={gravar}>
            {salvando ? "Salvando..." : "Salvar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
