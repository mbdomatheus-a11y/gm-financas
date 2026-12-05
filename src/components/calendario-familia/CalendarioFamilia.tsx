import { useMemo, useState } from "react";
import {
  Bell,
  Cake,
  CalendarClock,
  CalendarDays,
  Car,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  GraduationCap,
  HeartPulse,
  PartyPopper,
  PawPrint,
  Plane,
  Plus,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataFamiliaDialog, type RascunhoDataFamilia } from "@/components/calendario-familia/DataFamiliaDialog";
import { useCamadaPet, useCamadaVeiculo, useDatasFamilia } from "@/hooks/useDatasFamilia";
import { usePersistedState } from "@/hooks/usePersistedState";
import { usePessoasCasa } from "@/hooks/usePessoasCasa";
import {
  CAMADAS,
  CAMADAS_PADRAO,
  agruparPorDia,
  celulasDoMes,
  diasRestantes,
  filtrarCamadas,
  intervaloProximas,
  lembretesDeHoje,
  mesesDoIntervalo,
  ocorrenciasContas,
  ocorrenciasFamilia,
  ocorrenciasPet,
  ocorrenciasVeiculo,
  ordenarOcorrencias,
  primeiroDiaDoMes,
  somarMeses,
  textoDiasRestantes,
  ultimoDiaDoMes,
  type CamadaId,
  type ContaAVencer,
  type Ocorrencia,
} from "@/lib/datas-familia";
import { formatBRL, formatDate, monthKey, monthLabelLong, toISODate } from "@/lib/format";
import { cn } from "@/lib/utils";

export type AbaAgenda = "familia" | "contas";

