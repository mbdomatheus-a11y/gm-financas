import { History, Receipt, ShieldCheck, Stethoscope, Syringe, UtensilsCrossed } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { formatBRL } from "@/lib/format";
import {
  custoDoMesPorPet,
  custosPorMes,
  dataBR,
  hojeISO,
  labelMes,
  linhaDoTempo,
  TIPOS_CUSTO,
  type TipoEventoPet,
} from "@/lib/pet-regras";

import { Vazio } from "./comum";
import type { DadosPets, Pet } from "./dados";

const ICONE: Record<TipoEventoPet, typeof Syringe> = {
  vacina: Syringe,
  cuidado: ShieldCheck,
  consulta: Stethoscope,
  racao: UtensilsCrossed,
};

export function SecaoLinhaDoTempo({ pet, dados }: { pet: Pet; dados: DadosPets }) {
  const eventos = linhaDoTempo(dados, pet.id);
  if (eventos.length === 0)
    return (
      <Vazio
        icone={<History className="size-5" />}
        texto={`Ainda não há registros de ${pet.nome}. Vacinas, cuidados, consultas e trocas de ração aparecem aqui.`}
      />
    );
  return (
    <ol className="space-y-2">
      {eventos.map((e) => {
        const Icone = ICONE[e.tipo];
        return (
          <li key={e.id} className="flex items-start gap-3 rounded-2xl border p-4">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10">
              <Icone className="size-4 text-primary" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{e.titulo}</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {dataBR(e.data)}
                {e.detalhe ? ` · ${e.detalhe}` : ""}
              </p>
            </div>
            {e.valor ? (
              <span className="text-sm font-medium tabular-nums">{formatBRL(e.valor)}</span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

export function SecaoCustos({ pet, dados }: { pet: Pet; dados: DadosPets }) {
  const meses = custosPorMes(dados, pet.id);
  const mesAtual = hojeISO().slice(0, 7);
  const porPet = custoDoMesPorPet(dados, mesAtual);
  const totalCasa = Object.values(porPet).reduce((s, v) => s + v, 0);
  return (
    <div className="space-y-4">
      {dados.pets.length > 1 && (
        <Card>
          <CardContent className="space-y-2 p-5">
            <h3 className="text-sm font-semibold">Custo de {labelMes(mesAtual)} por pet</h3>
            {dados.pets.map((p) => (
              <div key={p.id} className="flex items-center justify-between text-sm tabular-nums">
                <span>{p.nome}</span>
                <span className="font-medium">{formatBRL(porPet[p.id] ?? 0)}</span>
              </div>
            ))}
            <div className="flex items-center justify-between border-t pt-2 text-sm font-semibold tabular-nums">
              <span>Total</span>
              <span>{formatBRL(totalCasa)}</span>
            </div>
          </CardContent>
        </Card>
      )}
      {meses.length === 0 ? (
        <Vazio
          icone={<Receipt className="size-5" />}
          texto={`Nenhum custo registrado para ${pet.nome}. Preencha o valor ao registrar ração, vacinas, cuidados e consultas.`}
        />
      ) : (
        <Card>
          <CardContent className="p-5">
            <h3 className="mb-3 text-sm font-semibold">Custo de {pet.nome} por mês e por tipo</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm tabular-nums">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="pb-2 font-medium">Mês</th>
                    {TIPOS_CUSTO.map((t) => (
                      <th key={t.value} className="pb-2 text-right font-medium">
                        {t.label}
                      </th>
                    ))}
                    <th className="pb-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {meses.map((m) => (
                    <tr key={m.mes} className="border-t">
                      <td className="py-2">{labelMes(m.mes)}</td>
                      {TIPOS_CUSTO.map((t) => (
                        <td key={t.value} className="py-2 text-right">
                          {m[t.value] ? formatBRL(m[t.value]) : "·"}
                        </td>
                      ))}
                      <td className="py-2 text-right font-semibold">{formatBRL(m.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Soma os valores informados nos registros do pet, mesmo os que não foram lançados como
              despesa.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
