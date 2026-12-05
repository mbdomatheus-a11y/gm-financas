import { useState } from "react";
import { Scale, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  dataBR,
  formatarKg,
  graficoPeso,
  hojeISO,
  numeroDigitado,
  variacaoPeso,
} from "@/lib/pet-regras";

import { Campo, useAcaoPet, Vazio } from "./comum";
import { excluirPeso, registrarPeso, type DadosPets, type Pet } from "./dados";

const LARGURA = 640;
const ALTURA = 200;

export function SecaoPeso({ pet, dados }: { pet: Pet; dados: DadosPets }) {
  const { ocupado, executar } = useAcaoPet();
  const [data, setData] = useState(hojeISO());
  const [peso, setPeso] = useState("");
  const pesos = dados.pesos.filter((p) => p.pet_id === pet.id);
  const g = graficoPeso(pesos, LARGURA, ALTURA, 24);
  const variacao = variacaoPeso(pesos);
  const recentes = [...pesos].sort((a, b) => (a.data < b.data ? 1 : -1));
  const ultimo = recentes[0];
  const primeiroPonto = g.pontos[0];
  const ultimoPonto = g.pontos[g.pontos.length - 1];

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 p-5">
          <Campo label="Data da pesagem">
            <Input type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </Campo>
          <Campo label="Peso (kg)">
            <Input
              inputMode="decimal"
              placeholder="Ex.: 2,7"
              className="w-32"
              value={peso}
              onChange={(e) => setPeso(e.target.value)}
            />
          </Campo>
          <Button
            disabled={ocupado || !peso.trim()}
            onClick={() =>
              executar(
                () => registrarPeso(pet, { data, peso_kg: numeroDigitado(peso), observacao: "" }),
                "Peso registrado.",
                () => setPeso(""),
              )
            }
          >
            Registrar peso
          </Button>
        </CardContent>
      </Card>

      {pesos.length === 0 && (
        <Vazio icone={<Scale className="size-5" />} texto="Nenhuma pesagem registrada." />
      )}

      {ultimo && (
        <Card>
          <CardContent className="space-y-3 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-2xl font-semibold tabular-nums">{formatarKg(ultimo.peso_kg)}</p>
              {variacao && <p className="text-sm text-muted-foreground">{variacao.texto}</p>}
            </div>
            {pesos.length > 1 && primeiroPonto && ultimoPonto ? (
              <svg
                viewBox={`0 0 ${LARGURA} ${ALTURA}`}
                className="w-full"
                role="img"
                aria-label={`Gráfico de peso de ${pet.nome}, de ${formatarKg(g.min)} a ${formatarKg(g.max)}`}
              >
                <line
                  x1="24"
                  y1={ALTURA - 24}
                  x2={LARGURA - 24}
                  y2={ALTURA - 24}
                  stroke="var(--border)"
                  strokeWidth="1"
                />
                <line
                  x1="24"
                  y1="24"
                  x2={LARGURA - 24}
                  y2="24"
                  stroke="var(--border)"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
                <text x="24" y="16" fontSize="12" fill="var(--muted-foreground)">
                  {formatarKg(g.max)}
                </text>
                <text x="24" y={ALTURA - 6} fontSize="12" fill="var(--muted-foreground)">
                  {formatarKg(g.min)} · {dataBR(primeiroPonto.data)}
                </text>
                <text
                  x={LARGURA - 24}
                  y={ALTURA - 6}
                  fontSize="12"
                  textAnchor="end"
                  fill="var(--muted-foreground)"
                >
                  {dataBR(ultimoPonto.data)}
                </text>
                <path
                  d={g.caminho}
                  fill="none"
                  stroke="var(--primary)"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {g.pontos.map((p) => (
                  <circle key={`${p.data}-${p.x}`} cx={p.x} cy={p.y} r="4" fill="var(--primary)">
                    <title>{`${dataBR(p.data)}: ${formatarKg(p.peso_kg)}`}</title>
                  </circle>
                ))}
              </svg>
            ) : (
              <p className="text-sm text-muted-foreground">
                Registre mais uma pesagem para ver o gráfico.
              </p>
            )}
            <div className="space-y-1">
              {recentes.map((p) => (
                <div key={p.id} className="flex items-center gap-3 text-sm tabular-nums">
                  <span className="w-24 text-muted-foreground">{dataBR(p.data)}</span>
                  <span className="flex-1 font-medium">{formatarKg(p.peso_kg)}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="hover:text-destructive"
                    disabled={ocupado}
                    onClick={() => executar(() => excluirPeso(p), "Pesagem excluída.")}
                    aria-label={`Excluir pesagem de ${dataBR(p.data)}`}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
