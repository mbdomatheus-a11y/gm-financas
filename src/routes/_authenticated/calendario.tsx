import { ExtratoPorDia } from "@/components/ExtratoPorDia";
import { createFileRoute, Link } from "@tanstack/react-router";
import { guardarMesSite, mesEscolhidoSite } from "@/lib/mes-escolhido";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Receipt,
  ShieldCheck,
  ShoppingCart,
} from "lucide-react";
import { toast } from "sonner";

import { AppLayout } from "@/components/AppLayout";
import { AssinaturaCalendario } from "@/components/AssinaturaCalendario";
import { AbasCalendarioFamilia, CalendarioFamilia, type AbaAgenda } from "@/components/calendario-familia/CalendarioFamilia";
import { useCalendarioFamiliaLiberado } from "@/hooks/useDatasFamilia";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useCartoes, useDespesas, useFaturasMes, useReceitas } from "@/hooks/useFinance";
import { useCotacao } from "@/hooks/useCotacao";
import { usePersistedState } from "@/hooks/usePersistedState";
import { aplicarRegrasFaturaMes } from "@/lib/fatura-mes";
import { lancamentosPorCompetencias } from "@/lib/recorrencia";
import { formatBRL, formatDate, monthKey, monthLabelLong, toBRL, toISODate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  agendaAppVinculada,
  enviarParaAgendaApp,
  eventosParaAgendaApp,
  gerarEventosMes,
  somarMes,
  ultimoDiaDoMes,
  useListaAgenda,
  useNotasAgenda,
  type Evento,
  type Tipo,
} from "@/lib/agenda-app";

export const Route = createFileRoute("/_authenticated/calendario")({
  head: () => ({
    meta: [
      { title: "Agenda | Control ALL" },
      {
        name: "description",
        content:
          "Calendário com faturas a vencer, notas fiscais lançadas, fim de garantias e itens aprovados da lista de compras.",
      },
    ],
  }),
  component: CalendarioPage,
});


