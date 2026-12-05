import { useMemo, useState } from "react";
import { LineChart } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { dataBR, geometriaGrafico, type SerieIndicador } from "@/lib/saude-regras";

const LARGURA = 560;
const ALTURA = 180;

/** Gráfico de linha simples em SVG. A faixa cinza é a referência escrita no laudo mais recente, quando dá para ler. */
export function GraficoIndicador({ serie }: { serie: SerieIndicador }) {
  const g = geometriaGrafico(serie, LARGURA, ALTURA, 18);
  if (!g)
    return (
      <p className="rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">
        Os resultados deste indicador não são números, então não há gráfico. Veja a lista abaixo.
      </p>
    );
  const primeiro = g.pontos[0];
  const ultimo = g.pontos[g.pontos.length - 1];
  return (
    <figure className="space-y-1">
      <svg
        viewBox={`0 0 ${g.largura} ${g.altura}`}
        className="h-auto w-full text-primary"
        role="img"
        aria-label={`Evolução de ${serie.nome}: ${g.pontos.length} ${g.pontos.length === 1 ? "medição" : "medições"}`}
      >
        {g.faixa && (
          <rect
            x={0}
            y={g.faixa.y}
            width={g.largura}
            height={g.faixa.altura}
            className="fill-muted-foreground/15"
          />
        )}
        {g.pontos.length > 1 && (
          <polyline
            points={g.linha}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}
        {g.pontos.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={4} fill="currentColor">
            <title>
              {`${dataBR(p.ponto.data)}: ${p.ponto.valorTexto} ${p.ponto.unidade}`.trim()}
            </title>
          </circle>
        ))}
      </svg>
      <figcaption className="flex justify-between text-xs text-muted-foreground tabular-nums">
        <span>{primeiro ? dataBR(primeiro.ponto.data) : ""}</span>
        {g.faixa && <span>Faixa cinza: referência do laudo</span>}
        <span>{ultimo && g.pontos.length > 1 ? dataBR(ultimo.ponto.data) : ""}</span>
      </figcaption>
    </figure>
  );
}

/** Lista de indicadores da pessoa e a evolução do escolhido. Não diz se o resultado é bom ou ruim. */
export function EvolucaoIndicadores({ series }: { series: SerieIndicador[] }) {
  const [busca, setBusca] = useState("");
  const [chave, setChave] = useState<string | null>(null);
  const filtradas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return t
      ? series.filter((s) => s.nome.toLowerCase().includes(t) || s.chave.includes(t))
      : series;
  }, [series, busca]);
  const escolhida = series.find((s) => s.chave === chave) ?? filtradas[0] ?? null;

  if (series.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-muted">
            <LineChart className="size-5 text-muted-foreground" />
          </div>
          <p className="text-sm text-muted-foreground">
            Ainda não há resultados com indicador para esta pessoa. Ao salvar um exame com
            resultados, a evolução aparece aqui.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[.8fr_1.2fr]">
      <Card>
        <CardContent className="space-y-3 p-4">
          <Input
            placeholder="Buscar indicador"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          <ul className="max-h-[28rem] space-y-1 overflow-y-auto">
            {filtradas.length === 0 && (
              <li className="p-3 text-sm text-muted-foreground">Nenhum indicador com esse nome.</li>
            )}
            {filtradas.map((s) => {
              const ultimo = s.pontos[s.pontos.length - 1];
              return (
                <li key={s.chave}>
                  <button
                    type="button"
                    onClick={() => setChave(s.chave)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-muted",
                      escolhida?.chave === s.chave && "bg-muted",
                    )}
                  >
                    <span className="min-w-0">
                      <b className="block truncate font-semibold">{s.nome}</b>
                      <span className="text-xs text-muted-foreground">
                        {s.pontos.length} {s.pontos.length === 1 ? "medição" : "medições"}
                      </span>
                    </span>
                    <span className="shrink-0 text-right tabular-nums">
                      <b className="block font-semibold">
                        {ultimo?.valorTexto} {ultimo?.unidade}
                      </b>
                      <span className="text-xs text-muted-foreground">{dataBR(ultimo?.data)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      {escolhida && (
        <Card>
          <CardContent className="space-y-4 p-6">
            <div>
              <h2 className="text-lg font-semibold">
                {escolhida.nome}
                {escolhida.unidade ? ` (${escolhida.unidade})` : ""}
              </h2>
              <p className="text-sm text-muted-foreground">
                {escolhida.referencia
                  ? `Referência escrita no laudo mais recente: ${escolhida.referencia}`
                  : "O laudo não trouxe valor de referência."}
              </p>
            </div>
            <GraficoIndicador serie={escolhida} />
            {escolhida.unidadesDiferentes && (
              <p className="rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
                Os laudos usam unidades diferentes. O gráfico mostra só as medições na unidade mais
                recente; as outras estão na lista.
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="py-1 pr-3 font-medium">Data</th>
                    <th className="py-1 pr-3 font-medium">Resultado</th>
                    <th className="py-1 pr-3 font-medium">Referência do laudo</th>
                    <th className="py-1 font-medium">Exame</th>
                  </tr>
                </thead>
                <tbody>
                  {[...escolhida.pontos].reverse().map((p, i) => (
                    <tr key={i} className="border-t">
                      <td className="py-1.5 pr-3 tabular-nums">{dataBR(p.data)}</td>
                      <td className="py-1.5 pr-3 font-semibold tabular-nums">
                        {p.valorTexto} {p.unidade}
                      </td>
                      <td className="py-1.5 pr-3 text-muted-foreground">
                        {p.referencia || "Sem referência"}
                      </td>
                      <td className="py-1.5 text-muted-foreground">{p.exameTitulo}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
