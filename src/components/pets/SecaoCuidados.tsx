import { useState } from "react";
import { Plus, RotateCw, ShieldCheck, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatBRL } from "@/lib/format";
import {
  cuidadosVigentes,
  dataBR,
  hojeISO,
  labelCuidado,
  numeroDigitado,
  proximaData,
  REPETICAO_SUGERIDA,
  situacaoCuidado,
  textoRepeticao,
  TIPOS_CUIDADO,
  UNIDADES_REPETICAO,
  type TipoCuidado,
  type UnidadeRepeticao,
} from "@/lib/pet-regras";

import {
  Campo,
  CLASSE_SELECT,
  LancarDespesa,
  Selo,
  tomDaSituacao,
  useAcaoPet,
  Vazio,
} from "./comum";
import { excluirCuidado, salvarCuidado, type Cuidado, type DadosPets, type Pet } from "./dados";

type Form = {
  tipo: TipoCuidado;
  produto: string;
  feito_em: string;
  cada: string;
  unidade: UnidadeRepeticao;
  valor: string;
  observacao: string;
  lancarDespesa: boolean;
};

function formPara(tipo: TipoCuidado, base?: Cuidado): Form {
  const sug = REPETICAO_SUGERIDA[tipo];
  return {
    tipo,
    produto: base?.produto ?? "",
    feito_em: hojeISO(),
    cada: String(base?.repete_cada ?? sug.cada),
    unidade: base?.repete_unidade ?? sug.unidade,
    valor: base?.valor != null ? String(base.valor).replace(".", ",") : "",
    observacao: "",
    lancarDespesa: false,
  };
}

