import { History } from "lucide-react";
import { useHistoricoPrecos } from "@/hooks/useHistoricoPrecos";
import { acharProduto, vereditoPreco } from "@/lib/historico-precos";
import { formatBRL, formatDate } from "@/lib/format";

const COR = { abaixo: "text-success", "na-media": "text-foreground", acima: "text-destructive", "sem-base": "text-muted-foreground" } as const;

/** Mostra, para um item da lista de compras, o que o histórico de notas diz do preço. */
export function DicaPreco({ nome, preco }: { nome: string; preco?: number | null }) {
  const { produtos } = useHistoricoPrecos();
  const p = nome.trim().length >= 3 ? acharProduto(nome, produtos) : null;
  if (!p) return null;
  const v = preco && preco > 0 ? vereditoPreco(preco, p.compras, formatBRL) : null;
  return (
    <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
      <p className="flex flex-wrap items-center gap-1">
        <History className="size-3 shrink-0" />
        Seu histórico: média <strong className="text-foreground tabular-nums">{formatBRL(p.stats.media)}</strong> · última{" "}
        <span className="tabular-nums">{formatBRL(p.stats.ultimo)}</span>
        {p.stats.ultimoLocal ? ` em ${p.stats.ultimoLocal}` : ""} ({formatDate(p.stats.ultimaData)})
      </p>
      {v && v.faixa !== "sem-base" && <p className={`font-medium ${COR[v.faixa]}`}>{v.texto}</p>}
    </div>
  );
}
