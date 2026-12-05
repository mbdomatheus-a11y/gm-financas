import { cn } from "@/lib/utils";
import { ROTULO_SITUACAO, type Situacao } from "@/lib/veiculo-regras";

const CLASSE_SITUACAO: Record<Situacao, string> = {
  em_dia: "bg-success/10 text-success",
  perto: "bg-warning/15 text-warning-foreground dark:text-warning",
  vencida: "bg-destructive/10 text-destructive",
  sem_dados: "bg-muted text-muted-foreground",
};

export function SeloSituacao({ situacao, rotulo }: { situacao: Situacao; rotulo?: string | undefined }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold",
        CLASSE_SITUACAO[situacao],
      )}
    >
      {rotulo ?? ROTULO_SITUACAO[situacao]}
    </span>
  );
}

/** "1.234,56" ou "1234.56" vira número. Vazio vira null. Texto inválido vira NaN. */
export function numeroBR(texto: string | number | null | undefined): number | null {
  const t = String(texto ?? "").trim().replace(/\s/g, "");
  if (!t) return null;
  return Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
}

export function decimalBR(n: number, casas = 2): string {
  return n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

export function kmBR(n: number): string {
  return `${Math.round(n).toLocaleString("pt-BR")} km`;
}

export function Numero({ rotulo, valor, apoio }: { rotulo: string; valor: string; apoio?: string | undefined }) {
  return (
    <div className="rounded-xl border px-3 py-2">
      <p className="text-[11px] text-muted-foreground">{rotulo}</p>
      <p className="text-sm font-semibold tabular-nums">{valor}</p>
      {apoio && <p className="text-[11px] text-muted-foreground">{apoio}</p>}
    </div>
  );
}