/** Troca entre o calendário da família e o calendário financeiro de sempre. Só aparece para quem tem o módulo. */
export function AbasCalendarioFamilia({ aba, onAba }: { aba: AbaAgenda; onAba: (a: AbaAgenda) => void }) {
  const itens: { id: AbaAgenda; rotulo: string; icone: typeof Users }[] = [
    { id: "familia", rotulo: "Família", icone: Users },
    { id: "contas", rotulo: "Financeiro", icone: CreditCard },
  ];
  return (
    <div className="mb-4 flex rounded-full bg-muted p-1 sm:inline-flex" role="group" aria-label="Qual calendário mostrar">
      {itens.map((i) => (
        <button
          key={i.id}
          type="button"
          onClick={() => onAba(i.id)}
          aria-pressed={aba === i.id}
          className={cn(
            "inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
            aba === i.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <i.icone className="size-4" aria-hidden="true" /> {i.rotulo}
        </button>
      ))}
    </div>
  );
}

const ESTILO_CAMADA: Record<CamadaId, { cor: string; ponto: string; icone: typeof Users }> = {
  familia: { cor: "bg-primary/10 text-primary border-primary/30", ponto: "bg-primary", icone: Users },
  contas: { cor: "bg-warning/15 text-foreground border-warning/40", ponto: "bg-warning", icone: CreditCard },
  pet: { cor: "bg-success/10 text-success border-success/30", ponto: "bg-success", icone: PawPrint },
  veiculo: { cor: "bg-muted text-foreground border-border", ponto: "bg-foreground/60", icone: Car },
};

const ICONE_TIPO: Record<string, typeof Users> = {
  aniversario: Cake,
  comemorativa: PartyPopper,
  compromisso: CalendarClock,
  escola: GraduationCap,
  saude: HeartPulse,
  viagem: Plane,
};

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function iconeDe(o: Ocorrencia) {
  return o.camada === "familia" ? (ICONE_TIPO[o.tipo] ?? CalendarDays) : ESTILO_CAMADA[o.camada].icone;
}

/**
 * Calendário da família (05/12/2026). Fica dentro da rota /calendario, só para quem tem o módulo calendario_familia.
 * `contasDoMes` devolve os vencimentos que o calendário financeiro já calcula (camada "Contas a vencer").
 */
export function CalendarioFamilia({
  mes,
  onMes,
  contasDoMes,
  contasVersao,
}: {
  mes: string;
  onMes: (mes: string) => void;
  contasDoMes: (mes: string) => ContaAVencer[];
  /** Muda quando os dados financeiros mudam, para refazer a camada de contas. */
  contasVersao: unknown;
}) {
  const hoje = toISODate(new Date());
  const { data: pessoas = [] } = usePessoasCasa();
  const datasQ = useDatasFamilia(true);
  const datas = datasQ.data ?? [];
  const pet = useCamadaPet(true);
  const veiculos = useCamadaVeiculo(true);

  const [camadas, setCamadas] = usePersistedState<CamadaId[]>("calendario.familia.camadas", CAMADAS_PADRAO);
  const [diaSel, setDiaSel] = useState(mes === monthKey(new Date()) ? hoje : `${mes}-01`);
  const [rascunho, setRascunho] = useState<RascunhoDataFamilia | null>(null);

  // Camadas que existem para esta pessoa: Pet e Veículo somem se o módulo está desligado ou a consulta falhou.
  const disponiveis = CAMADAS.filter((c) => (c.id === "pet" ? !!pet : c.id === "veiculo" ? !!veiculos : true));
  const ativas = camadas.filter((c) => disponiveis.some((d) => d.id === c));

  const todas = (inicio: string, fim: string): Ocorrencia[] => {
    const contas = mesesDoIntervalo(inicio, fim).flatMap((m) => contasDoMes(m));
    return [
      ...ocorrenciasFamilia(datas, pessoas, inicio, fim),
      ...ocorrenciasContas(contas, inicio, fim),
      ...(pet ? ocorrenciasPet(pet.vacinas, pet.animais, inicio, fim) : []),
      ...(veiculos ? ocorrenciasVeiculo(veiculos, inicio, fim) : []),
    ];
  };

  const doMes = useMemo(
    () => todas(primeiroDiaDoMes(mes), ultimoDiaDoMes(mes)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mes, datas, pessoas, pet, veiculos, contasVersao],
  );
  const proximasTodas = useMemo(() => {
    const { inicio, fim } = intervaloProximas(hoje);
    return todas(inicio, fim);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoje, datas, pessoas, pet, veiculos, contasVersao]);

  const porDia = useMemo(() => agruparPorDia(filtrarCamadas(doMes, ativas)), [doMes, ativas]);
  const proximas = ordenarOcorrencias(filtrarCamadas(proximasTodas, ativas));
  // Lembretes valem só para as datas da família e não dependem das camadas ligadas.
  const lembretes = lembretesDeHoje(
    proximasTodas.filter((o) => o.camada === "familia"),
    hoje,
  );
  const celulas = useMemo(() => celulasDoMes(mes), [mes]);
  const doDia = porDia.get(diaSel) ?? [];

  function irPara(novo: string) {
    onMes(novo);
    setDiaSel(novo === monthKey(new Date()) ? hoje : `${novo}-01`);
  }

  function alternarCamada(id: CamadaId) {
    setCamadas((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  }

  function abrir(o: Ocorrencia) {
    if (o.camada !== "familia" || !o.dataFamiliaId) return;
    const d = datas.find((x) => x.id === o.dataFamiliaId);
    if (d) setRascunho({ ...d });
  }

  const linha = (o: Ocorrencia, comData: boolean) => {
    const I = iconeDe(o);
    const editavel = o.camada === "familia" && !!o.dataFamiliaId;
    const falta = diasRestantes(o.data, hoje);
    const conteudo = (
      <>
        <I className="size-4 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{o.titulo}</p>
          <p className="truncate text-xs opacity-80">
            {[comData ? formatDate(o.data) : null, o.hora, o.detalhe, o.automatico ? "Vem do cadastro da pessoa" : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        {o.valor != null && <span className="shrink-0 text-sm font-bold tabular-nums">{formatBRL(o.valor)}</span>}
        {comData && (
          <span className="shrink-0 rounded-full bg-background/70 px-2 py-0.5 text-xs font-medium tabular-nums">
            {textoDiasRestantes(falta)}
          </span>
        )}
      </>
    );
    const classe = cn("flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left", ESTILO_CAMADA[o.camada].cor);
    return editavel ? (
      <button key={o.id} type="button" onClick={() => abrir(o)} className={cn(classe, "hover:opacity-90")} aria-label={`Editar ${o.titulo}`}>
        {conteudo}
      </button>
    ) : (
      <div key={o.id} className={classe}>
        {conteudo}
      </div>
    );
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button variant="outline" size="icon" onClick={() => irPara(somarMeses(mes, -1))} aria-label="Mês anterior">
          <ChevronLeft className="size-4" />
        </Button>
        <h2 className="min-w-44 text-center text-base font-semibold">{monthLabelLong(mes)}</h2>
        <Button variant="outline" size="icon" onClick={() => irPara(somarMeses(mes, 1))} aria-label="Próximo mês">
          <ChevronRight className="size-4" />
        </Button>
        <Button variant="ghost" size="sm" onClick={() => irPara(monthKey(new Date()))}>
          Hoje
        </Button>
        <Button className="ml-auto gap-1.5" onClick={() => setRascunho({ data: diaSel })}>
          <Plus className="size-4" /> Nova data
        </Button>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="O que mostrar no calendário">
        {disponiveis.map((c) => {
          const on = ativas.includes(c.id);
          const I = ESTILO_CAMADA[c.id].icone;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => alternarCamada(c.id)}
              aria-pressed={on}
              className={cn(
                "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-opacity",
                ESTILO_CAMADA[c.id].cor,
                !on && "opacity-40",
              )}
            >
              <I className="size-3.5" aria-hidden="true" /> {c.rotulo}
            </button>
          );
        })}
      </div>

      {datasQ.isError && (
        <p className="mb-4 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          Não foi possível carregar as datas da família. As outras camadas continuam funcionando.
        </p>
      )}

      {lembretes.length > 0 && (
        <div className="mb-4 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <Bell className="size-4" aria-hidden="true" /> Lembretes de hoje
          </p>
          <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
            {lembretes.map((l) => (
              <li key={l.ocorrencia.id}>
                {l.ocorrencia.titulo}: {textoDiasRestantes(l.diasAntes).toLowerCase()}
                {l.ocorrencia.idade ? ` (faz ${l.ocorrencia.idade})` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      <Card>
        <CardContent className="p-2 sm:p-3">
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
            {DIAS_SEMANA.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {celulas.map((dia, i) => {
              if (!dia) return <div key={`v${i}`} className="min-h-14 rounded-md bg-muted/20 sm:min-h-24" />;
              const evs = porDia.get(dia) ?? [];
              const ehHoje = dia === hoje;
              const sel = dia === diaSel;
              const camadasDoDia = Array.from(new Set(evs.map((e) => e.camada)));
              return (
                <button
                  key={dia}
                  type="button"
                  onClick={() => setDiaSel(dia)}
                  aria-label={`${formatDate(dia)}${evs.length ? `, ${evs.length} marcação(ões)` : ""}`}
                  aria-pressed={sel}
                  className={cn(
                    "flex min-h-14 flex-col items-stretch gap-0.5 rounded-md border p-1 text-left transition-colors hover:bg-muted/50 sm:min-h-24",
                    sel && "border-primary ring-1 ring-primary",
                    ehHoje && "bg-primary/10",
                  )}
                >
                  <span className={cn("text-xs font-semibold tabular-nums", ehHoje && "text-primary")}>{Number(dia.slice(8, 10))}</span>
                  <div className="hidden flex-col gap-0.5 sm:flex">
                    {evs.slice(0, 3).map((e) => (
                      <span key={e.id} className={cn("truncate rounded-md border px-1 py-px text-xs", ESTILO_CAMADA[e.camada].cor)} title={e.titulo}>
                        {e.titulo}
                      </span>
                    ))}
                    {evs.length > 3 && <span className="text-xs text-muted-foreground tabular-nums">+{evs.length - 3} mais</span>}
                  </div>
                  <div className="flex flex-wrap gap-0.5 sm:hidden">
                    {camadasDoDia.map((c) => (
                      <span key={c} className={cn("size-1.5 rounded-full", ESTILO_CAMADA[c].ponto)} />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="mt-6">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <CalendarDays className="size-4" aria-hidden="true" /> {formatDate(diaSel)}
        </h3>
        {doDia.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed p-6 text-center">
            <p className="text-sm text-muted-foreground">Nada neste dia.</p>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setRascunho({ data: diaSel })}>
              <Plus className="size-4" /> Cadastrar data neste dia
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {doDia.map((o) => linha(o, false))}
          </div>
        )}
      </div>

      <div className="mt-8">
        <h3 className="mb-3 text-sm font-semibold">Próximas datas (30 dias)</h3>
        {proximas.length === 0 ? (
          <p className="rounded-3xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            Nada nos próximos 30 dias. Cadastre aniversários e compromissos para a casa toda lembrar.
          </p>
        ) : (
          <div className="space-y-2">
            {proximas.map((o) => linha(o, true))}
          </div>
        )}
      </div>

      <DataFamiliaDialog rascunho={rascunho} onClose={() => setRascunho(null)} />
    </>
  );
}
