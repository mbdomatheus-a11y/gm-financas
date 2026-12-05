import { Check } from "lucide-react";

import { formatarCentavos, fraseDoSaldo } from "@/lib/vaquinha";
import type { VaquinhaPublica } from "@/lib/vaquinha.functions";

const dataBR = (iso: string | null) => {
  const [a, m, d] = String(iso ?? "")
    .slice(0, 10)
    .split("-");
  return a && m && d ? `${d}/${m}/${a}` : "";
};

/** Página pública da vaquinha (/vaquinha/<token>): só leitura, sem login. */
export function VaquinhaPublicaView({ v }: { v: VaquinhaPublica }) {
  return (
    <main className="min-h-dvh bg-background px-4 py-8 text-foreground">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Vaquinha{v.encerrada ? " encerrada" : ""}
          </p>
          <h1 className="break-words text-2xl font-bold">{v.titulo}</h1>
          <p className="text-sm text-muted-foreground tabular-nums">
            {dataBR(v.data)} · {formatarCentavos(v.totalCentavos)} entre {v.participantes.length}{" "}
            {v.participantes.length === 1 ? "pessoa" : "pessoas"}
          </p>
          {v.observacao && <p className="text-sm text-muted-foreground">{v.observacao}</p>}
        </header>

        <section className="space-y-3 rounded-2xl border bg-card p-5">
          <h2 className="text-lg font-semibold">Quem paga quem</h2>
          {v.gastos.length === 0 ? (
            <p className="text-sm text-muted-foreground">Ainda não há gastos lançados.</p>
          ) : v.acertos.length === 0 ? (
            <p className="flex items-center gap-2 text-sm font-medium text-success">
              <Check className="size-4" /> Tudo certo, ninguém deve nada.
            </p>
          ) : (
            <ul className="space-y-2">
              {v.acertos.map((a, i) => (
                <li key={i} className="rounded-xl bg-muted/50 p-3 text-sm">
                  <b className="font-semibold">{a.de}</b> paga{" "}
                  <b className="font-semibold tabular-nums">{formatarCentavos(a.valorCentavos)}</b>{" "}
                  para <b className="font-semibold">{a.para}</b>
                </li>
              ))}
            </ul>
          )}
          {v.chavePix && (
            <p className="text-sm">
              Chave Pix: <span className="select-all break-all font-medium">{v.chavePix}</span>
            </p>
          )}
          {v.pagamentos.length > 0 && (
            <div className="space-y-1 pt-1">
              <h3 className="text-sm font-semibold">Pagamentos já feitos</h3>
              <ul className="text-sm text-muted-foreground">
                {v.pagamentos.map((p, i) => (
                  <li key={i}>
                    {p.de} pagou{" "}
                    <span className="tabular-nums">{formatarCentavos(p.valorCentavos)}</span> para{" "}
                    {p.para}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="space-y-3 rounded-2xl border bg-card p-5">
          <h2 className="text-lg font-semibold">Saldo de cada um</h2>
          <ul className="divide-y text-sm">
            {v.saldos.map((s, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-3 py-2">
                <span className="flex-1 font-medium">{s.nome}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  pagou {formatarCentavos(s.pagou)} · parte {formatarCentavos(s.deveu)}
                </span>
                <span
                  className={
                    s.saldo > 0
                      ? "text-success"
                      : s.saldo < 0
                        ? "text-destructive"
                        : "text-muted-foreground"
                  }
                >
                  {fraseDoSaldo(s.saldo)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-3 rounded-2xl border bg-card p-5">
          <h2 className="text-lg font-semibold">Gastos</h2>
          {v.gastos.length === 0 && <p className="text-sm text-muted-foreground">Nenhum gasto.</p>}
          <ul className="divide-y text-sm">
            {v.gastos.map((g, i) => (
              <li key={i} className="flex items-start gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium">{g.descricao}</p>
                  <p className="text-xs text-muted-foreground">
                    {g.pagoPor} pagou · divide: {g.entreQuem}
                  </p>
                </div>
                <span className="font-semibold tabular-nums">
                  {formatarCentavos(g.valorCentavos)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <footer className="pb-6 text-center text-xs text-muted-foreground">
          Página só de leitura. As contas foram feitas no Control ALL, que apenas calcula e
          registra: os pagamentos são combinados entre vocês.
        </footer>
      </div>
    </main>
  );
}
