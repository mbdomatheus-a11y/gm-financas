import { useState } from "react";
import { Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useExcluirDataFamilia, useSalvarDataFamilia } from "@/hooks/useDatasFamilia";
import { usePessoasCasa, useSalvarPessoaCasa } from "@/hooks/usePessoasCasa";
import {
  LEMBRETES_PADRAO,
  TIPOS_DATA_FAMILIA,
  dataValida,
  lerLembretes,
  textoAntecedencia,
  validarDataFamilia,
  type DataFamilia,
  type TipoDataFamilia,
} from "@/lib/datas-familia";
import { cn } from "@/lib/utils";

/** Cadastro e edição de uma data da família. `data` nula = fechado; sem id = data nova. */
export type RascunhoDataFamilia = Partial<DataFamilia> & { data: string };

export function DataFamiliaDialog({ rascunho, onClose }: { rascunho: RascunhoDataFamilia | null; onClose: () => void }) {
  const { data: pessoas = [] } = usePessoasCasa();
  const salvar = useSalvarDataFamilia();
  const excluir = useExcluirDataFamilia();
  const salvarPessoa = useSalvarPessoaCasa();

  const [chave, setChave] = useState<string | null>(null);
  const [titulo, setTitulo] = useState("");
  const [tipo, setTipo] = useState<TipoDataFamilia>("compromisso");
  const [data, setData] = useState("");
  const [hora, setHora] = useState("");
  const [repete, setRepete] = useState(false);
  const [pessoasIds, setPessoasIds] = useState<string[]>([]);
  const [local, setLocal] = useState("");
  const [observacao, setObservacao] = useState("");
  const [lembretes, setLembretes] = useState(LEMBRETES_PADRAO.join(", "));
  const [novaPessoa, setNovaPessoa] = useState(false);
  const [nomePessoa, setNomePessoa] = useState("");
  const [nascPessoa, setNascPessoa] = useState("");
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);

  // Reinicia os campos quando abre outra data (mesmo padrão do diálogo do calendário financeiro).
  const chaveAtual = rascunho ? `${rascunho.id ?? "nova"}:${rascunho.data}` : null;
  if (chaveAtual !== chave) {
    setChave(chaveAtual);
    if (rascunho) {
      setTitulo(rascunho.titulo ?? "");
      setTipo(rascunho.tipo ?? "compromisso");
      setData(rascunho.data);
      setHora(rascunho.hora ?? "");
      setRepete(rascunho.repete_anualmente ?? false);
      setPessoasIds(rascunho.pessoas_ids ?? []);
      setLocal(rascunho.local ?? "");
      setObservacao(rascunho.observacao ?? "");
      setLembretes((rascunho.lembretes_dias ?? LEMBRETES_PADRAO).join(", "));
      setNovaPessoa(false);
      setNomePessoa("");
      setNascPessoa("");
      setConfirmarExclusao(false);
    }
  }

  function trocarTipo(t: TipoDataFamilia) {
    setTipo(t);
    // Aniversário e data comemorativa quase sempre se repetem: já deixa marcado.
    if (t === "aniversario" || t === "comemorativa") setRepete(true);
  }

  function alternarPessoa(id: string) {
    setPessoasIds((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  }

  async function cadastrarPessoa() {
    const nome = nomePessoa.trim();
    if (!nome) {
      toast.error("Informe o nome da pessoa.");
      return;
    }
    if (nascPessoa && !dataValida(nascPessoa)) {
      toast.error("Data de nascimento inválida.");
      return;
    }
    try {
      await salvarPessoa.mutateAsync({ nome, nascimento: nascPessoa || null });
      toast.success(
        nascPessoa ? `${nome} entrou na casa. O aniversário já aparece sozinho todo ano.` : `${nome} entrou na casa. Marque na lista acima.`,
      );
      setNovaPessoa(false);
      setNomePessoa("");
      setNascPessoa("");
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível cadastrar a pessoa.");
    }
  }

  async function aoSalvar() {
    const dias = lerLembretes(lembretes);
    if (dias === null) {
      toast.error("Nos lembretes, use números de 0 a 365 separados por vírgula. Exemplo: 7, 1, 0.");
      return;
    }
    const entrada = {
      id: rascunho?.id,
      titulo,
      tipo,
      data,
      hora: hora || null,
      repete_anualmente: repete,
      pessoas_ids: pessoasIds,
      local: local || null,
      observacao: observacao || null,
      lembretes_dias: dias,
    };
    const erro = validarDataFamilia(entrada);
    if (erro) {
      toast.error(erro);
      return;
    }
    try {
      await salvar.mutateAsync(entrada);
      toast.success(rascunho?.id ? "Data atualizada." : "Data cadastrada.");
      onClose();
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível salvar.");
    }
  }

  async function aoExcluir() {
    if (!rascunho?.id) return;
    if (!confirmarExclusao) {
      setConfirmarExclusao(true);
      return;
    }
    try {
      await excluir.mutateAsync(rascunho.id);
      toast.success("Data excluída.");
      onClose();
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível excluir.");
    }
  }

  const diasLidos = lerLembretes(lembretes);

  return (
    <Dialog open={!!rascunho} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90dvh] gap-5 overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{rascunho?.id ? "Editar data" : "Nova data da família"}</DialogTitle>
          <DialogDescription>Aniversário, consulta, reunião da escola, viagem ou o que a casa precisa lembrar.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="df-titulo">Nome</Label>
            <Input id="df-titulo" value={titulo} maxLength={120} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Reunião da escola" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="df-tipo">Tipo</Label>
            <Select value={tipo} onValueChange={(v) => trocarTipo(v as TipoDataFamilia)}>
              <SelectTrigger id="df-tipo">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIPOS_DATA_FAMILIA.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.rotulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="df-data">Data</Label>
            <Input id="df-data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="df-hora">Hora (opcional)</Label>
            <Input id="df-hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
          </div>
          <div className="flex items-center gap-2 self-end pb-2">
            <Checkbox id="df-repete" checked={repete} onCheckedChange={(v) => setRepete(v === true)} />
            <Label htmlFor="df-repete" className="font-normal">
              Repete todo ano
            </Label>
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label>Pessoas da casa</Label>
            {pessoas.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma pessoa cadastrada ainda.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {pessoas.map((p) => {
                  const on = pessoasIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => alternarPessoa(p.id)}
                      aria-pressed={on}
                      className={cn(
                        "min-h-9 rounded-full border px-3 py-1 text-sm transition-colors",
                        on ? "border-primary bg-primary text-primary-foreground" : "bg-background text-foreground hover:bg-muted",
                      )}
                    >
                      {p.nome}
                    </button>
                  );
                })}
              </div>
            )}
            {novaPessoa ? (
              <div className="grid gap-3 rounded-xl border p-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
                <div className="space-y-1">
                  <Label htmlFor="df-pessoa-nome" className="text-xs">
                    Nome
                  </Label>
                  <Input id="df-pessoa-nome" value={nomePessoa} onChange={(e) => setNomePessoa(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="df-pessoa-nasc" className="text-xs">
                    Nascimento (opcional)
                  </Label>
                  <Input id="df-pessoa-nasc" type="date" value={nascPessoa} onChange={(e) => setNascPessoa(e.target.value)} />
                </div>
                <Button type="button" size="sm" onClick={cadastrarPessoa} disabled={salvarPessoa.isPending}>
                  Cadastrar
                </Button>
              </div>
            ) : (
              <Button type="button" variant="ghost" size="sm" className="gap-1.5 px-2" onClick={() => setNovaPessoa(true)}>
                <UserPlus className="size-4" /> Cadastrar pessoa nova
              </Button>
            )}
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="df-local">Local (opcional)</Label>
            <Input id="df-local" value={local} onChange={(e) => setLocal(e.target.value)} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="df-obs">Observação (opcional)</Label>
            <Textarea id="df-obs" rows={2} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="df-lembretes">Lembrar quantos dias antes</Label>
            <Input id="df-lembretes" inputMode="numeric" value={lembretes} onChange={(e) => setLembretes(e.target.value)} placeholder="7, 1, 0" />
            <p className="text-xs text-muted-foreground">
              {diasLidos === null
                ? "Use números de 0 a 365 separados por vírgula."
                : diasLidos.length === 0
                  ? "Sem lembrete para esta data."
                  : `Lembretes: ${diasLidos.map(textoAntecedencia).join(", ")}. Deixe vazio para não lembrar.`}
            </p>
          </div>
        </div>

        <DialogFooter className="gap-3 sm:space-x-0">
          {rascunho?.id && (
            <Button variant="outline" className="gap-1.5 text-destructive sm:mr-auto" onClick={aoExcluir} disabled={excluir.isPending}>
              <Trash2 className="size-4" /> {confirmarExclusao ? "Confirmar exclusão" : "Excluir"}
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
          <Button onClick={aoSalvar} disabled={salvar.isPending}>
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