const TIPOS: Record<Tipo, { rotulo: string; cor: string; ponto: string; icone: typeof CreditCard }> = {
  fatura: {
    rotulo: "Faturas",
    cor: "bg-warning/15 text-foreground border-warning/40",
    ponto: "bg-warning",
    icone: CreditCard,
  },
  nota: {
    rotulo: "Notas fiscais",
    cor: "bg-primary/10 text-primary border-primary/30",
    ponto: "bg-primary",
    icone: Receipt,
  },
  garantia: {
    rotulo: "Fim de garantia",
    cor: "bg-destructive/10 text-destructive border-destructive/30",
    ponto: "bg-destructive",
    icone: ShieldCheck,
  },
  lista: {
    rotulo: "Lista aprovada",
    cor: "bg-success/10 text-success border-success/30",
    ponto: "bg-success",
    icone: ShoppingCart,
  },
};

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function CalendarioPage() {
  const qc = useQueryClient();
  const cotacao = useCotacao();
  const hojeISO = toISODate(new Date());
  const [mes, setMes] = useState(() => mesEscolhidoSite() ?? monthKey(new Date()));
  // 28/10/2026: o mês escolhido fica salvo e vale também em Despesas e Receitas.
  useEffect(() => {
    guardarMesSite(mes);
  }, [mes]);
  const [diaSel, setDiaSel] = useState<string>(hojeISO);
  const [ativos, setAtivos] = usePersistedState<Tipo[]>("calendario.filtros", [
    "fatura",
    "nota",
    "garantia",
    "lista",
  ]);
  const [editando, setEditando] = useState<Evento | null>(null);
  const [visao, setVisao] = useState<"mes" | "ano" | "dia">("mes");
  const familiaLiberado = useCalendarioFamiliaLiberado();
  const [abaAgenda, setAbaAgenda] = usePersistedState<AbaAgenda>("calendario.familia.aba", "familia");

  const { data: despesas = [] } = useDespesas();
  const { data: faturasMes = [] } = useFaturasMes();
  const { data: cartoes = [] } = useCartoes();
  const { data: receitas = [] } = useReceitas();

  const { data: notas = [] } = useNotasAgenda();
  const { data: listaItens = [] } = useListaAgenda();

  const dadosAgenda = { despesas, faturasMes, cartoes, notas, listaItens, cotacao };
  const gerarEventos = (mes: string): Evento[] => gerarEventosMes(mes, dadosAgenda);

  const ano = mes.slice(0, 4);
  const eventosAno = useMemo(
    () => Array.from({ length: 12 }, (_, i) => gerarEventos(`${ano}-${String(i + 1).padStart(2, "0")}`)).flat(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [despesas, faturasMes, cartoes, notas, listaItens, ano, cotacao],
  );

  const visiveis = eventosAno.filter((e) => ativos.includes(e.tipo));
  const porDia = useMemo(() => {
    const m = new Map<string, Evento[]>();
    for (const e of visiveis) {
      if (!m.has(e.data)) m.set(e.data, []);
      m.get(e.data)!.push(e);
    }
    return m;
  }, [visiveis]);

  const celulas = useMemo(() => {
    const [a, m] = mes.split("-").map(Number);
    const primeiro = new Date(a!, m! - 1, 1).getDay();
    const dias = ultimoDiaDoMes(mes);
    const arr: (string | null)[] = Array(primeiro).fill(null);
    for (let d = 1; d <= dias; d++) arr.push(`${mes}-${String(d).padStart(2, "0")}`);
    while (arr.length % 7 !== 0) arr.push(null);
    return arr;
  }, [mes]);

  const eventosDoDia = porDia.get(diaSel) ?? [];

  // Entradas, saídas e resultado por dia no mês exibido (receitas por data de recebimento,
  // despesas e parcelas por vencimento). Mesma regra do card de previsão do Início.
  const financeiro = useMemo(() => {
    const dias = ultimoDiaDoMes(mes);
    const porDiaFin = new Map<string, { entradas: number; saidas: number }>();
    const bucket = (d: string) => {
      if (!porDiaFin.has(d)) porDiaFin.set(d, { entradas: 0, saidas: 0 });
      return porDiaFin.get(d)!;
    };
    for (const r of receitas as any[]) {
      if (monthKey(r.data_recebimento) !== mes) continue;
      const dia = Math.min(dias, new Date(r.data_recebimento).getDate());
      bucket(`${mes}-${String(dia).padStart(2, "0")}`).entradas += toBRL(Number(r.valor), r.moeda, cotacao);
    }
    const parcelas = aplicarRegrasFaturaMes(
      lancamentosPorCompetencias(despesas as any[], [mes]),
      faturasMes as any[],
    ).filter((p) => monthKey(p.vencimento) === mes);
    for (const p of parcelas) {
      const dia = Math.min(dias, new Date(p.vencimento).getDate());
      bucket(`${mes}-${String(dia).padStart(2, "0")}`).saidas += toBRL(Number(p.valor), p.despesa.moeda, cotacao);
    }
    let entradas = 0;
    let saidas = 0;
    for (const v of porDiaFin.values()) {
      entradas += v.entradas;
      saidas += v.saidas;
    }
    return { porDia: porDiaFin, entradas, saidas, resultado: entradas - saidas };
  }, [mes, receitas, despesas, faturasMes, cotacao]);

  function compacto(v: number): string {
    const abs = Math.abs(v);
    const txt = abs >= 1000 ? `${(abs / 1000).toFixed(1).replace(".", ",")}k` : abs.toFixed(0);
    return `${v < 0 ? "−" : "+"}${txt}`;
  }
  const totalFaturasMes = visiveis
    .filter((e) => e.tipo === "fatura" && e.data.slice(0, 7) === mes)
    .reduce((t, e) => t + (e.valor ?? 0), 0);

  function irParaMes(novo: string) {
    setMes(novo);
    const hoje = monthKey(new Date());
    setDiaSel(novo === hoje ? hojeISO : `${novo}-01`);
  }

  function alternarTipo(t: Tipo) {
    setAtivos((a) => (a.includes(t) ? a.filter((x) => x !== t) : [...a, t]));
  }

  // Agenda do iPhone: o app nativo grava os vencimentos num calendário "Control ALL".
  const [sincronizando, setSincronizando] = useState(false);
  const [vinculada, setVinculada] = useState(false);
  useEffect(() => {
    setVinculada(agendaAppVinculada());
  }, []);
  useEffect(() => {
    const aoResponder = (ev: Event) => {
      const r = (ev as CustomEvent<{ ok: boolean; total?: number; erro?: string; silencioso?: boolean }>).detail;
      if (r?.ok) setVinculada(true);
      // Sincronização automática em segundo plano: sem aviso na tela.
      if (r?.silencioso) return;
      setSincronizando(false);
      if (r?.ok) {
        toast.success(
          r.total
            ? `${r.total} vencimento(s) no calendário "Control ALL" do iPhone, com lembrete na véspera.`
            : "Agenda atualizada: nenhum vencimento em aberto nos próximos 12 meses.",
        );
      } else {
        toast.error(r?.erro ?? "Não consegui sincronizar com a agenda.");
      }
    };
    window.addEventListener("agenda-app-resultado", aoResponder);
    return () => window.removeEventListener("agenda-app-resultado", aoResponder);
  }, []);

  function sincronizarAgenda() {
    if (!enviarParaAgendaApp(eventosParaAgendaApp(dadosAgenda))) {
      toast.error("A sincronização com a agenda funciona no app do iPhone (versão 1.1.0 ou mais nova).");
      return;
    }
    setSincronizando(true);
  }

  // 05/12/2026: Calendário da família (módulo calendario_familia). Quem não tem o módulo não passa por aqui
  // e vê a Agenda financeira exatamente como antes.
  if (familiaLiberado && abaAgenda === "familia") {
    return (
      <AppLayout title="Agenda" description="Datas da família, contas a vencer, pet e veículo em um só lugar">
        <AbasCalendarioFamilia aba={abaAgenda} onAba={setAbaAgenda} />
        <CalendarioFamilia
          mes={mes}
          onMes={irParaMes}
          contasDoMes={(m) => gerarEventos(m).filter((e) => e.tipo === "fatura")}
          contasVersao={eventosAno}
        />
      </AppLayout>
    );
  }

  return (
    <AppLayout
      title="Agenda"
      description="Faturas, notas fiscais, garantias e lista de compras em um só lugar"
    >
      {familiaLiberado && <AbasCalendarioFamilia aba={abaAgenda} onAba={setAbaAgenda} />}
      <div className="mb-4 inline-flex rounded-full bg-muted p-1" role="group" aria-label="Tipo de visão">
        {(["mes", "dia", "ano"] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setVisao(v)}
            aria-pressed={visao === v}
            className={cn(
              "rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
              visao === v ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {v === "mes" ? "Mês" : v === "dia" ? "Por dia" : "Ano (12 meses)"}
          </button>
        ))}
      </div>

      {visao === "dia" && <ExtratoPorDia />}

      {/* Agenda do iPhone (só no app): depois de vinculada, sincroniza sozinha. */}
      {vinculada ? (
        <p className="mb-4 hidden items-center gap-1.5 text-xs text-muted-foreground native:flex">
          <CalendarPlus className="size-3.5" aria-hidden="true" />
          Agenda do iPhone vinculada: os vencimentos vão sozinhos para o calendário "Control ALL".
        </p>
      ) : (
        <div className="mb-6 hidden rounded-3xl border border-primary/20 bg-primary/5 p-5 native:block">
          <p className="text-sm font-semibold">Veja os vencimentos na agenda do iPhone</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Faturas, garantias e compras aprovadas entram no calendário "Control ALL", com lembrete na véspera.
          </p>
          <Button className="mt-4 w-full gap-2" disabled={sincronizando} onClick={sincronizarAgenda}>
            <CalendarPlus className="size-4" />
            {sincronizando ? "Vinculando…" : "Vincular à agenda do iPhone"}
          </Button>
        </div>
      )}

      {visao === "ano" && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Button variant="outline" size="icon" onClick={() => irParaMes(somarMes(mes, -12))} aria-label="Ano anterior">
            <ChevronLeft className="size-4" />
          </Button>
          <h2 className="min-w-20 text-center text-base font-semibold tabular-nums">{ano}</h2>
          <Button variant="outline" size="icon" onClick={() => irParaMes(somarMes(mes, 12))} aria-label="Próximo ano">
            <ChevronRight className="size-4" />
          </Button>
          <span className="text-xs text-muted-foreground">Toque num mês ou num dia para abrir.</span>
        </div>
      )}

      <div className={cn("mb-4 flex flex-wrap items-center gap-3", visao !== "mes" && "hidden")}>
        <Button variant="outline" size="icon" onClick={() => irParaMes(somarMes(mes, -1))} aria-label="Mês anterior">
          <ChevronLeft className="size-4" />
        </Button>
        <h2 className="min-w-44 text-center text-base font-semibold">
          {monthLabelLong(mes)}
        </h2>
        <Button variant="outline" size="icon" onClick={() => irParaMes(somarMes(mes, 1))} aria-label="Próximo mês">
          <ChevronRight className="size-4" />
        </Button>
        <Button variant="ghost" size="sm" onClick={() => irParaMes(monthKey(new Date()))}>
          Hoje
        </Button>
        <Input
          type="month"
          value={mes}
          onChange={(e) => e.target.value && irParaMes(e.target.value)}
          className="ml-auto h-9 w-40"
          aria-label="Ir para o mês"
        />
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        {(Object.keys(TIPOS) as Tipo[]).map((t) => {
          const on = ativos.includes(t);
          const I = TIPOS[t].icone;
          return (
            <button
              key={t}
              type="button"
              onClick={() => alternarTipo(t)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-opacity",
                TIPOS[t].cor,
                !on && "opacity-40",
              )}
              aria-pressed={on}
            >
              <I className="size-3.5" /> {TIPOS[t].rotulo}
            </button>
          );
        })}
        {totalFaturasMes > 0 && (
          <span className="ml-auto self-center text-xs text-muted-foreground">
            Faturas do mês: <strong className="text-foreground tabular-nums">{formatBRL(totalFaturasMes)}</strong>
          </span>
        )}
      </div>

      {visao === "ano" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 12 }, (_, i) => {
            const chave = `${ano}-${String(i + 1).padStart(2, "0")}`;
            const [a, m] = chave.split("-").map(Number);
            const primeiro = new Date(a!, m! - 1, 1).getDay();
            const dias = ultimoDiaDoMes(chave);
            const cels: (string | null)[] = Array(primeiro).fill(null);
            for (let d = 1; d <= dias; d++) cels.push(`${chave}-${String(d).padStart(2, "0")}`);
            const qtd = visiveis.filter((e) => e.data.slice(0, 7) === chave).length;
            return (
              <Card key={chave} className={cn(chave === monthKey(new Date()) && "border-primary")}>
                <CardContent className="p-4">
                  <button
                    type="button"
                    onClick={() => {
                      irParaMes(chave);
                      setVisao("mes");
                    }}
                    className="mb-2 flex w-full items-center justify-between text-left"
                  >
                    <span className="text-sm font-semibold capitalize">
                      {new Date(a!, m! - 1, 1).toLocaleDateString("pt-BR", { month: "long" })}
                    </span>
                    {qtd > 0 && (
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary tabular-nums">
                        {qtd} evento{qtd > 1 ? "s" : ""}
                      </span>
                    )}
                  </button>
                  <div className="grid grid-cols-7 gap-0.5 text-center text-xs text-muted-foreground tabular-nums">
                    {DIAS_SEMANA.map((d) => (
                      <div key={d}>{d[0]}</div>
                    ))}
                    {cels.map((dia, k) => {
                      if (!dia) return <div key={`v${k}`} />;
                      const evs = porDia.get(dia) ?? [];
                      const tipos = Array.from(new Set(evs.map((e) => e.tipo)));
                      return (
                        <button
                          key={dia}
                          type="button"
                          onClick={() => {
                            setMes(chave);
                            setDiaSel(dia);
                            setVisao("mes");
                          }}
                          className={cn(
                            "flex h-8 flex-col items-center justify-center rounded-lg text-xs hover:bg-muted",
                            dia === hojeISO && "bg-primary/10 font-bold text-primary",
                          )}
                          aria-label={`${formatDate(dia)}${evs.length ? `, ${evs.length} evento(s)` : ""}`}
                        >
                          {Number(dia.slice(8, 10))}
                          <span className="flex h-1.5 gap-px">
                            {tipos.slice(0, 3).map((t) => (
                              <span key={t} className={cn("size-1 rounded-full", TIPOS[t].ponto)} />
                            ))}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Card className={cn(visao !== "mes" && "hidden")}>
        <CardContent className="p-2 sm:p-3">
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
            {DIAS_SEMANA.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="mb-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-success/10 p-2">
              <p className="text-xs text-muted-foreground">Entradas</p>
              <p className="text-xs font-semibold text-success tabular-nums sm:text-sm">{formatBRL(financeiro.entradas)}</p>
            </div>
            <div className="rounded-xl bg-destructive/10 p-2">
              <p className="text-xs text-muted-foreground">Saídas</p>
              <p className="text-xs font-semibold text-destructive tabular-nums sm:text-sm">{formatBRL(financeiro.saidas)}</p>
            </div>
            <div className="rounded-xl bg-muted p-2">
              <p className="text-xs text-muted-foreground">Resultado</p>
              <p className={cn("text-xs font-semibold tabular-nums sm:text-sm", financeiro.resultado >= 0 ? "text-success" : "text-destructive")}>
                {formatBRL(financeiro.resultado)}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1">
            {celulas.map((dia, i) => {
              if (!dia) return <div key={`v${i}`} className="min-h-14 rounded-md bg-muted/20 sm:min-h-24" />;
              const evs = porDia.get(dia) ?? [];
              const fin = financeiro.porDia.get(dia);
              const resDia = fin ? fin.entradas - fin.saidas : 0;
              const ehHoje = dia === hojeISO;
              const sel = dia === diaSel;
              return (
                <button
                  key={dia}
                  type="button"
                  onClick={() => setDiaSel(dia)}
                  className={cn(
                    "flex min-h-14 flex-col items-stretch gap-0.5 rounded-md border p-1 text-left transition-colors hover:bg-muted/50 sm:min-h-24",
                    sel && "border-primary ring-1 ring-primary",
                    ehHoje && "bg-primary/10",
                  )}
                >
                  <span className={cn("text-xs font-semibold tabular-nums", ehHoje && "text-primary")}>
                    {Number(dia.slice(8, 10))}
                  </span>
                  {fin && (fin.entradas > 0 || fin.saidas > 0) && (
                    <span
                      className={cn(
                        "truncate text-xs font-medium tabular-nums",
                        resDia >= 0 ? "text-success" : "text-destructive",
                      )}
                      title={`Entradas ${formatBRL(fin.entradas)} · Saídas ${formatBRL(fin.saidas)}`}
                    >
                      {compacto(resDia)}
                    </span>
                  )}
                  <div className="hidden flex-col gap-0.5 sm:flex">
                    {evs.slice(0, 3).map((e) => (
                      <span
                        key={e.id}
                        className={cn("truncate rounded-md border px-1 py-px text-xs", TIPOS[e.tipo].cor)}
                        title={e.titulo}
                      >
                        {e.titulo}
                      </span>
                    ))}
                    {evs.length > 3 && (
                      <span className="text-xs text-muted-foreground tabular-nums">+{evs.length - 3} mais</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-0.5 sm:hidden">
                    {evs.slice(0, 4).map((e) => (
                      <span key={e.id} className={cn("size-1.5 rounded-full", TIPOS[e.tipo].ponto)} />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className={cn("mt-6", visao !== "mes" && "hidden")}>
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <CalendarDays className="size-4" /> {formatDate(diaSel)}
        </h3>
        {eventosDoDia.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed p-8 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted">
              <CalendarDays className="size-5 text-muted-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">Nada neste dia.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {eventosDoDia.map((e) => {
              const I = TIPOS[e.tipo].icone;
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => setEditando(e)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left hover:opacity-90",
                    TIPOS[e.tipo].cor,
                  )}
                >
                  <I className="size-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{e.titulo}</p>
                    {e.detalhe && <p className="truncate text-xs opacity-80">{e.detalhe}</p>}
                  </div>
                  {e.valor != null && (
                    <span className="shrink-0 text-sm font-bold tabular-nums">{formatBRL(e.valor)}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <AssinaturaCalendario />

      <EditarEventoDialog
        evento={editando}
        onClose={() => setEditando(null)}
        onSaved={() => {
          void qc.invalidateQueries({ queryKey: ["calendario-notas"] });
          void qc.invalidateQueries({ queryKey: ["calendario-lista"] });
          void qc.invalidateQueries({ queryKey: ["lista-compras"] });
          void qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("notas") });
          setEditando(null);
        }}
      />
    </AppLayout>
  );
}

function EditarEventoDialog({
  evento,
  onClose,
  onSaved,
}: {
  evento: Evento | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [dataCompra, setDataCompra] = useState("");
  const [garantiaFim, setGarantiaFim] = useState("");
  const [valor, setValor] = useState("");
  const [alerta, setAlerta] = useState("");
  const [chave, setChave] = useState<string | null>(null);

  // Reinicia os campos quando abre outro evento.
  if (evento && chave !== evento.id) {
    setChave(evento.id);
    setDataCompra(evento.ref?.data_compra ?? "");
    setGarantiaFim(evento.ref?.garantia_fim ?? "");
    setValor(evento.ref?.valor_total != null ? String(evento.ref.valor_total).replace(".", ",") : "");
    setAlerta(evento.ref?.alerta_em ?? "");
  }
  if (!evento && chave !== null) setChave(null);

  const salvar = useMutation({
    mutationFn: async () => {
      if (!evento) return;
      if (evento.tipo === "nota" || evento.tipo === "garantia") {
        const v = Number(valor.replace(/\./g, "").replace(",", "."));
        const { error } = await supabase
          .from("notas_fiscais")
          .update({
            data_compra: dataCompra || evento.ref.data_compra,
            garantia_fim: garantiaFim || null,
            valor_total: Number.isFinite(v) ? v : evento.ref.valor_total,
          })
          .eq("id", evento.ref.id);
        if (error) throw error;
      } else if (evento.tipo === "lista") {
        const { error } = await supabase
          .from("lista_compras")
          .update({ alerta_em: alerta || null })
          .eq("id", evento.ref.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("Lançamento atualizado.");
      onSaved();
    },
    onError: (e: any) => toast.error(e.message ?? "Não foi possível salvar."),
  });

  const marcarComprado = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("lista_compras")
        .update({ comprado: true, comprado_em: new Date().toISOString() })
        .eq("id", evento!.ref.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Item marcado como comprado.");
      onSaved();
    },
    onError: (e: any) => toast.error(e.message ?? "Não foi possível salvar."),
  });

  return (
    <Dialog open={!!evento} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="gap-5 rounded-2xl sm:max-w-md">
        {evento && (
          <>
            <DialogHeader>
              <DialogTitle>{evento.titulo}</DialogTitle>
              <DialogDescription className="tabular-nums">
                {formatDate(evento.data)}
                {evento.valor != null ? ` · ${formatBRL(evento.valor)}` : ""}
              </DialogDescription>
            </DialogHeader>

            {evento.tipo === "fatura" && (
              <div className="space-y-4">
                <div className="max-h-56 divide-y overflow-y-auto rounded-xl border text-sm">
                  {(evento.ref.itens as any[]).map((l) => (
                    <div key={l.id} className="flex min-h-10 items-center justify-between gap-3 px-4 py-2">
                      <span className="truncate">{l.despesa?.descricao}</span>
                      <span className="shrink-0 tabular-nums">{formatBRL(Number(l.valor))}</span>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  Para editar lançamentos ou o vencimento do cartão, use as telas abaixo.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button asChild variant="outline" size="sm" className="rounded-full px-4">
                    <Link to="/despesas">Abrir Despesas</Link>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="rounded-full px-4">
                    <Link to="/cartoes">Abrir Cartões</Link>
                  </Button>
                </div>
              </div>
            )}

            {(evento.tipo === "nota" || evento.tipo === "garantia") && (
              <div className="grid gap-4">
                <div className="space-y-2">
                  <Label htmlFor="cal-ev-compra">Data da compra</Label>
                  <Input id="cal-ev-compra" type="date" value={dataCompra} onChange={(e) => setDataCompra(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cal-ev-garantia">Fim da garantia</Label>
                  <Input id="cal-ev-garantia" type="date" value={garantiaFim} onChange={(e) => setGarantiaFim(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cal-ev-valor">Valor total (R$)</Label>
                  <Input id="cal-ev-valor" className="tabular-nums" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
                </div>
              </div>
            )}

            {evento.tipo === "lista" && (
              <div className="grid gap-4">
                <div className="space-y-2">
                  <Label htmlFor="cal-ev-prevista">Data prevista da compra</Label>
                  <Input id="cal-ev-prevista" type="date" value={alerta} onChange={(e) => setAlerta(e.target.value)} />
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="justify-self-start rounded-full px-4"
                  onClick={() => marcarComprado.mutate()}
                  disabled={marcarComprado.isPending}
                >
                  Marcar como comprado
                </Button>
              </div>
            )}

            <DialogFooter className="gap-3 sm:space-x-0">
              <Button variant="outline" onClick={onClose}>
                Fechar
              </Button>
              {evento.tipo !== "fatura" && (
                <Button onClick={() => salvar.mutate()} disabled={salvar.isPending}>
                  Salvar
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
