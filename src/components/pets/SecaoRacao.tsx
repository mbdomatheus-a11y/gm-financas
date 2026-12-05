import { useEffect, useState } from "react";
import { Pencil, Plus, ShoppingCart, Trash2, UtensilsCrossed } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  AVISO_RACAO_PADRAO_DIAS,
  calcularRacao,
  consumoDivergente,
  consumoRealRacao,
  dataBR,
  diasEntre,
  formatarKg,
  hojeISO,
  labelSituacaoRacao,
  numeroDigitado,
} from "@/lib/pet-regras";

import { Campo, LancarDespesa, Selo, tomDaSituacao, useAcaoPet, Vazio } from "./comum";
import {
  abrirPacoteRacao,
  atualizarRacao,
  excluirRacao,
  racaoNaListaDeCompras,
  type DadosPets,
  type Pet,
  type Racao,
} from "./dados";

type Form = {
  marca: string;
  peso: string;
  consumo: string;
  aberta_em: string;
  aviso: string;
  valor: string;
  observacao: string;
  lancarDespesa: boolean;
};
const txtNum = (n: number | null | undefined) => (n != null ? String(n).replace(".", ",") : "");

export function SecaoRacao({ pet, dados }: { pet: Pet; dados: DadosPets }) {
  const { ocupado, executar } = useAcaoPet();
  const racoes = dados.racoes.filter((r) => r.pet_id === pet.id);
  const atual = racoes.find((r) => !r.encerrada_em) ?? null;
  const historico = racoes.filter((r) => r.encerrada_em);
  const real = consumoRealRacao(racoes);
  const calc = atual ? calcularRacao(atual) : null;

  const [modo, setModo] = useState<"novo" | "editar" | null>(null);
  const [form, setForm] = useState<Form>({
    marca: "",
    peso: "",
    consumo: "",
    aberta_em: hojeISO(),
    aviso: String(AVISO_RACAO_PADRAO_DIAS),
    valor: "",
    observacao: "",
    lancarDespesa: false,
  });
  const set = (campos: Partial<Form>) => setForm((f) => ({ ...f, ...campos }));

  useEffect(() => {
    if (!modo) return;
    const base = atual ?? historico[0] ?? null;
    if (modo === "editar" && atual) {
      setForm({
        marca: atual.marca,
        peso: txtNum(atual.peso_pacote_kg),
        consumo: txtNum(atual.consumo_dia_g),
        aberta_em: atual.aberta_em,
        aviso: String(atual.aviso_dias),
        valor: txtNum(atual.valor),
        observacao: atual.observacao ?? "",
        lancarDespesa: false,
      });
    } else {
      // Pacote novo: repete marca e peso do anterior e sugere o consumo real medido, se houver.
      setForm({
        marca: base?.marca ?? "",
        peso: txtNum(base?.peso_pacote_kg),
        consumo: txtNum(real?.gramasDia ?? base?.consumo_dia_g),
        aberta_em: hojeISO(),
        aviso: String(base?.aviso_dias ?? AVISO_RACAO_PADRAO_DIAS),
        valor: txtNum(base?.valor),
        observacao: "",
        lancarDespesa: false,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo]);

  const previa = calcularRacao({
    peso_pacote_kg: numeroDigitado(form.peso),
    consumo_dia_g: numeroDigitado(form.consumo),
    aberta_em: form.aberta_em,
    aviso_dias: numeroDigitado(form.aviso),
  });

  function salvar() {
    const entrada = {
      marca: form.marca,
      peso_pacote_kg: numeroDigitado(form.peso),
      consumo_dia_g: numeroDigitado(form.consumo),
      aberta_em: form.aberta_em,
      aviso_dias: numeroDigitado(form.aviso),
      valor: numeroDigitado(form.valor),
      observacao: form.observacao,
      lancarDespesa: form.lancarDespesa,
    };
    if (modo === "editar" && atual)
      executar(
        () => atualizarRacao(atual, entrada),
        "Ração atualizada.",
        () => setModo(null),
      );
    else
      executar(
        () => abrirPacoteRacao(pet, entrada),
        "Pacote novo registrado.",
        () => setModo(null),
      );
  }
  function porNaLista(r: Racao) {
    executar(
      () => racaoNaListaDeCompras(pet, r),
      (criou) =>
        criou ? "Ração colocada na Lista de compras." : "Essa ração já está na Lista de compras.",
    );
  }
  function apagar(r: Racao) {
    if (
      window.confirm("Excluir este pacote? Se ele gerou despesa, a despesa também será excluída.")
    )
      executar(() => excluirRacao(r), "Pacote excluído.");
  }

  return (
    <div className="space-y-4">
      {!atual && (
        <Vazio
          icone={<UtensilsCrossed className="size-5" />}
          texto={`Nenhum pacote de ração em uso para ${pet.nome}. Informe o pacote e o consumo por dia para saber quando vai acabar.`}
        >
          <Button size="sm" onClick={() => setModo("novo")}>
            <Plus className="size-4" /> Registrar pacote
          </Button>
        </Vazio>
      )}

      {atual && calc && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-base font-semibold">{atual.marca}</p>
                <p className="text-sm text-muted-foreground tabular-nums">
                  Pacote de {formatarKg(atual.peso_pacote_kg)} · {txtNum(atual.consumo_dia_g)} g por
                  dia · aberto em {dataBR(atual.aberta_em)}
                </p>
              </div>
              <Selo tom={tomDaSituacao(calc.situacao)}>{labelSituacaoRacao(calc.situacao)}</Selo>
            </div>

            {calc.situacao !== "sem_dados" && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl bg-muted/50 p-4">
                    <p className="text-xs text-muted-foreground">Dias restantes</p>
                    <p className="text-2xl font-semibold tabular-nums">
                      {Math.max(0, calc.diasRestantes ?? 0)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-muted/50 p-4">
                    <p className="text-xs text-muted-foreground">Término previsto</p>
                    <p className="text-2xl font-semibold tabular-nums">
                      {dataBR(calc.terminoPrevisto)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-muted/50 p-4">
                    <p className="text-xs text-muted-foreground">Aviso de compra</p>
                    <p className="text-2xl font-semibold tabular-nums">
                      {dataBR(calc.comprarAPartirDe)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {atual.aviso_dias} dias antes de acabar
                    </p>
                  </div>
                </div>
                <div>
                  <div
                    className="h-2.5 overflow-hidden rounded-full bg-muted"
                    role="img"
                    aria-label={`Resta cerca de ${calc.percentualRestante}% do pacote`}
                  >
                    <div
                      className={
                        calc.situacao === "tranquilo"
                          ? "h-full bg-success"
                          : calc.situacao === "comprar_em_breve"
                            ? "h-full bg-warning"
                            : "h-full bg-destructive"
                      }
                      style={{ width: `${Math.max(2, calc.percentualRestante ?? 0)}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                    {calc.texto}. Resta cerca de {calc.percentualRestante}% do pacote (
                    {formatarKg((calc.gramasRestantes ?? 0) / 1000)}).
                  </p>
                </div>
              </>
            )}
            {calc.situacao === "sem_dados" && (
              <p className="text-sm text-muted-foreground">{calc.texto}</p>
            )}

            {real && (
              <p className="rounded-xl bg-muted/50 p-3 text-sm">
                Consumo real medido nos últimos{" "}
                {real.pacotes === 1 ? "pacote" : `${real.pacotes} pacotes`}:{" "}
                <b className="tabular-nums">{real.gramasDia} g por dia</b>.
                {consumoDivergente(atual.consumo_dia_g, real) && (
                  <>
                    {" "}
                    É diferente do informado ({txtNum(atual.consumo_dia_g)} g).{" "}
                    <button
                      type="button"
                      className="font-semibold text-primary underline-offset-2 hover:underline"
                      disabled={ocupado}
                      onClick={() =>
                        executar(
                          () =>
                            atualizarRacao(atual, {
                              marca: atual.marca,
                              peso_pacote_kg: atual.peso_pacote_kg,
                              consumo_dia_g: real.gramasDia,
                              aberta_em: atual.aberta_em,
                              aviso_dias: atual.aviso_dias,
                              valor: atual.valor,
                              observacao: atual.observacao ?? "",
                              lancarDespesa: false,
                            }),
                          "Consumo ajustado para o valor real.",
                        )
                      }
                    >
                      Usar o consumo real
                    </button>
                  </>
                )}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <Button disabled={ocupado} onClick={() => porNaLista(atual)}>
                <ShoppingCart className="size-4" /> Pôr na Lista de compras
              </Button>
              <Button variant="outline" onClick={() => setModo("novo")}>
                <Plus className="size-4" /> Abri um pacote novo
              </Button>
              <Button variant="ghost" onClick={() => setModo("editar")}>
                <Pencil className="size-4" /> Corrigir
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {historico.length > 0 && (
        <Card>
          <CardContent className="space-y-2 p-5">
            <h3 className="text-sm font-semibold">Pacotes anteriores</h3>
            {historico.map((r) => {
              const dias = diasEntre(r.aberta_em, r.encerrada_em as string);
              return (
                <div key={r.id} className="flex items-center gap-3 rounded-xl border p-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {r.marca} {formatarKg(r.peso_pacote_kg)}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {dataBR(r.aberta_em)} a {dataBR(r.encerrada_em)}
                      {dias && dias > 0 ? ` · durou ${dias} dias` : ""}
                      {dias && dias > 0 && r.peso_pacote_kg
                        ? ` · ${Math.round((r.peso_pacote_kg * 1000) / dias)} g por dia`
                        : ""}
                      {r.valor ? ` · ${formatBRL(r.valor)}` : ""}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="hover:text-destructive"
                    disabled={ocupado}
                    onClick={() => apagar(r)}
                    aria-label="Excluir pacote"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Dialog open={!!modo} onOpenChange={(v) => !v && setModo(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {modo === "editar" ? "Corrigir pacote em uso" : `Pacote novo de ração de ${pet.nome}`}
            </DialogTitle>
          </DialogHeader>
          {modo === "novo" && atual && (
            <p className="text-sm text-muted-foreground">
              O pacote atual ({atual.marca}) será encerrado na data de abertura do novo e entra no
              histórico para medir o consumo real.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo label="Marca" className="sm:col-span-2">
              <Input value={form.marca} onChange={(e) => set({ marca: e.target.value })} />
            </Campo>
            <Campo label="Peso do pacote (kg)">
              <Input
                inputMode="decimal"
                placeholder="Ex.: 10,1"
                value={form.peso}
                onChange={(e) => set({ peso: e.target.value })}
              />
            </Campo>
            <Campo label="Consumo por dia (gramas)">
              <Input
                inputMode="decimal"
                placeholder="Ex.: 120"
                value={form.consumo}
                onChange={(e) => set({ consumo: e.target.value })}
              />
            </Campo>
            <Campo label="Data em que abriu">
              <Input
                type="date"
                value={form.aberta_em}
                onChange={(e) => set({ aberta_em: e.target.value })}
              />
            </Campo>
            <Campo label="Avisar quantos dias antes">
              <Input
                inputMode="numeric"
                value={form.aviso}
                onChange={(e) => set({ aviso: e.target.value })}
              />
            </Campo>
            <Campo label="Valor pago (opcional)" className="sm:col-span-2">
              <Input
                inputMode="decimal"
                placeholder="Ex.: 189,90"
                value={form.valor}
                onChange={(e) => set({ valor: e.target.value })}
              />
            </Campo>
          </div>
          <p className="text-xs text-muted-foreground">
            Some tudo que o pet come de ração no dia, em todas as refeições. Se dois pets comem do
            mesmo pacote, some o consumo dos dois.
          </p>
          {previa.situacao !== "sem_dados" && (
            <p className="rounded-xl bg-muted/50 p-3 text-sm tabular-nums">
              Dura {previa.duracaoDias} dias. Término previsto em{" "}
              <b>{dataBR(previa.terminoPrevisto)}</b>, aviso a partir de{" "}
              {dataBR(previa.comprarAPartirDe)}.
            </p>
          )}
          {modo === "novo" && (
            <LancarDespesa
              id="racao-despesa"
              marcado={form.lancarDespesa}
              onChange={(v) => set({ lancarDespesa: v })}
            />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setModo(null)}>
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
