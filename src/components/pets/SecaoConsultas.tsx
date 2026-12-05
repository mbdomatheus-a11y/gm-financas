import { useRef, useState } from "react";
import { Paperclip, Plus, Stethoscope, Trash2 } from "lucide-react";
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
import {
  dataBR,
  hojeISO,
  labelConsulta,
  numeroDigitado,
  TIPOS_CONSULTA,
  type TipoConsulta,
} from "@/lib/pet-regras";

import { Campo, CLASSE_SELECT, LancarDespesa, useAcaoPet, Vazio } from "./comum";
import {
  anexarNaConsulta,
  excluirConsulta,
  salvarConsulta,
  urlArquivoPet,
  type Consulta,
  type DadosPets,
  type Pet,
} from "./dados";

const ACEITA = "application/pdf,image/jpeg,image/png,image/webp";
type Form = {
  tipo: TipoConsulta;
  data: string;
  veterinario: string;
  motivo: string;
  valor: string;
  observacao: string;
  lancarDespesa: boolean;
};
const novoForm = (): Form => ({
  tipo: "consulta",
  data: hojeISO(),
  veterinario: "",
  motivo: "",
  valor: "",
  observacao: "",
  lancarDespesa: false,
});

export function SecaoConsultas({ pet, dados }: { pet: Pet; dados: DadosPets }) {
  const { ocupado, executar } = useAcaoPet();
  const [form, setForm] = useState<Form | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const anexos = useRef<Record<string, HTMLInputElement | null>>({});
  const set = (campos: Partial<Form>) => setForm((f) => (f ? { ...f, ...campos } : f));
  const lista = dados.consultas.filter((c) => c.pet_id === pet.id);

  function salvar() {
    if (!form) return;
    const { valor, ...resto } = form;
    executar(
      () => salvarConsulta(pet, { ...resto, valor: numeroDigitado(valor) }, arquivo),
      (r) => {
        if (r.erroAnexo) toast.error(`Registro salvo, mas o anexo falhou: ${r.erroAnexo}`);
        return "Registro salvo.";
      },
      () => {
        setForm(null);
        setArquivo(null);
      },
    );
  }
  function apagar(c: Consulta) {
    if (
      window.confirm(
        "Excluir este registro? O anexo e a despesa ligada a ele também serão excluídos.",
      )
    )
      executar(() => excluirConsulta(c), "Registro excluído.");
  }
  async function abrirAnexo(c: Consulta) {
    try {
      window.open(await urlArquivoPet(c.anexo_path as string, 300), "_blank", "noopener");
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível abrir o arquivo.");
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Consultas, exames, cirurgias e outros procedimentos, com receita ou nota em anexo.
        </p>
        <Button size="sm" onClick={() => setForm(novoForm())}>
          <Plus className="size-4" /> Registrar consulta
        </Button>
      </div>
      {lista.length === 0 && (
        <Vazio
          icone={<Stethoscope className="size-5" />}
          texto="Nenhuma consulta ou procedimento registrado."
        />
      )}
      {lista.map((c) => (
        <div key={c.id} className="flex flex-wrap items-start gap-3 rounded-2xl border p-4">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {labelConsulta(c.tipo)}
              {c.motivo ? `: ${c.motivo}` : ""}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              {dataBR(c.data)}
              {c.veterinario ? ` · ${c.veterinario}` : ""}
              {c.valor ? ` · ${formatBRL(c.valor)}` : ""}
              {c.despesa_id ? " · lançada em despesas" : ""}
            </p>
            {c.observacao && <p className="mt-1 text-sm">{c.observacao}</p>}
          </div>
          <input
            ref={(el) => {
              anexos.current[c.id] = el;
            }}
            type="file"
            accept={ACEITA}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) executar(() => anexarNaConsulta(c, f), "Arquivo anexado.");
            }}
          />
          {c.anexo_path ? (
            <Button variant="outline" size="sm" onClick={() => abrirAnexo(c)}>
              <Paperclip className="size-4" /> Abrir anexo
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              disabled={ocupado}
              onClick={() => anexos.current[c.id]?.click()}
            >
              <Paperclip className="size-4" /> Anexar
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="hover:text-destructive"
            disabled={ocupado}
            onClick={() => apagar(c)}
            aria-label="Excluir registro"
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}

      <Dialog open={!!form} onOpenChange={(v) => !v && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Consulta ou procedimento de {pet.nome}</DialogTitle>
          </DialogHeader>
          {form && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo label="Tipo">
                  <select
                    className={CLASSE_SELECT}
                    value={form.tipo}
                    onChange={(e) => set({ tipo: e.target.value as TipoConsulta })}
                  >
                    {TIPOS_CONSULTA.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </Campo>
                <Campo label="Data">
                  <Input
                    type="date"
                    value={form.data}
                    onChange={(e) => set({ data: e.target.value })}
                  />
                </Campo>
                <Campo label="Veterinário ou clínica">
                  <Input
                    value={form.veterinario}
                    onChange={(e) => set({ veterinario: e.target.value })}
                  />
                </Campo>
                <Campo label="Valor (opcional)">
                  <Input
                    inputMode="decimal"
                    placeholder="Ex.: 250,00"
                    value={form.valor}
                    onChange={(e) => set({ valor: e.target.value })}
                  />
                </Campo>
                <Campo label="Motivo" className="sm:col-span-2">
                  <Input value={form.motivo} onChange={(e) => set({ motivo: e.target.value })} />
                </Campo>
                <Campo label="Observações, diagnóstico e receita" className="sm:col-span-2">
                  <Textarea
                    value={form.observacao}
                    onChange={(e) => set({ observacao: e.target.value })}
                  />
                </Campo>
                <Campo label="Anexo (PDF ou imagem de até 10 MB)" className="sm:col-span-2">
                  <Input
                    type="file"
                    accept={ACEITA}
                    onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
                  />
                </Campo>
              </div>
              <LancarDespesa
                id="consulta-despesa"
                marcado={form.lancarDespesa}
                onChange={(v) => set({ lancarDespesa: v })}
              />
            </>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>
              Cancelar
            </Button>
            <Button disabled={ocupado} onClick={salvar}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