export function SecaoCuidados({ pet, dados }: { pet: Pet; dados: DadosPets }) {
  const { ocupado, executar } = useAcaoPet();
  const [form, setForm] = useState<Form | null>(null);
  const set = (campos: Partial<Form>) => setForm((f) => (f ? { ...f, ...campos } : f));

  const lista = dados.cuidados.filter((c) => c.pet_id === pet.id);
  const vigentes = cuidadosVigentes(lista).sort((a, b) =>
    (a.proxima_em ?? "9999") < (b.proxima_em ?? "9999") ? -1 : 1,
  );
  const idsVigentes = new Set(vigentes.map((c) => c.id));
  const anteriores = lista.filter((c) => !idsVigentes.has(c.id));
  const proxima = form ? proximaData(form.feito_em, numeroDigitado(form.cada), form.unidade) : null;

  function salvar() {
    if (!form) return;
    executar(
      () =>
        salvarCuidado(pet, {
          tipo: form.tipo,
          produto: form.produto,
          feito_em: form.feito_em,
          repete_cada: numeroDigitado(form.cada),
          repete_unidade: form.unidade,
          valor: numeroDigitado(form.valor),
          observacao: form.observacao,
          lancarDespesa: form.lancarDespesa,
        }),
      "Cuidado registrado.",
      () => setForm(null),
    );
  }
  function apagar(c: Cuidado) {
    if (
      window.confirm("Excluir este registro? Se ele gerou despesa, a despesa também será excluída.")
    )
      executar(() => excluirCuidado(c), "Registro excluído.");
  }
  const titulo = (c: Cuidado) =>
    c.tipo === "outro" && c.produto ? c.produto : labelCuidado(c.tipo);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Antipulgas, vermífugo, banho e tosa. A próxima data é calculada pela repetição.
        </p>
        <Button size="sm" onClick={() => setForm(formPara("antipulgas"))}>
          <Plus className="size-4" /> Registrar cuidado
        </Button>
      </div>
      {vigentes.length === 0 && (
        <Vazio icone={<ShieldCheck className="size-5" />} texto="Nenhum cuidado registrado." />
      )}
      {vigentes.map((c) => {
        const sit = situacaoCuidado(c.proxima_em);
        return (
          <div key={c.id} className="flex flex-wrap items-start gap-3 rounded-2xl border p-4">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{titulo(c)}</p>
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                {c.tipo !== "outro" && c.produto ? `${c.produto} · ` : ""}
                Feito em {dataBR(c.feito_em)} · {textoRepeticao(c.repete_cada, c.repete_unidade)}
                {c.proxima_em ? ` · próximo em ${dataBR(c.proxima_em)}` : ""}
                {c.valor ? ` · ${formatBRL(c.valor)}` : ""}
              </p>
            </div>
            <Selo tom={tomDaSituacao(sit.situacao)}>{sit.texto}</Selo>
            <Button variant="outline" size="sm" onClick={() => setForm(formPara(c.tipo, c))}>
              <RotateCw className="size-4" /> Fiz de novo
            </Button>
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
        );
      })}
      {anteriores.length > 0 && (
        <details className="rounded-2xl border p-4">
          <summary className="cursor-pointer text-sm font-semibold">
            Registros anteriores ({anteriores.length})
          </summary>
          <div className="mt-3 space-y-2">
            {anteriores.map((c) => (
              <div key={c.id} className="flex items-center gap-3 text-sm">
                <span className="min-w-0 flex-1 truncate tabular-nums">
                  {dataBR(c.feito_em)} · {titulo(c)}
                  {c.tipo !== "outro" && c.produto ? ` · ${c.produto}` : ""}
                  {c.valor ? ` · ${formatBRL(c.valor)}` : ""}
                </span>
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
          </div>
        </details>
      )}

      <Dialog open={!!form} onOpenChange={(v) => !v && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Cuidado de {pet.nome}</DialogTitle>
          </DialogHeader>
          {form && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo label="Tipo">
                  <select
                    className={CLASSE_SELECT}
                    value={form.tipo}
                    onChange={(e) => {
                      const tipo = e.target.value as TipoCuidado;
                      set({
                        tipo,
                        cada: String(REPETICAO_SUGERIDA[tipo].cada),
                        unidade: REPETICAO_SUGERIDA[tipo].unidade,
                      });
                    }}
                  >
                    {TIPOS_CUIDADO.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </Campo>
                <Campo
                  label={
                    form.tipo === "outro"
                      ? "Qual cuidado"
                      : form.tipo === "banho_tosa"
                        ? "Local ou serviço"
                        : "Produto"
                  }
                >
                  <Input value={form.produto} onChange={(e) => set({ produto: e.target.value })} />
                </Campo>
                <Campo label="Data">
                  <Input
                    type="date"
                    value={form.feito_em}
                    onChange={(e) => set({ feito_em: e.target.value })}
                  />
                </Campo>
                <Campo label="Repetir a cada">
                  <div className="flex gap-2">
                    <Input
                      inputMode="numeric"
                      className="w-20"
                      value={form.cada}
                      onChange={(e) => set({ cada: e.target.value })}
                      aria-label="Quantidade"
                    />
                    <select
                      className={CLASSE_SELECT}
                      value={form.unidade}
                      onChange={(e) => set({ unidade: e.target.value as UnidadeRepeticao })}
                      aria-label="Unidade"
                    >
                      {UNIDADES_REPETICAO.map((u) => (
                        <option key={u.value} value={u.value}>
                          {u.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </Campo>
                <Campo label="Valor pago (opcional)" className="sm:col-span-2">
                  <Input
                    inputMode="decimal"
                    placeholder="Ex.: 80,00"
                    value={form.valor}
                    onChange={(e) => set({ valor: e.target.value })}
                  />
                </Campo>
              </div>
              <p className="rounded-xl bg-muted/50 p-3 text-sm tabular-nums">
                {proxima
                  ? `Próxima data: ${dataBR(proxima)}`
                  : "Sem repetição: deixe a quantidade vazia para não repetir."}
              </p>
              <LancarDespesa
                id="cuidado-despesa"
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
