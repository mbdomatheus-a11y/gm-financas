import { useState } from "react";
import { Wallet } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatBRL } from "@/lib/format";
import {
  labelTipoSaude,
  nomePessoa,
  resumoGastos,
  type ItemLinhaTempo,
  type LinhaGasto,
  type ResumoGastos,
} from "@/lib/saude-regras";

function Lista({
  titulo,
  linhas,
  rotulo,
  total,
}: {
  titulo: string;
  linhas: LinhaGasto[];
  rotulo: (chave: string) => string;
  total: number;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">{titulo}</p>
      {linhas.length === 0 && <p className="text-sm text-muted-foreground">Sem gastos.</p>}
      {linhas.map((l) => (
        <div key={l.chave} className="space-y-1">
          <div className="flex justify-between gap-3 text-sm">
            <span className="truncate">
              {rotulo(l.chave)}{" "}
              <span className="text-xs text-muted-foreground">({l.quantidade})</span>
            </span>
            <b className="font-semibold tabular-nums">{formatBRL(l.total)}</b>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary"
              style={{
                width: `${total > 0 ? Math.max(2, Math.round((l.total / total) * 100)) : 0}%`,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function Bloco({
  titulo,
  resumo,
  pessoas,
}: {
  titulo: string;
  resumo: ResumoGastos;
  pessoas: { id: string; nome: string }[];
}) {
  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-base font-semibold">{titulo}</h3>
          <b className="text-lg font-semibold tabular-nums">{formatBRL(resumo.total)}</b>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <Lista
            titulo="Por pessoa"
            linhas={resumo.porPessoa}
            rotulo={(c) => nomePessoa(c, pessoas)}
            total={resumo.total}
          />
          <Lista
            titulo="Por tipo"
            linhas={resumo.porTipo}
            rotulo={labelTipoSaude}
            total={resumo.total}
          />
        </div>
      </CardContent>
    </Card>
  );
}

/** Gastos de saúde do mês e do ano, por pessoa e por tipo. Soma os registros que têm valor. */
export function GastosSaude({
  itens,
  pessoas,
}: {
  itens: ItemLinhaTempo[];
  pessoas: { id: string; nome: string }[];
}) {
  const [mes, setMes] = useState(() => new Date().toLocaleDateString("sv-SE").slice(0, 7));
  const ano = mes.slice(0, 4);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Wallet className="size-4" /> Soma de exames, consultas e eventos com valor, de todas as
          pessoas que você pode ver.
        </p>
        <div className="space-y-1.5">
          <Label className="text-xs">Mês</Label>
          <Input
            type="month"
            value={mes}
            onChange={(e) => e.target.value && setMes(e.target.value)}
          />
        </div>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Bloco
          titulo={`Mês ${mes.slice(5, 7)}/${ano}`}
          resumo={resumoGastos(itens, mes)}
          pessoas={pessoas}
        />
        <Bloco titulo={`Ano de ${ano}`} resumo={resumoGastos(itens, ano)} pessoas={pessoas} />
      </div>
    </div>
  );
}
