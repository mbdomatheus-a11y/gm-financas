import { useRef, useState } from "react";
import { FileHeart, FileUp, Paperclip, Plus, Save, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSalvarExame } from "@/hooks/useSaude";
import { medicoesDoTexto, textoDeExame, type MedicaoRascunho } from "@/lib/exames-importacao";
import { erroArquivoSaude, numeroDoTexto, pessoaIdParaSalvar } from "@/lib/saude-regras";

/** Importa PDF ou imagem com prévia (nada é salvo sem aprovação) ou registra o exame à mão. */
export function ExameNovo({
  pessoaChave,
  nome,
  onSalvo,
}: {
  pessoaChave: string;
  nome: string;
  onSalvo?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const salvar = useSalvarExame();
  const [titulo, setTitulo] = useState("");
  const [data, setData] = useState("");
  const [laboratorio, setLaboratorio] = useState("");
  const [medico, setMedico] = useState("");
  const [valor, setValor] = useState("");
  const [compartilhar, setCompartilhar] = useState(false);
  const [medicoes, setMedicoes] = useState<MedicaoRascunho[]>([]);
  const [lendo, setLendo] = useState(false);
  const [origem, setOrigem] = useState<"manual" | "imagem" | "pdf">("manual");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [guardar, setGuardar] = useState(true);

  async function importar(files: FileList | null) {
    const escolhido = files?.[0];
    if (!escolhido) return;
    const erro = erroArquivoSaude(escolhido.type, escolhido.size);
    if (erro) {
      toast.error(erro);
      return;
    }
    setLendo(true);
    setArquivo(escolhido);
    setOrigem(escolhido.type === "application/pdf" ? "pdf" : "imagem");
    setTitulo((v) => v || escolhido.name.replace(/\.[^.]+$/, ""));
    try {
      const achados = medicoesDoTexto(await textoDeExame(escolhido));
      setMedicoes(achados);
      toast.success(
        achados.length
          ? `${achados.length} resultados encontrados. Revise antes de aprovar.`
          : "Arquivo lido. Adicione os resultados manualmente se necessário.",
      );
    } catch (e: any) {
      toast.error(
        `${e?.message || "Não foi possível ler o arquivo."} Você ainda pode guardar o arquivo e digitar os resultados.`,
      );
    } finally {
      setLendo(false);
      if (input.current) input.current.value = "";
    }
  }

  const mudar = (i: number, parte: Partial<MedicaoRascunho>) =>
    setMedicoes(medicoes.map((x, j) => (j === i ? { ...x, ...parte } : x)));

  function gravar() {
    const custo = valor.trim() ? numeroDoTexto(valor) : null;
    if (valor.trim() && custo == null) {
      toast.error("Confira o valor pago.");
      return;
    }
    salvar.mutate(
      {
        titulo,
        laboratorio,
        medico,
        data,
        valor: custo,
        pessoaId: pessoaIdParaSalvar(pessoaChave),
        compartilhar,
        origem,
        arquivo: guardar ? arquivo : null,
        medicoes: medicoes
          .filter((m) => m.incluir)
          .map((m) => ({
            indicador: m.indicador,
            valor: m.valor,
            valorTexto: m.valorTexto,
            unidade: m.unidade,
            referencia: m.referencia,
          })),
      },
      {
        onSuccess: () => {
          setTitulo("");
          setData("");
          setLaboratorio("");
          setMedico("");
          setValor("");
          setMedicoes([]);
          setOrigem("manual");
          setArquivo(null);
          setCompartilhar(false);
          toast.success("Exame e resultados aprovados foram salvos.");
          onSalvo?.();
        },
        onError: (e: any) => toast.error(e?.message ?? "Não foi possível salvar o exame."),
      },
    );
  }

  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <FileHeart className="size-5 text-primary" /> Novo exame de {nome}
          </h2>
          <input
            ref={input}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => importar(e.target.files)}
          />
          <Button variant="outline" disabled={lendo} onClick={() => input.current?.click()}>
            <FileUp className="size-4" /> {lendo ? "Lendo..." : "Importar PDF ou imagem"}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          A leitura gera só uma prévia: nada é salvo sem sua aprovação. Confira cada número com o
          laudo, porque a leitura automática pode errar.
        </p>

        {arquivo && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-muted/50 p-3 text-sm">
            <Paperclip className="size-4 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{arquivo.name}</span>
            <label className="flex items-center gap-2">
              <Checkbox checked={guardar} onCheckedChange={(v) => setGuardar(v === true)} /> Guardar
              o arquivo junto com o exame
            </label>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Tirar arquivo"
              onClick={() => setArquivo(null)}
            >
              <X className="size-4" />
            </Button>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-xs">Título</Label>
            <Input
              placeholder="Ex.: Hemograma"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Data do exame</Label>
            <Input type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Laboratório</Label>
            <Input value={laboratorio} onChange={(e) => setLaboratorio(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Médico solicitante</Label>
            <Input value={medico} onChange={(e) => setMedico(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Valor pago (opcional)</Label>
            <Input
              inputMode="decimal"
              placeholder="0,00"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
            />
          </div>
          <label className="flex items-end gap-2 pb-2 text-sm">
            <Checkbox checked={compartilhar} onCheckedChange={(v) => setCompartilhar(v === true)} />{" "}
            Compartilhar este exame com a família
          </label>
        </div>

        <div className="space-y-3 rounded-2xl border p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <b className="text-sm font-semibold">Resultados para revisar</b>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                setMedicoes([
                  ...medicoes,
                  {
                    indicador: "",
                    valorTexto: "",
                    valor: null,
                    unidade: "",
                    referencia: "",
                    incluir: true,
                  },
                ])
              }
            >
              <Plus className="size-4" /> Linha manual
            </Button>
          </div>
          {medicoes.length === 0 && (
            <p className="py-2 text-sm text-muted-foreground">
              Importe um arquivo ou inclua uma linha manual.
            </p>
          )}
          {medicoes.map((m, i) => (
            <div
              className="grid grid-cols-[auto_1fr_24px] gap-2 rounded-xl bg-muted/50 p-2 sm:grid-cols-[auto_1.5fr_.7fr_.7fr_1fr_24px]"
              key={i}
            >
              <Checkbox
                className="mt-2"
                aria-label="Incluir resultado"
                checked={m.incluir}
                onCheckedChange={(v) => mudar(i, { incluir: v === true })}
              />
              <Input
                placeholder="Indicador"
                value={m.indicador}
                onChange={(e) => mudar(i, { indicador: e.target.value })}
              />
              <Input
                placeholder="Resultado"
                value={m.valorTexto}
                onChange={(e) =>
                  mudar(i, { valorTexto: e.target.value, valor: numeroDoTexto(e.target.value) })
                }
              />
              <Input
                placeholder="Unidade"
                value={m.unidade}
                onChange={(e) => mudar(i, { unidade: e.target.value })}
              />
              <Input
                placeholder="Referência do laudo"
                value={m.referencia}
                onChange={(e) => mudar(i, { referencia: e.target.value })}
              />
              <button
                type="button"
                aria-label="Remover resultado"
                className="text-muted-foreground"
                onClick={() => setMedicoes(medicoes.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <Button disabled={!titulo.trim() || salvar.isPending || lendo} onClick={gravar}>
          <Save className="size-4" />{" "}
          {salvar.isPending ? "Salvando..." : "Aprovar selecionados e salvar"}
        </Button>
      </CardContent>
    </Card>
  );
}
