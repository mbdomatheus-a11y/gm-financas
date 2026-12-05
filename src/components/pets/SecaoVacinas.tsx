import { useRef, useState } from "react";
import { Camera, Plus, Syringe, Trash2 } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { formatBRL } from "@/lib/format";
import { ocrImagem } from "@/lib/ocr";
import { dataBR, hojeISO, numeroDigitado, situacaoVacina, vacinasVigentes } from "@/lib/pet-regras";

import { Campo, LancarDespesa, Selo, tomDaSituacao, useAcaoPet, Vazio } from "./comum";
import {
  excluirVacina,
  salvarVacina,
  SUGESTOES_VACINA,
  type DadosPets,
  type Pet,
  type Vacina,
} from "./dados";

const VAZIO = {
  nome: "",
  fabricante: "",
  lote: "",
  validade_em: "",
  aplicada_em: "",
  proxima_dose_em: "",
  veterinario: "",
  crmv: "",
  observacao: "",
  valor: "",
  lancarDespesa: false,
};

export function SecaoVacinas({ pet, dados }: { pet: Pet; dados: DadosPets }) {
  const { ocupado, executar } = useAcaoPet();
  const upload = useRef<HTMLInputElement>(null);
  const [aberto, setAberto] = useState(false);
  const [form, setForm] = useState(VAZIO);
  const [lendo, setLendo] = useState(false);
  const [veioDeFoto, setVeioDeFoto] = useState(false);
  const set = (campos: Partial<typeof VAZIO>) => setForm((f) => ({ ...f, ...campos }));

  const sugestoes = SUGESTOES_VACINA[pet.especie] ?? [];
  const lista = dados.vacinas.filter((v) => v.pet_id === pet.id);
  const vigentes = new Set(vacinasVigentes(lista).map((v) => v.id));
  const ordenada = [...lista].sort((a, b) =>
    (a.aplicada_em ?? a.proxima_dose_em ?? "") < (b.aplicada_em ?? b.proxima_dose_em ?? "")
      ? 1
      : -1,
  );

  function abrir() {
    setForm({ ...VAZIO, aplicada_em: hojeISO() });
    setVeioDeFoto(false);
    setAberto(true);
  }

  async function lerCarteirinha(files: FileList | null) {
    const arquivo = files?.[0];
    if (upload.current) upload.current.value = "";
    if (!arquivo) return;
    if (!arquivo.type.startsWith("image/")) {
      toast.error("Envie uma foto da carteirinha.");
      return;
    }
    setLendo(true);
    try {
      const texto = await ocrImagem(arquivo);
      const nome = texto.match(/(?:vacina|vaccine)\s*[:-]?\s*([^\n]{3,60})/i)?.[1]?.trim();
      const lote = texto.match(/(?:lote|lot)\s*[:#]?\s*([A-Z0-9/-]{3,30})/i)?.[1];
      setForm((v) => ({
        ...v,
        nome: nome || v.nome,
        lote: lote || v.lote,
        observacao: `${v.observacao}${v.observacao ? "\n" : ""}Texto lido para conferência: ${texto.slice(0, 500)}`,
      }));
      setVeioDeFoto(true);
      toast.success("Leitura concluída. Confira todos os campos antes de salvar.");
    } catch {
      toast.error("Não foi possível ler a imagem. Você pode preencher os campos manualmente.");
    } finally {
      setLendo(false);
    }
  }

  function salvar() {
    const { valor, ...resto } = form;
    executar(
      () =>
        salvarVacina(pet, {
          ...resto,
          valor: numeroDigitado(valor),
          origem: veioDeFoto ? "imagem" : "manual",
        }),
      "Vacina registrada.",
      () => setAberto(false),
    );
  }
  function apagar(v: Vacina) {
    if (window.confirm(`Excluir a vacina ${v.nome}?`))
      executar(() => excluirVacina(v), "Vacina excluída.");
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Reforços são definidos com o veterinário. Ao registrar o reforço, o aviso da dose anterior
          some.
        </p>
        <Button size="sm" onClick={abrir}>
          <Plus className="size-4" /> Registrar vacina
        </Button>
      </div>
      {ordenada.length === 0 && (
        <Vazio icone={<Syringe className="size-5" />} texto="Nenhuma vacina registrada." />
      )}
      {ordenada.map((v) => {
        const sit = vigentes.has(v.id) ? situacaoVacina(v.proxima_dose_em) : null;
        return (
          <div key={v.id} className="flex items-start gap-3 rounded-2xl border p-4">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{v.nome}</p>
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                {v.aplicada_em ? `Aplicada em ${dataBR(v.aplicada_em)}` : "Sem data de aplicação"}
                {v.proxima_dose_em ? ` · próxima dose ${dataBR(v.proxima_dose_em)}` : ""}
                {v.lote ? ` · lote ${v.lote}` : ""}
                {v.veterinario ? ` · ${v.veterinario}` : ""}
                {v.valor ? ` · ${formatBRL(v.valor)}` : ""}
              </p>
            </div>
            {sit ? (
              <Selo tom={tomDaSituacao(sit.situacao)}>{sit.texto}</Selo>
            ) : (
              <Selo tom="neutro">Reforço já aplicado</Selo>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="hover:text-destructive"
              disabled={ocupado}
              onClick={() => apagar(v)}
              aria-label="Excluir vacina"
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        );
      })}

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Vacina de {pet.nome}</DialogTitle>
          </DialogHeader>
          <input
            ref={upload}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => lerCarteirinha(e.target.files)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={lendo}
              onClick={() => upload.current?.click()}
            >
              <Camera className="size-4" />{" "}
              {lendo ? "Lendo carteirinha..." : "Ler foto da carteirinha"}
            </Button>
            <span className="text-xs text-muted-foreground">
              A leitura é um rascunho. Confira tudo antes de salvar.
            </span>
          </div>
          {sugestoes.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {sugestoes.map((s) => (
                <Button
                  key={s}
                  size="sm"
                  variant={form.nome === s ? "default" : "secondary"}
                  onClick={() => set({ nome: s })}
                >
                  {s}
                </Button>
              ))}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo label="Vacina" className="sm:col-span-2">
              <Input value={form.nome} onChange={(e) => set({ nome: e.target.value })} />
            </Campo>
            <Campo label="Aplicação">
              <Input
                type="date"
                value={form.aplicada_em}
                onChange={(e) => set({ aplicada_em: e.target.value })}
              />
            </Campo>
            <Campo label="Próxima dose">
              <Input
                type="date"
                value={form.proxima_dose_em}
                onChange={(e) => set({ proxima_dose_em: e.target.value })}
              />
            </Campo>
            <Campo label="Fabricante">
              <Input
                value={form.fabricante}
                onChange={(e) => set({ fabricante: e.target.value })}
              />
            </Campo>
            <Campo label="Lote">
              <Input value={form.lote} onChange={(e) => set({ lote: e.target.value })} />
            </Campo>
            <Campo label="Validade do produto">
              <Input
                type="date"
                value={form.validade_em}
                onChange={(e) => set({ validade_em: e.target.value })}
              />
            </Campo>
            <Campo label="Valor pago (opcional)">
              <Input
                inputMode="decimal"
                placeholder="Ex.: 120,00"
                value={form.valor}
                onChange={(e) => set({ valor: e.target.value })}
              />
            </Campo>
            <Campo label="Veterinário">
              <Input
                value={form.veterinario}
                onChange={(e) => set({ veterinario: e.target.value })}
              />
            </Campo>
            <Campo label="CRMV">
              <Input value={form.crmv} onChange={(e) => set({ crmv: e.target.value })} />
            </Campo>
            <Campo label="Observações" className="sm:col-span-2">
              <Textarea
                value={form.observacao}
                onChange={(e) => set({ observacao: e.target.value })}
              />
            </Campo>
          </div>
          <LancarDespesa
            id="vacina-despesa"
            marcado={form.lancarDespesa}
            onChange={(v) => set({ lancarDespesa: v })}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setAberto(false)}>
              Cancelar
            </Button>
            <Button disabled={ocupado || !form.nome.trim()} onClick={salvar}>
              Confirmar e salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
