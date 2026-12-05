import { useEffect, useState } from "react";
import { Copy, HeartPulse, Pencil, Plus, Save, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { useSalvarFicha, type Ficha, type FichaEntrada } from "@/hooks/useSaude";
import {
  contatosDaFicha,
  PESSOA_COMPARTILHADO,
  pessoaIdParaSalvar,
  textoFichaEmergencia,
  TIPOS_SANGUINEOS,
} from "@/lib/saude-regras";

const hojeISO = () => new Date().toLocaleDateString("sv-SE");

function paraForm(ficha: Ficha | null, pessoaId: string | null): FichaEntrada {
  return {
    id: ficha?.id,
    pessoaId,
    tipo_sanguineo: ficha?.tipo_sanguineo ?? "",
    alergias: ficha?.alergias ?? "",
    condicoes: ficha?.condicoes ?? "",
    medicamentos: ficha?.medicamentos ?? "",
    plano_operadora: ficha?.plano_operadora ?? "",
    plano_carteirinha: ficha?.plano_carteirinha ?? "",
    contatos: contatosDaFicha(ficha?.contatos_emergencia),
    observacao: ficha?.observacao ?? "",
    compartilhar: ficha?.compartilhado_grupo ?? false,
  };
}

/** Ficha de saúde da pessoa escolhida: o essencial para uma emergência. Só mostra o que foi escrito. */
export function FichaSaude({
  pessoaChave,
  nome,
  nascimento,
  ficha,
  meuId,
  bloqueada,
}: {
  pessoaChave: string;
  nome: string;
  nascimento: string | null;
  ficha: Ficha | null;
  meuId: string | null;
  /** Tabela ainda não existe no banco. */
  bloqueada: boolean;
}) {
  const salvar = useSalvarFicha();
  const [form, setForm] = useState<FichaEntrada | null>(null);
  useEffect(() => setForm(null), [pessoaChave]);

  const deOutro = !!ficha && !!meuId && ficha.user_id !== meuId;
  const podeEditar = !bloqueada && !deOutro && pessoaChave !== PESSOA_COMPARTILHADO;
  const contatos = contatosDaFicha(ficha?.contatos_emergencia);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(textoFichaEmergencia(nome, nascimento, ficha, hojeISO()));
      toast.success("Ficha copiada.");
    } catch {
      toast.error("Não foi possível copiar.");
    }
  }

  function gravar() {
    if (!form) return;
    salvar.mutate(form, {
      onSuccess: () => {
        toast.success("Ficha salva.");
        setForm(null);
      },
      onError: (e: any) => toast.error(e?.message ?? "Não foi possível salvar a ficha."),
    });
  }

  const campo = (rotulo: string, valor: string | null | undefined) => (
    <div>
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className="whitespace-pre-wrap text-sm">{valor?.trim() || "Não informado"}</dd>
    </div>
  );

  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <HeartPulse className="size-5 text-primary" /> Ficha de saúde de {nome}
          </h2>
          {!form && (
            <div className="flex gap-2">
              {ficha && (
                <Button variant="outline" size="sm" onClick={copiar}>
                  <Copy className="size-4" /> Copiar ficha
                </Button>
              )}
              {podeEditar && (
                <Button
                  size="sm"
                  onClick={() => setForm(paraForm(ficha, pessoaIdParaSalvar(pessoaChave)))}
                >
                  <Pencil className="size-4" /> {ficha ? "Editar" : "Preencher"}
                </Button>
              )}
            </div>
          )}
        </div>

        {bloqueada && (
          <p className="text-sm text-muted-foreground">
            A ficha de saúde ainda não está disponível nesta conta.
          </p>
        )}

        {!form &&
          !bloqueada &&
          (ficha ? (
            <>
              <dl className="grid gap-4 sm:grid-cols-2">
                {campo("Tipo sanguíneo", ficha.tipo_sanguineo)}
                {campo(
                  "Plano de saúde",
                  [
                    ficha.plano_operadora,
                    ficha.plano_carteirinha ? `carteirinha ${ficha.plano_carteirinha}` : "",
                  ]
                    .filter(Boolean)
                    .join(", "),
                )}
                {campo("Alergias", ficha.alergias)}
                {campo("Condições de saúde", ficha.condicoes)}
                {campo("Medicamentos de uso contínuo", ficha.medicamentos)}
                {campo("Observações", ficha.observacao)}
              </dl>
              <div>
                <p className="text-xs text-muted-foreground">Contatos de emergência</p>
                {contatos.length === 0 ? (
                  <p className="text-sm">Não informado</p>
                ) : (
                  <ul className="mt-1 space-y-1">
                    {contatos.map((c, i) => (
                      <li key={i} className="text-sm">
                        <b className="font-semibold">{c.nome || "Sem nome"}</b>
                        {c.parentesco ? ` (${c.parentesco})` : ""}
                        {c.telefone && (
                          <>
                            {" "}
                            ·{" "}
                            <a
                              className="text-primary underline"
                              href={`tel:${c.telefone.replace(/[^\d+]/g, "")}`}
                            >
                              {c.telefone}
                            </a>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {deOutro
                  ? "Ficha compartilhada com você por outra pessoa do grupo."
                  : ficha.compartilhado_grupo
                    ? "Compartilhada com a família."
                    : "Privada: só você vê esta ficha."}
              </p>
            </>
          ) : (
            <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              Ainda não há ficha para {nome}. Vale preencher tipo sanguíneo, alergias, medicamentos
              e um contato de emergência.
            </p>
          ))}

        {form && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Tipo sanguíneo</Label>
                <Select
                  value={form.tipo_sanguineo || "nao"}
                  onValueChange={(v) => setForm({ ...form, tipo_sanguineo: v === "nao" ? "" : v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nao">Não sei</SelectItem>
                    {TIPOS_SANGUINEOS.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Operadora do plano</Label>
                <Input
                  value={form.plano_operadora}
                  maxLength={80}
                  onChange={(e) => setForm({ ...form, plano_operadora: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Número da carteirinha</Label>
                <Input
                  value={form.plano_carteirinha}
                  maxLength={40}
                  onChange={(e) => setForm({ ...form, plano_carteirinha: e.target.value })}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Alergias</Label>
                <Textarea
                  rows={2}
                  value={form.alergias}
                  onChange={(e) => setForm({ ...form, alergias: e.target.value })}
                  placeholder="Ex.: dipirona, amendoim"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Condições de saúde</Label>
                <Textarea
                  rows={2}
                  value={form.condicoes}
                  onChange={(e) => setForm({ ...form, condicoes: e.target.value })}
                  placeholder="Ex.: asma, diabetes"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Medicamentos de uso contínuo</Label>
                <Textarea
                  rows={2}
                  value={form.medicamentos}
                  onChange={(e) => setForm({ ...form, medicamentos: e.target.value })}
                  placeholder="Nome e dose, um por linha"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Observações</Label>
                <Textarea
                  rows={2}
                  value={form.observacao}
                  onChange={(e) => setForm({ ...form, observacao: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2 rounded-2xl border p-4">
              <div className="flex items-center justify-between gap-3">
                <b className="text-sm font-semibold">Contatos de emergência</b>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={form.contatos.length >= 6}
                  onClick={() =>
                    setForm({
                      ...form,
                      contatos: [...form.contatos, { nome: "", telefone: "", parentesco: "" }],
                    })
                  }
                >
                  <Plus className="size-4" /> Contato
                </Button>
              </div>
              {form.contatos.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Nenhum contato. Inclua pelo menos um.
                </p>
              )}
              {form.contatos.map((c, i) => {
                const mudar = (parte: Partial<typeof c>) =>
                  setForm({
                    ...form,
                    contatos: form.contatos.map((x, j) => (j === i ? { ...x, ...parte } : x)),
                  });
                return (
                  <div key={i} className="grid gap-2 sm:grid-cols-[1.3fr_1fr_1fr_auto]">
                    <Input
                      placeholder="Nome"
                      value={c.nome}
                      onChange={(e) => mudar({ nome: e.target.value })}
                    />
                    <Input
                      placeholder="Telefone"
                      type="tel"
                      value={c.telefone}
                      onChange={(e) => mudar({ telefone: e.target.value })}
                    />
                    <Input
                      placeholder="Parentesco"
                      value={c.parentesco}
                      onChange={(e) => mudar({ parentesco: e.target.value })}
                    />
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Remover contato"
                      onClick={() =>
                        setForm({ ...form, contatos: form.contatos.filter((_, j) => j !== i) })
                      }
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                );
              })}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={form.compartilhar}
                onCheckedChange={(v) => setForm({ ...form, compartilhar: v === true })}
              />{" "}
              Compartilhar esta ficha com a família
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setForm(null)}>
                Cancelar
              </Button>
              <Button disabled={salvar.isPending} onClick={gravar}>
                <Save className="size-4" /> {salvar.isPending ? "Salvando..." : "Salvar ficha"}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
