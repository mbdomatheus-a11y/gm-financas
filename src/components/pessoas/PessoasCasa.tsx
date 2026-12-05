import { useState } from "react";
import { Pencil, Plus, UserMinus, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import {
  useDesativarPessoaCasa,
  usePessoasCasa,
  useSalvarPessoaCasa,
  type PessoaCasa,
} from "@/hooks/usePessoasCasa";
import { dataBR, idadeEmAnos, PARENTESCOS } from "@/lib/saude-regras";

/**
 * 05/12/2026 (Control Tudo): gestão das pessoas da casa (cadastrar, editar, desativar).
 * Usado pelo módulo Saúde e reaproveitável pelos outros módulos. Espelho no app: controlall/src/components/pessoas/pessoas-casa.tsx.
 */
type Form = { id?: string | undefined; nome: string; parentesco: string; nascimento: string };
const VAZIO: Form = { nome: "", parentesco: "", nascimento: "" };
const hojeISO = () => new Date().toLocaleDateString("sv-SE");

export function PessoasCasaDialog({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  const { data: pessoas = [], isLoading } = usePessoasCasa();
  const salvar = useSalvarPessoaCasa();
  const desativar = useDesativarPessoaCasa();
  const [form, setForm] = useState<Form | null>(null);

  function gravar() {
    if (!form) return;
    if (form.nome.trim().length < 2) {
      toast.error("Informe o nome da pessoa.");
      return;
    }
    if (form.nascimento && form.nascimento > hojeISO()) {
      toast.error("A data de nascimento não pode ser no futuro.");
      return;
    }
    salvar.mutate(
      {
        ...(form.id ? { id: form.id } : {}),
        nome: form.nome,
        parentesco: form.parentesco || null,
        nascimento: form.nascimento || null,
      },
      {
        onSuccess: () => {
          toast.success(form.id ? "Pessoa atualizada." : "Pessoa cadastrada.");
          setForm(null);
        },
        onError: (e: any) => toast.error(e?.message ?? "Não foi possível salvar."),
      },
    );
  }

  function remover(p: PessoaCasa) {
    if (!window.confirm(`Desativar ${p.nome}? Os registros já feitos continuam guardados.`)) return;
    desativar.mutate(p.id, {
      onSuccess: () => toast.success("Pessoa desativada."),
      onError: (e: any) => toast.error(e?.message ?? "Não foi possível desativar."),
    });
  }

  return (
    <Dialog
      open={aberto}
      onOpenChange={(v) => {
        if (!v) {
          setForm(null);
          onFechar();
        }
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="size-5 text-primary" /> Pessoas da casa
          </DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">
          Cadastre quem mora com você ou depende de você, inclusive filhos. Nome, parentesco e
          nascimento ficam visíveis para quem faz parte do seu grupo. Os registros de saúde de cada
          pessoa continuam privados.
        </p>

        {form ? (
          <div className="space-y-3 rounded-2xl border p-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Nome</Label>
              <Input
                autoFocus
                value={form.nome}
                maxLength={80}
                onChange={(e) => setForm({ ...form, nome: e.target.value })}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Parentesco</Label>
                <Select
                  value={form.parentesco || "nenhum"}
                  onValueChange={(v) => setForm({ ...form, parentesco: v === "nenhum" ? "" : v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nenhum">Não informar</SelectItem>
                    {PARENTESCOS.map((p) => (
                      <SelectItem key={p} value={p}>
                        {p}
                      </SelectItem>
                    ))}
                    {form.parentesco &&
                      !(PARENTESCOS as readonly string[]).includes(form.parentesco) && (
                        <SelectItem value={form.parentesco}>{form.parentesco}</SelectItem>
                      )}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Nascimento</Label>
                <Input
                  type="date"
                  max={hojeISO()}
                  value={form.nascimento}
                  onChange={(e) => setForm({ ...form, nascimento: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setForm(null)}>
                Cancelar
              </Button>
              <Button disabled={salvar.isPending} onClick={gravar}>
                {salvar.isPending ? "Salvando..." : "Salvar"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {isLoading && <p className="text-sm text-muted-foreground">Carregando...</p>}
            {!isLoading && pessoas.length === 0 && (
              <p className="rounded-2xl border border-dashed p-4 text-center text-sm text-muted-foreground">
                Nenhuma pessoa cadastrada ainda. Você já aparece como "Eu".
              </p>
            )}
            {pessoas.map((p) => {
              const idade = idadeEmAnos(p.nascimento, hojeISO());
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 rounded-xl border p-3"
                >
                  <div className="min-w-0">
                    <b className="block truncate text-sm font-semibold">{p.nome}</b>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {[
                        p.parentesco,
                        p.nascimento
                          ? `${dataBR(p.nascimento)}${idade != null ? ` (${idade} anos)` : ""}`
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Sem detalhes"}
                    </span>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Editar ${p.nome}`}
                      onClick={() =>
                        setForm({
                          id: p.id,
                          nome: p.nome,
                          parentesco: p.parentesco ?? "",
                          nascimento: p.nascimento ?? "",
                        })
                      }
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Desativar ${p.nome}`}
                      disabled={desativar.isPending}
                      onClick={() => remover(p)}
                    >
                      <UserMinus className="size-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!form && (
          <DialogFooter>
            <Button onClick={() => setForm({ ...VAZIO })}>
              <Plus className="size-4" /> Cadastrar pessoa
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Botão pronto que abre a gestão de pessoas. */
export function PessoasCasaBotao({ rotulo = "Pessoas da casa" }: { rotulo?: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setAberto(true)}>
        <Users className="size-4" /> {rotulo}
      </Button>
      <PessoasCasaDialog aberto={aberto} onFechar={() => setAberto(false)} />
    </>
  );
}
