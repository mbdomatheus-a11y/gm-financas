import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Fuel, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Field } from "@/routes/_authenticated/receitas";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatBRL, formatDate, toISODate } from "@/lib/format";
import { mensagemErroVeiculo, registrarEventoVeiculo } from "@/lib/veiculo-dados";
import {
  calcularConsumo,
  mesDe,
  hojeISO,
  precoPorLitro,
  resumoAbastecimentoMes,
  rotuloMes,
  type EventoRegra,
} from "@/lib/veiculo-regras";
import { Numero, decimalBR, kmBR, numeroBR } from "@/components/veiculos/comum";

function formVazio(kmAtual: number | null, posto: string) {
  return {
    data: toISODate(new Date()),
    km: kmAtual != null ? String(kmAtual) : "",
    litros: "",
    valor: "",
    preco: "",
    posto,
    tanque_cheio: true,
    aparecer_em_despesas: false,
  };
}

export function Abastecimentos({
  veiculoId,
  eventos,
  kmAtual,
  podeEditar,
  podeExcluir,
  userId,
  onExcluirEvento,
}: {
  veiculoId: string;
  eventos: EventoRegra[];
  kmAtual: number | null;
  podeEditar: boolean;
  podeExcluir: boolean;
  userId: string | null;
  onExcluirEvento: (id: string) => void;
}) {
  const qc = useQueryClient();
  const abastecimentos = useMemo(
    () => eventos.filter((e) => e.tipo === "abastecimento").sort((a, b) => (a.data < b.data ? 1 : -1)),
    [eventos],
  );
  const consumo = useMemo(() => calcularConsumo(eventos), [eventos]);
  const mesAtual = mesDe(hojeISO());
  const resumo = useMemo(() => resumoAbastecimentoMes(eventos, mesAtual), [eventos, mesAtual]);
  const trechoPorEvento = useMemo(
    () => new Map(consumo.trechos.map((t) => [t.eventoId, t])),
    [consumo],
  );
  const ultimoPosto = abastecimentos.find((a) => a.posto)?.posto ?? "";

  const [aberto, setAberto] = useState(false);
  const [form, setForm] = useState(() => formVazio(kmAtual, ultimoPosto));
  const [verTodos, setVerTodos] = useState(false);

  // Preenche o terceiro campo quando dois dos três (litros, valor, preço) estão informados.
  function mudar(campo: "litros" | "valor" | "preco", texto: string) {
    const novo = { ...form, [campo]: texto };
    const litros = numeroBR(novo.litros);
    const valor = numeroBR(novo.valor);
    const preco = numeroBR(novo.preco);
    const ok = (n: number | null): n is number => n !== null && Number.isFinite(n) && n > 0;
    if (campo !== "preco" && ok(litros) && ok(valor)) {
      novo.preco = decimalBR(precoPorLitro(valor, litros) ?? 0, 3);
    } else if (campo === "preco" && ok(preco) && ok(valor)) {
      novo.litros = decimalBR(valor / preco, 2);
    } else if (campo === "preco" && ok(preco) && ok(litros)) {
      novo.valor = decimalBR(litros * preco, 2);
    }
    setForm(novo);
  }

  const salvar = useMutation({
    mutationFn: async () => {
      const litros = numeroBR(form.litros);
      const valor = numeroBR(form.valor);
      const km = numeroBR(form.km);
      if (!form.data) throw new Error("Informe a data.");
      if (litros === null || !(litros > 0)) throw new Error("Informe os litros.");
      if (valor === null || !(valor >= 0)) throw new Error("Informe o valor total.");
      if (km !== null && !(km >= 0)) throw new Error("Confira o km.");
      await registrarEventoVeiculo(
        veiculoId,
        {
          tipo: "abastecimento",
          data: form.data,
          km: km !== null ? Math.trunc(km) : null,
          custo: valor,
          descricao: null,
          aparecer_em_despesas: form.aparecer_em_despesas,
          litros,
          preco_litro: precoPorLitro(valor, litros),
          posto: form.posto.trim() || null,
          tanque_cheio: form.tanque_cheio,
        },
        userId,
      );
    },
    onSuccess: () => {
      toast.success("Abastecimento registrado");
      setAberto(false);
      qc.invalidateQueries({ queryKey: ["veiculos"] });
      qc.invalidateQueries({ queryKey: ["despesas"] });
    },
    onError: (e: any) => toast.error(mensagemErroVeiculo(e)),
  });

  const lista = verTodos ? abastecimentos : abastecimentos.slice(0, 8);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium">Resumo de {rotuloMes(mesAtual)}</p>
        {podeEditar && (
          <Button
            size="sm"
            variant="outline"
            className="ml-auto h-8 text-xs"
            onClick={() => {
              setForm(formVazio(kmAtual, ultimoPosto));
              setAberto(true);
            }}
          >
            <Plus className="size-3.5" /> Abastecer
          </Button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Numero
          rotulo="Gasto no mês"
          valor={formatBRL(resumo.custo)}
          apoio={`${resumo.quantidade} ${resumo.quantidade === 1 ? "abastecimento" : "abastecimentos"}`}
        />
        <Numero
          rotulo="Litros no mês"
          valor={`${decimalBR(resumo.litros, 1)} L`}
          apoio={resumo.precoMedioLitro != null ? `média de R$ ${decimalBR(resumo.precoMedioLitro, 3)} por litro` : undefined}
        />
        <Numero
          rotulo="Consumo médio"
          valor={consumo.kmPorLitro != null ? `${decimalBR(consumo.kmPorLitro, 1)} km/L` : "Sem dados"}
          apoio={
            resumo.kmPorLitro != null
              ? `no mês: ${decimalBR(resumo.kmPorLitro, 1)} km/L`
              : consumo.kmPorLitro == null
                ? "precisa de 2 tanques cheios com km"
                : undefined
          }
        />
        <Numero
          rotulo="Combustível por km"
          valor={consumo.custoPorKm != null ? `R$ ${decimalBR(consumo.custoPorKm, 2)}` : "Sem dados"}
          apoio={consumo.kmRodados > 0 ? `em ${kmBR(consumo.kmRodados)} medidos` : undefined}
        />
      </div>

      {abastecimentos.length === 0 ? (
        <p className="rounded-2xl border border-dashed p-4 text-center text-xs text-muted-foreground">
          Nenhum abastecimento registrado. Marque "tanque cheio" e informe o km para o consumo ser calculado.
        </p>
      ) : (
        <div className="space-y-2">
          {lista.map((a) => {
            const trecho = trechoPorEvento.get(a.id);
            return (
              <div key={a.id} className="flex items-start gap-2 rounded-xl border px-3 py-2 text-xs">
                <Fuel className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium tabular-nums">
                    {formatDate(a.data)}
                    {a.custo != null ? ` · ${formatBRL(Number(a.custo))}` : ""}
                    {a.litros != null ? ` · ${decimalBR(Number(a.litros), 2)} L` : ""}
                  </p>
                  <p className="text-muted-foreground tabular-nums">
                    {[
                      a.km != null ? kmBR(Number(a.km)) : "sem km",
                      a.preco_litro != null ? `R$ ${decimalBR(Number(a.preco_litro), 3)} por litro` : null,
                      a.tanque_cheio ? "tanque cheio" : "parcial",
                      a.posto || null,
                      a.despesa_id ? "aparece em despesas" : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {trecho && (
                    <p className="font-medium text-foreground tabular-nums">
                      {decimalBR(trecho.kmPorLitro, 1)} km/L em {kmBR(trecho.distancia)} · R${" "}
                      {decimalBR(trecho.custoPorKm, 2)} por km
                    </p>
                  )}
                </div>
                {podeExcluir && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-6 shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => onExcluirEvento(a.id)}
                    aria-label="Excluir abastecimento"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
              </div>
            );
          })}
          {abastecimentos.length > 8 && (
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setVerTodos((v) => !v)}>
              {verTodos ? "Mostrar menos" : `Ver todos (${abastecimentos.length})`}
            </Button>
          )}
        </div>
      )}

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Novo abastecimento</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Data">
              <Input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} />
            </Field>
            <Field label="Km no painel">
              <Input inputMode="numeric" value={form.km} onChange={(e) => setForm({ ...form, km: e.target.value })} />
            </Field>
            <Field label="Valor total (R$)">
              <Input inputMode="decimal" placeholder="0,00" value={form.valor} onChange={(e) => mudar("valor", e.target.value)} />
            </Field>
            <Field label="Litros">
              <Input inputMode="decimal" placeholder="0,00" value={form.litros} onChange={(e) => mudar("litros", e.target.value)} />
            </Field>
            <Field label="Preço por litro (R$)">
              <Input inputMode="decimal" placeholder="0,000" value={form.preco} onChange={(e) => mudar("preco", e.target.value)} />
            </Field>
            <Field label="Posto (opcional)">
              <Input value={form.posto} maxLength={80} onChange={(e) => setForm({ ...form, posto: e.target.value })} />
            </Field>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <Checkbox checked={form.tanque_cheio} onCheckedChange={(v) => setForm({ ...form, tanque_cheio: !!v })} />
              Completei o tanque
            </label>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <Checkbox
                checked={form.aparecer_em_despesas}
                onCheckedChange={(v) => setForm({ ...form, aparecer_em_despesas: !!v })}
              />
              Mostrar também em Despesas (categoria "Veículo")
            </label>
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Informe dois entre valor, litros e preço: o terceiro é calculado. O consumo sai entre dois tanques cheios.
            </p>
          </div>
          <DialogFooter>
            <Button onClick={() => salvar.mutate()} disabled={salvar.isPending}>
              Salvar abastecimento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
