import { createFileRoute } from "@tanstack/react-router";
import { guardarMesSite, mesEscolhidoSite } from "@/lib/mes-escolhido";
import { CampoCategoria } from "@/components/CampoCategoria";
import { SelectBusca } from "@/components/SelectBusca";
import { useEffect, useMemo, useState, useRef } from "react";
import { useValorAdiado } from "@/hooks/useValorAdiado";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ChevronDown,
  CreditCard,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { PrimeiraCategoriaGuia } from "@/components/PrimeiraCategoriaGuia";
import { AppLayout } from "@/components/AppLayout";
import { BarraSoma, useSelecaoSoma } from "@/components/BarraSoma";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { IndiceReajusteField } from "@/components/IndiceReajusteField";
import { PixReceitas, contarSugestoesReceita, usePix } from "@/components/pix/AbaPix";
import { NavegadorMes } from "@/components/NavegadorMes";
import { MonthPicker } from "@/components/MonthPicker";
import {
  competenciaDe,
  HORIZONTE_SEM_PRAZO,
  PERIODICIDADES,
  projetarCompetencias,
  receitasPorCompetencias,
  somarMeses,
  type ModoReajuste,
  type Periodicidade,
  type RecorrenciaFixa,
} from "@/lib/recorrencia";
import { correspondeBuscaComValor } from "@/lib/busca";
import { excluirReceitaSerie, type ModoExclusao } from "@/lib/exclusao-recorrente";
import { ExcluirRecorrenteDialog } from "@/components/ExcluirRecorrenteDialog";
import { usePersistedState } from "@/hooks/usePersistedState";
import { usePrivacidadeValores } from "@/hooks/usePrivacidadeValores";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { useContasComSaldo } from "@/hooks/useContas";
import { definirTagsDoLancamento, useTags, useTagsDoLancamento } from "@/hooks/useTags";
import { SeletorTags } from "@/components/SeletorTags";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import {
  useCategorias,
  useCartoes,
  useProfilesList,
  useReceitas,
  RESPONSAVEIS_EXTRA,
} from "@/hooks/useFinance";
import { usePermissoes, useSession } from "@/hooks/useAuthData";
import { usePreferencias } from "@/hooks/usePreferencias";
import { receitasDoCiclo } from "@/lib/numeros-ciclo";
import { CartaoCarregando } from "@/components/CartaoCarregando";
import { useCotacao } from "@/hooks/useCotacao";
import { addMonths, currentMonthKey, formatBRL, formatDate, formatMoeda, monthKey, monthLabelLong, toBRL, toISODate, competenciaDaReceita, mesDoCiclo } from "@/lib/format";
import { nomeDoCiclo, rotuloDoCiclo } from "@/lib/rotulo-ciclo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/receitas")({
  validateSearch: (s: Record<string, unknown>): { novo?: boolean; editar?: string } => ({
    ...(s["novo"] === true || s["novo"] === "true" || s["novo"] === 1 ? { novo: true } : {}),
    // 15/11/2026: a tela Lançamentos abre a edição direto.
    ...(typeof s["editar"] === "string" && s["editar"] ? { editar: s["editar"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Receitas | Control ALL" },
      {
        name: "description",
        content: "Cadastre e acompanhe salários, freelances e rendimentos do casal por mês.",
      },
      { property: "og:title", content: "Receitas | Control ALL" },
      {
        property: "og:description",
        content: "Controle de receitas recorrentes e avulsas do casal.",
      },
    ],
  }),
  component: ReceitasPage,
});

const schema = z.object({
  descricao: z.string().trim().min(2, "Descrição obrigatória").max(120),
  valor: z.number().positive("Valor deve ser maior que zero"),
  moeda: z.enum(["BRL", "USD"]),
  categoria: z.string().min(1, "Selecione a categoria"),
  data_recebimento: z.string().min(10, "Informe a data"),
  recorrente: z.boolean(),
  frequencia: z.string().nullable(),
  responsavel: z.string().min(1, "Informe o responsável"),
  observacoes: z.string().max(500).nullable(),
  cartao_id: z.string().uuid().nullable(),
});

const emptyForm = {
  descricao: "",
  valor: "",
  moeda: "BRL",
  categoria: "",
  data_recebimento: toISODate(new Date()),
  recorrente: false,
  frequencia: "mensal",
  responsavel: "",
  observacoes: "",
  cartao_id: "",
  /** Conta de destino (módulo Contas). Só vai ao banco quando escolhida e a tabela existe. */
  conta_id: "",
  /** Mensal recorrente: "sem_prazo" ou "prazo" (repetir por N meses, usa recorrencia_meses). */
  recorrencia_duracao: "sem_prazo" as "sem_prazo" | "prazo",
  recorrencia_meses: "12",
  reajuste_tipo: "nenhum" as "nenhum" | ModoReajuste,
  reajuste_percentual: "",
  reajuste_valor_fixo: "",
  reajuste_periodicidade: "anual" as Periodicidade,
  reajuste_indice: "",
  reajuste_inicio: "",
};

function ReceitasPage() {
  const qc = useQueryClient();
  const cotacao = useCotacao();
  const { user } = useSession();
  const { can } = usePermissoes();
  const { data: receitas = [], isSuccess: receitasOk } = useReceitas();
  const { pronto: prefsOk, prefs: prefsCiclo } = usePreferencias();
  const receitasProntas = receitasOk && prefsOk;
  const { data: categorias = [] } = useCategorias("receita");
  const { data: cartoes = [] } = useCartoes();
  const { data: perfis = [] } = useProfilesList();
  const { formatar } = usePrivacidadeValores();

  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<any>(emptyForm);
  const [duplicata, setDuplicata] = useState<any | null>(null);
  // 07/11/2026: conta de destino e tags no formulário.
  const contasPg = useContasComSaldo(receitas as any, []);
  const contasDisponiveis = contasPg.tabelaPendente ? [] : contasPg.linhas;
  const { tabelaPendente: tagsPendentes } = useTags();
  const [tagsForm, setTagsForm] = useState<string[]>([]);
  const tagsAtuais = useTagsDoLancamento("receita", editId);
  useEffect(() => {
    if (editId && tagsAtuais.data) setTagsForm(tagsAtuais.data);
  }, [editId, tagsAtuais.data]);
  // Item 3 (backlog 2026-09-27): filtros e modo de exibição lembrados por
  // sessão (localStorage) e restaurados quando o usuário volta pra tela.
  const [tab, setTab] = usePersistedState<"total" | "fixa" | "variavel" | "pix">("receitas.tab", "total");
  // 28/10/2026: mês compartilhado com Despesas e Calendário (antes cada tela guardava o seu).
  const [filtroMes, setFiltroMes] = useState<string>(() => mesEscolhidoSite() ?? currentMonthKey());
  useEffect(() => {
    guardarMesSite(filtroMes);
  }, [filtroMes]);
  const [filtroMesCustom, setFiltroMesCustom] = usePersistedState("receitas.filtroMesCustom", currentMonthKey());
  // Aba PIX (24/10/2026): PIX recebidos pelo Open Finance esperando decisão.
  const { data: pixEntrada } = usePix("entrada");
  // A aba PIX segue o mês escolhido na tela (outubro mostra só os PIX de outubro).
  const mesPix =
    filtroMes === "todos"
      ? null
      : filtroMes === "custom"
        ? filtroMesCustom
        : filtroMes === "atual_proximo" || !filtroMes
          ? currentMonthKey()
          : filtroMes;
  const pixPendentes = (pixEntrada?.itens ?? []).filter(
    (p) => p.situacao === "pendente" && (!mesPix || p.data.slice(0, 7) === mesPix),
  ).length;
  useEffect(() => {
    if (tab === "pix" && pixEntrada && !pixEntrada.disponivel) setTab("total");
  }, [tab, pixEntrada, setTab]);
  const pixComSugestao = useMemo(
    () => contarSugestoesReceita(pixEntrada?.itens, receitas as any[], mesPix),
    [pixEntrada, receitas, mesPix],
  );
  const [filtroCat, setFiltroCat] = usePersistedState("receitas.filtroCat", "todas");
  const [filtroResp, setFiltroResp] = usePersistedState("receitas.filtroResp", "todos");
  const [busca, setBusca] = useState("");
  const buscaAdiada = useValorAdiado(busca, 250);
  const [modoLista, setModoLista] = usePersistedState<"lista" | "cartao">(
    "receitas.modoLista",
    "lista",
  );

  /** 61 meses: 2 anos anteriores, mês atual e 3 anos à frente (igual a despesas) */
  const meses = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 61 }, (_, i) =>
      mesDoCiclo(+ 36 - i),
    );
  }, []);

  /** Competências a carregar: se o usuário está em um mês específico, só aquele mês! */
  const competenciasParaFiltro = useMemo(() => {
    if (filtroMes === "todos") {
      return meses.slice().reverse();
    }
    if (filtroMes === "custom") {
      return [filtroMesCustom];
    }
    if (filtroMes === "atual_proximo" || !filtroMes) {
      return [currentMonthKey()];
    }
    return [filtroMes];
  }, [filtroMes, filtroMesCustom, meses]);

  const lista = useMemo(() => {
    // 08/11/2026: um ciclo só usa a janela da regra do ciclo (data prevista de D até D-1 do mês seguinte).
    const projetadas =
      competenciasParaFiltro.length === 1
        ? receitasDoCiclo(receitas as any[], competenciasParaFiltro[0]!, prefsCiclo.dia_virada)
        : receitasPorCompetencias(receitas as any[], competenciasParaFiltro);
    return projetadas.filter((r) => {
      if (tab !== "total" && r.tipo !== tab) return false;
      if (filtroCat !== "todas" && r.categoria !== filtroCat) return false;
      if (filtroResp !== "todos" && r.responsavel !== filtroResp) return false;
      if (
        buscaAdiada &&
        !correspondeBuscaComValor(
          `${r.descricao} ${r.categoria} ${r.responsavel}`,
          Number(r.valor),
          buscaAdiada,
        )
      )
        return false;
      return true;
    });
  }, [receitas, competenciasParaFiltro, tab, filtroCat, filtroResp, buscaAdiada, prefsCiclo.dia_virada]);

  const chips = [
    filtroMes !== currentMonthKey() &&
      filtroMes !== "todos" &&
      filtroMes !== "custom" &&
      filtroMes !== "atual_proximo" && {
        label: rotuloDoCiclo(filtroMes),
        clear: () => setFiltroMes(currentMonthKey()),
      },
    filtroMes === "todos" && {
      label: "Todos os meses",
      clear: () => setFiltroMes(currentMonthKey()),
    },
    filtroMes === "custom" && {
      label: `Mês: ${monthLabelLong(filtroMesCustom)}`,
      clear: () => setFiltroMes(currentMonthKey()),
    },
    tab !== "total" && tab !== "pix" && {
      label: tab === "fixa" ? "Somente fixas" : "Somente variáveis",
      clear: () => setTab("total"),
    },
    filtroCat !== "todas" && { label: filtroCat, clear: () => setFiltroCat("todas") },
    filtroResp !== "todos" && { label: filtroResp, clear: () => setFiltroResp("todos") },
    !!busca && { label: `"${busca}"`, clear: () => setBusca("") },
  ].filter(Boolean) as { label: string; clear: () => void }[];

  function limparFiltros() {
    setFiltroMes(currentMonthKey());
    setTab("total");
    setFiltroCat("todas");
    setFiltroResp("todos");
    setBusca("");
  }

  const total = lista.reduce(
    (s: number, r: any) => s + toBRL(Number(r.valor), r.moeda, cotacao),
    0,
  );

  const primeiroNome = (nome?: string | null) => nome?.trim().split(/\s+/)[0] || "Titular não informado";

  const soma = useSelecaoSoma();
  const totalSelecionadoReceitas = (lista as any[])
    .filter((r) => soma.ids.has(String(r.id)))
    .reduce((t, r) => t + toBRL(Number(r.valor), r.moeda, cotacao), 0);

  const grupos = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const r of lista as any[]) {
      // usa r.competencia para agrupamento (já vem preenchido pela projeção dinâmica)
      const k = modoLista === "cartao" ? r.cartao_id ?? "sem" : (r.competencia ?? competenciaDaReceita(r.data_recebimento));
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(r);
    }
    return Array.from(map, ([key, itens]) => ({
      key,
      label:
        modoLista === "cartao"
          ? (() => {
              const cartao: any = cartoes.find((c: any) => c.id === key);
              return cartao
                ? `${cartao.apelido ?? cartao.bandeira ?? "Cartão"} •${cartao.final ?? ""} · ${primeiroNome(cartao.titular)}`
                : "Sem atribuição";
            })()
          : rotuloDoCiclo(key),
      itens: itens.sort(
        (a, b) => new Date(b.data_recebimento).getTime() - new Date(a.data_recebimento).getTime(),
      ),
      total: itens.reduce((s, r) => s + toBRL(Number(r.valor), r.moeda, cotacao), 0),
    })).sort((a, b) =>
      modoLista === "cartao" ? b.total - a.total : b.key.localeCompare(a.key),
    );
  }, [lista, cotacao, modoLista, cartoes]);

  const [fechados, setFechados] = useState<Record<string, boolean>>({});
  const mesAtual = currentMonthKey();
  const estaAberto = (key: string) =>
    fechados[key] === undefined
      ? (modoLista === "lista" ? key === mesAtual : true) || grupos.length === 1
      : !fechados[key];

  /** Item 3 (plano de 2026-10-02, Frente 3): mesmo valor + mesma data já
   * cadastrados exige confirmação explícita antes de deixar entrar um
   * segundo lançamento igual — por padrão só o primeiro é salvo. Mesma
   * trava já existente em `/despesas` (`possivelDuplicata`), aqui em
   * paridade pra receitas (que antes não tinha checagem nenhuma). */
  const possivelDuplicata = useMemo(() => {
    if (editId) return null;
    const valorNum = Number(String(form.valor).replace(",", "."));
    if (!valorNum || !form.data_recebimento) return null;
    return (
      receitas.find(
        (r: any) =>
          Math.abs(Number(r.valor) - valorNum) < 0.01 &&
          r.data_recebimento === form.data_recebimento,
      ) ?? null
    );
  }, [receitas, editId, form.valor, form.data_recebimento]);

  function tentarSalvar(continuar = false) {
    if (possivelDuplicata && !duplicata) {
      setDuplicata(possivelDuplicata);
      return;
    }
    salvar.mutate({ continuar });
  }

  const searchRec = Route.useSearch();
  const navegarRec = Route.useNavigate();
  useEffect(() => {
    if (!searchRec.novo) return;
    setEditId(null);
    setForm(emptyForm);
    setDuplicata(null);
    setTagsForm([]);
    setOpen(true);
    void navegarRec({ search: {} as never, replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchRec.novo]);

  function abrirNova() {
    setEditId(null);
    setForm(emptyForm);
    setDuplicata(null);
    setTagsForm([]);
    setOpen(true);
  }

  // 15/11/2026: ?editar=<id> vindo da tela Lançamentos abre a edição uma vez.
  const editarAbertoRef = useRef<string | null>(null);
  useEffect(() => {
    const alvo = ((searchRec as any).editar ?? null) as string | null;
    if (!alvo || editarAbertoRef.current === alvo) return;
    const item = (receitas as any[]).find((x) => x.id === alvo);
    if (!item) return;
    editarAbertoRef.current = alvo;
    abrirEdicao(item);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchRec, receitas]);

  function abrirEdicao(r: any) {
    if (!can("receitas", "editar")) return;
    setEditId(r.id);
    setDuplicata(null);
    setTagsForm([]);
    setForm({
      descricao: r.descricao ?? "",
      valor: String(r.valor ?? ""),
      moeda: r.moeda ?? "BRL",
      categoria: r.categoria ?? "",
      data_recebimento: r.data_recebimento,
      recorrente: !!r.recorrente,
      frequencia: r.frequencia ?? "mensal",
      responsavel: r.responsavel ?? "",
      observacoes: r.observacoes ?? "",
      cartao_id: r.cartao_id ?? "",
      conta_id: r.conta_id ?? "",
      recorrencia_duracao: r.recorrencia_meses ? "prazo" : "sem_prazo",
      recorrencia_meses: String(r.recorrencia_meses ?? 12),
      reajuste_tipo:
        r.reajuste_modo === "fixo" ? "fixo" : r.reajuste_percentual ? "percentual" : "nenhum",
      reajuste_percentual: r.reajuste_percentual ? String(r.reajuste_percentual) : "",
      reajuste_valor_fixo: r.reajuste_valor_fixo ? String(r.reajuste_valor_fixo) : "",
      reajuste_periodicidade: r.reajuste_periodicidade ?? "anual",
      reajuste_indice: r.reajuste_indice ?? "",
      reajuste_inicio: r.reajuste_inicio ?? "",
    });
    setOpen(true);
  }

  const ehMensalRecorrente = form.recorrente && form.frequencia === "mensal";
  const valorDigitado = Number(String(form.valor).replace(",", ".")) || 0;
  const percentualReajuste = Number(String(form.reajuste_percentual).replace(",", ".")) || 0;
  const valorFixoReajuste = Number(String(form.reajuste_valor_fixo).replace(",", ".")) || 0;
  const recorrenciaComPrazo = ehMensalRecorrente && form.recorrencia_duracao === "prazo";
  const mesesRecorrencia = Math.max(1, Math.min(600, Number(form.recorrencia_meses) || 1));

  /** Recorrência mensal configurada no formulário (só quando frequência = mensal).
   * Sem prazo por padrão; "repetir por N meses" grava recorrencia_meses (já lido por recorrenciaDaReceita). */
  const recorrencia: RecorrenciaFixa | null = ehMensalRecorrente
    ? {
        valor: valorDigitado,
        inicio: form.data_recebimento,
        semPrazo: !recorrenciaComPrazo,
        meses: recorrenciaComPrazo ? mesesRecorrencia : null,
        reajuste:
          form.reajuste_tipo !== "nenhum" &&
          ((form.reajuste_tipo === "percentual" && percentualReajuste !== 0) ||
            (form.reajuste_tipo === "fixo" && valorFixoReajuste !== 0))
            ? {
                modo: form.reajuste_tipo,
                percentual: percentualReajuste,
                valorFixo: valorFixoReajuste,
                periodicidade: form.reajuste_periodicidade,
                inicio: form.reajuste_inicio || null,
                indice: form.reajuste_indice || null,
              }
            : null,
      }
    : null;

  /** Só usada como prévia (badge com o próximo valor reajustado) — a geração real acontece no salvar. */
  const projecaoPreview = useMemo(() => {
    if (!recorrencia || valorDigitado <= 0 || !recorrencia.inicio) return [];
    const inicio = competenciaDe(recorrencia.inicio);
    return projetarCompetencias(recorrencia, inicio, somarMeses(inicio, HORIZONTE_SEM_PRAZO - 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    ehMensalRecorrente,
    valorDigitado,
    form.data_recebimento,
    form.reajuste_tipo,
    percentualReajuste,
    valorFixoReajuste,
    form.reajuste_periodicidade,
    form.reajuste_inicio,
  ]);
  const proximoReajuste = projecaoPreview.find((c, i) => {
    if (i === 0) return false;
    const anterior = projecaoPreview[i - 1];
    return !!anterior && c.valor !== anterior.valor;
  });

  const salvar = useMutation({
    mutationFn: async (_opcoes?: { continuar?: boolean }): Promise<string[]> => {
      const parsed = schema.parse({
        ...form,
        valor: Number(String(form.valor).replace(",", ".")),
        frequencia: form.recorrente ? form.frequencia : null,
        observacoes: form.observacoes || null,
        cartao_id: form.cartao_id || null,
      });
      // conta_id só entra no payload com conta escolhida e módulo Contas disponível;
      // na edição, limpa a conta antiga se o usuário tirou a escolha.
      const receitaOriginal: any = editId ? receitas.find((r: any) => r.id === editId) : null;
      const vinculoConta: { conta_id?: string | null } =
        form.conta_id && !contasPg.tabelaPendente
          ? { conta_id: form.conta_id }
          : receitaOriginal?.conta_id
            ? { conta_id: null }
            : {};
      const gravarTags = async (ids: string[]) => {
        const tinhaTags = !!editId && (tagsAtuais.data?.length ?? 0) > 0;
        if (tagsPendentes || !ids.length || (!tagsForm.length && !tinhaTags)) return;
        try {
          for (const id of ids) await definirTagsDoLancamento("receita", id, tagsForm);
        } catch {
          toast.error("Receita salva, mas as tags não foram gravadas.");
        }
      };

      if (editId) {
        const payload: any = {
          ...parsed,
          ...vinculoConta,
          recorrencia_inicio: recorrencia ? recorrencia.inicio : null,
          recorrencia_sem_prazo: Boolean(recorrencia?.semPrazo),
          recorrencia_meses: recorrencia?.meses ?? null,
          reajuste_modo: recorrencia?.reajuste?.modo ?? null,
          reajuste_percentual:
            recorrencia?.reajuste?.modo === "percentual" ? recorrencia.reajuste.percentual : null,
          reajuste_valor_fixo:
            recorrencia?.reajuste?.modo === "fixo" ? recorrencia.reajuste.valorFixo : null,
          reajuste_periodicidade: recorrencia?.reajuste?.periodicidade ?? null,
          reajuste_indice: recorrencia?.reajuste?.indice ?? null,
          reajuste_inicio: recorrencia?.reajuste?.inicio ?? null,
        };
        const { error } = await supabase.from("receitas").update(payload).eq("id", editId);
        if (error) throw error;
        await gravarTags([editId]);
        return [editId];
      }

      const base: any = { ...parsed, ...vinculoConta, created_by: user?.id ?? null };
      let rows: any[];

      if (recorrencia && parsed.recorrente && parsed.frequencia === "mensal") {
        // Mensal recorrente: salva apenas 1 row (sem prazo ou por N meses), projeção dinâmica em tempo real
        rows = [
          {
            ...base,
            recorrencia_inicio: recorrencia.inicio,
            recorrencia_sem_prazo: recorrencia.semPrazo,
            recorrencia_meses: recorrencia.meses ?? null,
            reajuste_modo: recorrencia.reajuste?.modo ?? null,
            reajuste_percentual:
              recorrencia.reajuste?.modo === "percentual" ? recorrencia.reajuste.percentual : null,
            reajuste_valor_fixo:
              recorrencia.reajuste?.modo === "fixo" ? recorrencia.reajuste.valorFixo : null,
            reajuste_periodicidade: recorrencia.reajuste?.periodicidade ?? null,
            reajuste_indice: recorrencia.reajuste?.indice ?? null,
            reajuste_inicio: recorrencia.reajuste?.inicio ?? null,
          },
        ];
      } else if (recorrencia && parsed.recorrente) {
        // Sem prazo com periodicidade anual/semestral
        rows = [
          {
            ...base,
            recorrencia_inicio: recorrencia.inicio,
            recorrencia_sem_prazo: true,
            recorrencia_meses: null,
            reajuste_modo: recorrencia.reajuste?.modo ?? null,
            reajuste_percentual:
              recorrencia.reajuste?.modo === "percentual" ? recorrencia.reajuste.percentual : null,
            reajuste_valor_fixo:
              recorrencia.reajuste?.modo === "fixo" ? recorrencia.reajuste.valorFixo : null,
            reajuste_periodicidade: recorrencia.reajuste?.periodicidade ?? null,
            reajuste_indice: recorrencia.reajuste?.indice ?? null,
            reajuste_inicio: recorrencia.reajuste?.inicio ?? null,
          },
        ];
      } else if (parsed.recorrente) {
        // Semanal/bimestral: mantém o modelo simples anterior (12 ocorrências, valor fixo).
        rows = [base];
        const step = parsed.frequencia === "semanal" ? 0 : 1;
        for (let i = 1; i <= 11; i++) {
          const d =
            parsed.frequencia === "semanal"
              ? new Date(
                  new Date(`${parsed.data_recebimento}T12:00:00`).getTime() + i * 7 * 86400000,
                )
              : addMonths(new Date(`${parsed.data_recebimento}T12:00:00`), i * (step || 1));
          rows.push({ ...base, data_recebimento: toISODate(d) });
        }
      } else {
        rows = [base];
      }

      const { data: inseridas, error } = await supabase.from("receitas").insert(rows).select("id");
      if (error) throw error;
      const ids = (inseridas ?? []).map((r: any) => String(r.id));
      await gravarTags(ids);
      return ids;
    },
    onSuccess: (_ids, opcoes) => {
      if (opcoes?.continuar && !editId) {
        // "Salvar e adicionar outro": mantém data, conta/cartão, categoria e responsável.
        toast.success("Receita salva. Pode lançar a próxima.");
        setDuplicata(null);
        setTagsForm([]);
        setForm((f: any) => ({
          ...emptyForm,
          data_recebimento: f.data_recebimento,
          cartao_id: f.cartao_id,
          conta_id: f.conta_id,
          categoria: f.categoria,
          responsavel: f.responsavel,
          moeda: f.moeda,
        }));
        qc.invalidateQueries();
        return;
      }
      toast.success(editId ? "Receita atualizada" : "Receita cadastrada");
      setOpen(false);
      setEditId(null);
      setForm(emptyForm);
      setDuplicata(null);
      setTagsForm([]);
      qc.invalidateQueries();
    },
    onError: (e: any) => toast.error(e?.errors?.[0]?.message ?? e.message ?? "Erro ao salvar"),
  });

  // Exclusão: confere se a linha foi mesmo apagada (RLS bloqueia sem erro). Receita fixa projetada
  // para meses futuros vem do lançamento de origem, então a exclusão atinge esse lançamento.
  const [receitaFixaParaExcluir, setReceitaFixaParaExcluir] = useState<any | null>(null);
  const excluir = useMutation({
    mutationFn: async ({ r, modo }: { r: any; modo?: ModoExclusao }) => {
      if (r.recorrente && modo) {
        const alvoSerie = String(r.projetada ? r.receita_id : r.id);
        const { data: linha, error: erroLinha } = await supabase.from("receitas").select("*").eq("id", alvoSerie).single();
        if (erroLinha || !linha) throw new Error("Não foi possível localizar esta receita.");
        await excluirReceitaSerie(supabase, linha, r.competencia ?? competenciaDe(r.data_recebimento), modo);
        return 1;
      }
      const alvo = String(r.projetada ? r.receita_id : r.id);
      const { data, error } = await supabase.from("receitas").delete().eq("id", alvo).select("id");
      if (error) throw error;
      if (!data || data.length === 0) throw new Error("Não foi possível excluir esta receita. Verifique suas permissões.");
      return data.length;
    },
    onSuccess: (n) => {
      if (!n) return;
      toast.success("Receita excluída");
      void qc.invalidateQueries({ queryKey: ["receitas"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Erro ao excluir receita"),
  });

  const responsaveis = [...perfis.map((p: any) => p.nome), RESPONSAVEIS_EXTRA];

  return (
    <AppLayout
      title="Receitas"
      description={receitasProntas ? `${lista.length} lançamento(s) · ${formatar(total)}` : "Carregando receitas..."}
      actions={
        can("receitas", "editar") && (
          <Button size="sm" onClick={abrirNova} data-tour="nova-receita">
            <Plus className="size-4" /> Nova
          </Button>
        )
      }
    >
      <div className="mb-6 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
            <TabsList className="h-10">
              <TabsTrigger value="total" className="px-3.5 py-2 text-xs">
                Total
              </TabsTrigger>
              <TabsTrigger value="fixa" className="px-3.5 py-2 text-xs">
                Fixas
              </TabsTrigger>
              <TabsTrigger value="variavel" className="px-3.5 py-2 text-xs">
                Variáveis
              </TabsTrigger>
              {pixEntrada?.disponivel && (
                <TabsTrigger value="pix" className="gap-1 px-3.5 py-2 text-xs">
                  PIX
                  {pixPendentes > 0 && (
                    <span className="rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
                      {pixPendentes}
                    </span>
                  )}
                </TabsTrigger>
              )}
            </TabsList>
          </Tabs>

          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar descrição, categoria ou responsável"
              className="h-11 pl-9"
            />
          </div>

          <Tabs value={modoLista} onValueChange={(v) => setModoLista(v as "lista" | "cartao")}>
            <TabsList className="h-10">
              <TabsTrigger value="lista" className="gap-1 px-3.5 py-2 text-xs">
                <List className="size-3.5" /> Por mês
              </TabsTrigger>
              <TabsTrigger value="cartao" className="gap-1 px-3.5 py-2 text-xs">
                <CreditCard className="size-3.5" /> Por cartão
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <NavegadorMes
          valor={
            filtroMes === "todos"
              ? null
              : filtroMes === "custom"
                ? filtroMesCustom
                : filtroMes === "atual_proximo"
                  ? currentMonthKey()
                  : filtroMes
          }
          onChange={(m) => {
            if (filtroMes === "custom") setFiltroMesCustom(m);
            else setFiltroMes(m);
          }}
        />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Select
            value={filtroMes === "atual_proximo" ? currentMonthKey() : filtroMes}
            onValueChange={setFiltroMes}
          >
            <SelectTrigger className="h-11 text-xs">
              <SelectValue placeholder="Mês" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os meses</SelectItem>
              <SelectItem value="custom">Mês específico…</SelectItem>
              {meses.map((m) => (
                <SelectItem key={m} value={m}>
                  {rotuloDoCiclo(m)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {filtroMes === "custom" && (
            <MonthPicker
              value={filtroMesCustom}
              onChange={setFiltroMesCustom}
              ariaLabel="Selecionar mês"
              className="h-11"
            />
          )}
          <SelectBusca
            className="h-11 text-xs"
            ariaLabel="Filtrar por categoria"
            placeholder="Categoria"
            valor={filtroCat}
            opcoes={[
              { valor: "todas", rotulo: "Todas as categorias" },
              ...categorias.map((c: any) => ({ valor: c.nome as string, rotulo: c.nome as string })),
            ]}
            onEscolher={setFiltroCat}
          />
          <Select value={filtroResp} onValueChange={setFiltroResp}>
            <SelectTrigger className="h-11 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos responsáveis</SelectItem>
              {responsaveis.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-3">
          {chips.map((c) => (
            <button
              key={c.label}
              onClick={c.clear}
              className="inline-flex items-center gap-1.5 rounded-full border bg-muted/50 px-3 py-1.5 text-xs font-medium hover:bg-muted"
            >
              {c.label}
              <X className="size-3" />
            </button>
          ))}
          <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={limparFiltros}>
            Limpar filtros
          </Button>
        </div>
      )}

      {tab !== "pix" && pixComSugestao > 0 && (
        <button
          type="button"
          onClick={() => setTab("pix")}
          className="mb-6 flex w-full items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3 text-left text-sm"
        >
          <span className="font-medium text-primary">
            {pixComSugestao === 1
              ? "1 PIX recebido parece com uma receita prevista."
              : `${pixComSugestao} PIX recebidos parecem com receitas previstas.`}
          </span>
          <span className="ml-auto shrink-0 text-xs font-semibold text-primary">Revisar</span>
        </button>
      )}

      {tab === "pix" && <PixReceitas receitas={receitas as any[]} categorias={categorias as any[]} mes={mesPix} />}

      <BarraSoma qtd={soma.ids.size} total={totalSelecionadoReceitas} onLimpar={soma.limpar} />

      <div className={cn("space-y-4", tab === "pix" && "hidden")}>
        {!receitasProntas && <CartaoCarregando />}
        {receitasProntas && lista.length === 0 && (
          <Card>
            <CardContent className="flex flex-col items-center gap-4 py-14 text-center">
              <span className="grid size-14 place-items-center rounded-full bg-muted text-muted-foreground">
                <TrendingUp className="size-6" aria-hidden="true" />
              </span>
              <p className="text-sm text-muted-foreground">Nenhuma receita por aqui.</p>
              {chips.length > 0 ? (
                <Button variant="outline" onClick={limparFiltros}>
                  Limpar filtros
                </Button>
              ) : (
                can("receitas", "editar") && (
                  <Button onClick={abrirNova}>
                    <Plus className="size-4" /> Nova receita
                  </Button>
                )
              )}
            </CardContent>
          </Card>
        )}
        {grupos.map((g) => {
          const aberto = estaAberto(g.key);
          return (
            <div key={g.key} className="overflow-hidden rounded-2xl border bg-card">
              <div className="flex items-center bg-muted/40 pl-4 hover:bg-muted/60">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-primary"
                  checked={soma.todosMarcados(g.itens.map((r: any) => String(r.id)))}
                  onChange={() => soma.alternarVarios(g.itens.map((r: any) => String(r.id)))}
                  aria-label={`Selecionar todos de ${g.label}`}
                  title="Selecionar tudo deste grupo para somar"
                />
              <button
                type="button"
                onClick={() => setFechados((f) => ({ ...f, [g.key]: aberto }))}
                className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors"
              >
                <ChevronDown
                  className={`size-4 shrink-0 text-muted-foreground transition-transform ${aberto ? "" : "-rotate-90"}`}
                />
                <span className="flex-1 truncate text-sm font-semibold">
                  {g.label}
                </span>
                <Badge variant="secondary" className="shrink-0 text-xs">
                  {g.itens.length} lançamento{g.itens.length > 1 ? "s" : ""}
                </Badge>
                <span className="shrink-0 text-sm font-bold tabular-nums text-success">
                  {formatar(g.total)}
                </span>
              </button>
              </div>
              {aberto && (
                <div className="divide-y">
                  {g.itens.map((r: any) => (
                    <div
                      key={r.id}
                      onClick={() => can("receitas", "editar") && abrirEdicao(r.receitaOriginal ?? r)}
                      className={cn(
                        "flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/30 native:gap-2 native:px-3 native:active:bg-muted/50",
                        can("receitas", "editar") && "cursor-pointer",
                      )}
                    >
                      <input
                        type="checkbox"
                        className="size-4 shrink-0 accent-primary"
                        checked={soma.ids.has(String(r.id))}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => soma.alternar(String(r.id))}
                        aria-label={`Somar ${r.descricao}`}
                      />
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-success/10">
                        <TrendingUp className="size-4 text-success" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold leading-tight native:line-clamp-2 native:whitespace-normal">
                          <span className="text-primary">{r.responsavel} · </span>
                          {r.descricao}
                          {!!(r as any).possivel_duplicidade && (
                            <Badge variant="outline" className="ml-2 border-warning/40 align-middle text-xs text-warning-foreground dark:text-warning" title="Mesmo valor de um lançamento manual em outra data. Confira se não é duplicidade.">Possível duplicidade</Badge>
                          )}
                          {((r as any).origem ?? (r as any).receitaOriginal?.origem) === "pluggy" && (
                            <Badge variant="outline" className="ml-2 border-success/30 align-middle text-xs text-success">
                              Open Finance
                            </Badge>
                          )}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {r.categoria} · {formatDate(r.data_recebimento)}
                          {r.tipo === "fixa" && " · fixa"}
                          {r.recorrente && r.tipo !== "fixa" ? ` · ${r.frequencia}` : ""}
                          {(r.receitaOriginal?.recorrencia_sem_prazo || r.receitaOriginal?.recorrencia_inicio) ? " · sem prazo" : ""}
                          {r.receitaOriginal?.reajuste_periodicidade
                            ? ` · reajuste ${r.receitaOriginal.reajuste_modo === "fixo" ? "fixo" : "%"} ${r.receitaOriginal.reajuste_periodicidade}`
                            : ""}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-bold tabular-nums text-success">
                          {formatar(toBRL(Number(r.valor), r.moeda, cotacao))}
                        </p>
                        {r.moeda === "USD" && (
                          <p className="text-xs text-muted-foreground">
                            {formatMoeda(Number(r.valor), "USD")} na cotação
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center">
                        {can("receitas", "editar") && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 text-muted-foreground hover:text-primary native:hidden"
                            onClick={(e) => {
                              e.stopPropagation();
                              abrirEdicao(r.receitaOriginal ?? r);
                            }}
                            aria-label="Editar receita"
                          >
                            <Pencil className="size-4" />
                          </Button>
                        )}
                        {can("receitas", "excluir") && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 text-muted-foreground hover:text-destructive"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (r.recorrente) setReceitaFixaParaExcluir(r);
                              else excluir.mutate({ r });
                            }}
                            aria-label="Excluir receita"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ExcluirRecorrenteDialog
        aberto={!!receitaFixaParaExcluir}
        onFechar={() => setReceitaFixaParaExcluir(null)}
        descricao={receitaFixaParaExcluir?.descricao ?? ""}
        competencia={receitaFixaParaExcluir?.competencia ?? competenciasParaFiltro[0] ?? ""}
        onConfirmar={(modo) => {
          const alvo = receitaFixaParaExcluir;
          setReceitaFixaParaExcluir(null);
          if (alvo) excluir.mutate({ r: alvo, modo });
        }}
      />

      {lista.some((r: any) => r.tipo === "fixa") && (
        <p className="mt-6 text-xs text-muted-foreground">
          <Badge variant="secondary" className="mr-2">
            Receitas fixas
          </Badge>
          São projetadas para qualquer mês futuro. Itens <em>projetada</em> são calculados; para mudar
          valor ou reajuste, edite a receita original.
        </p>
      )}

      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) {
            setEditId(null);
            setForm(emptyForm);
            setDuplicata(null);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editId ? "Editar receita" : "Nova receita"}</DialogTitle>
          </DialogHeader>
          {!editId && <PrimeiraCategoriaGuia tipo="receita" />}

          {duplicata && (
            <Alert className="border-warning/40 bg-warning/10">
              <AlertTriangle className="size-4 text-warning" />
              <AlertTitle className="text-sm">Possível duplicidade</AlertTitle>
              <AlertDescription className="text-xs">
                Já existe “{duplicata.descricao}” de {formatBRL(Number(duplicata.valor))} em{" "}
                {formatDate(duplicata.data_recebimento)}. Clique em salvar novamente para confirmar
                mesmo assim.
              </AlertDescription>
            </Alert>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Descrição" className="sm:col-span-2">
              <Input
                value={form.descricao}
                onChange={(e) => setForm({ ...form, descricao: e.target.value })}
                placeholder="Salário de agosto"
              />
            </Field>
            <Field label="Valor">
              <Input
                inputMode="decimal"
                value={form.valor}
                onChange={(e) => setForm({ ...form, valor: e.target.value })}
                placeholder="0,00"
              />
            </Field>
            <Field label="Moeda">
              <Select value={form.moeda} onValueChange={(v) => setForm({ ...form, moeda: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BRL">R$ Real</SelectItem>
                  <SelectItem value="USD">US$ Dólar</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Categoria">
              <CampoCategoria
                tipo="receita"
                ariaLabel="Categoria da receita"
                valor={form.categoria ?? ""}
                categorias={categorias.map((c: any) => ({ nome: String(c.nome), cor: c.cor ?? null }))}
                onChange={(v) => setForm({ ...form, categoria: v })}
              />
            </Field>
            <Field label="Data de recebimento">
              <Input
                type="date"
                value={form.data_recebimento}
                onChange={(e) => setForm({ ...form, data_recebimento: e.target.value })}
              />
            </Field>
            <Field label="Responsável">
              <Select
                value={form.responsavel}
                onValueChange={(v) => setForm({ ...form, responsavel: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {responsaveis.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Cartão de recebimento">
              <Select
                value={form.cartao_id || "sem"}
                onValueChange={(v) => setForm({ ...form, cartao_id: v === "sem" ? "" : v })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="sem">Sem atribuição</SelectItem>
                  {cartoes.map((c: any) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.apelido ?? c.bandeira} •{c.final} · {primeiroNome(c.titular)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {contasDisponiveis.length > 0 && (
              <Field label="Conta de destino (opcional)">
                <Select
                  value={form.conta_id || "sem"}
                  onValueChange={(v) => setForm({ ...form, conta_id: v === "sem" ? "" : v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sem">Não informar</SelectItem>
                    {contasDisponiveis.map(({ conta }) => (
                      <SelectItem key={conta.id} value={conta.id}>
                        {conta.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
            <Field label="Frequência">
              <div className="flex items-center gap-3">
                <Switch
                  checked={form.recorrente}
                  onCheckedChange={(v) => setForm({ ...form, recorrente: v })}
                />
                {form.recorrente ? (
                  <Select
                    value={form.frequencia}
                    onValueChange={(v) => setForm({ ...form, frequencia: v })}
                  >
                    <SelectTrigger className="flex-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mensal">Mensal</SelectItem>
                      <SelectItem value="semanal">Semanal</SelectItem>
                      <SelectItem value="bimestral">Bimestral</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="text-sm text-muted-foreground">Lançamento único</span>
                )}
              </div>
              {ehMensalRecorrente && !recorrenciaComPrazo && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Sem data fim: lançamentos gerados por {HORIZONTE_SEM_PRAZO} meses à frente.
                </p>
              )}
            </Field>
            {ehMensalRecorrente && (
              <Field label="Duração">
                <div className="flex items-center gap-2">
                  <Select
                    value={form.recorrencia_duracao}
                    onValueChange={(v) => setForm({ ...form, recorrencia_duracao: v })}
                  >
                    <SelectTrigger className="flex-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sem_prazo">Sem prazo</SelectItem>
                      <SelectItem value="prazo">Repetir por N meses</SelectItem>
                    </SelectContent>
                  </Select>
                  {recorrenciaComPrazo && (
                    <Input
                      type="number"
                      min={1}
                      max={600}
                      className="w-20"
                      aria-label="Repetir por quantos meses"
                      value={form.recorrencia_meses}
                      onChange={(e) => setForm({ ...form, recorrencia_meses: e.target.value })}
                    />
                  )}
                </div>
                {recorrenciaComPrazo && (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {mesesRecorrencia} {mesesRecorrencia === 1 ? "mês" : "meses"} a partir de{" "}
                    {monthLabelLong(competenciaDe(form.data_recebimento))}.
                  </p>
                )}
              </Field>
            )}

            {ehMensalRecorrente && (
              <div className="space-y-3 rounded-lg border p-3 sm:col-span-2">
                <p className="text-xs font-medium">Reajuste periódico (opcional)</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Tipo de reajuste">
                    <Select
                      value={form.reajuste_tipo}
                      onValueChange={(v) => setForm({ ...form, reajuste_tipo: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="nenhum">Sem reajuste</SelectItem>
                        <SelectItem value="percentual">Percentual (%)</SelectItem>
                        <SelectItem value="fixo">Valor fixo (R$)</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                  {form.reajuste_tipo === "percentual" && (
                    <Field label="Índice" className="sm:col-span-2">
                      <IndiceReajusteField
                        indice={form.reajuste_indice}
                        onIndiceChange={(v) => setForm((f: any) => ({ ...f, reajuste_indice: v }))}
                        periodicidade={form.reajuste_periodicidade}
                        onValorBuscado={(percentual) =>
                          setForm((f: any) => ({
                            ...f,
                            reajuste_percentual: String(percentual).replace(".", ","),
                          }))
                        }
                        onMediaMensalBuscada={(percentual) =>
                          setForm((f: any) => ({
                            ...f,
                            reajuste_periodicidade: "mensal",
                            reajuste_percentual: String(percentual).replace(".", ","),
                          }))
                        }
                      />
                    </Field>
                  )}
                  {form.reajuste_tipo !== "nenhum" && (
                    <Field label="Periodicidade">
                      <Select
                        value={form.reajuste_periodicidade}
                        onValueChange={(v) => setForm((f: any) => ({ ...f, reajuste_periodicidade: v }))}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PERIODICIDADES.map((p) => (
                            <SelectItem key={p.value} value={p.value}>
                              {p.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  )}
                  {form.reajuste_tipo === "percentual" && (
                    <Field label="Percentual de reajuste (%)">
                      <Input
                        inputMode="decimal"
                        value={form.reajuste_percentual}
                        onChange={(e) => setForm({ ...form, reajuste_percentual: e.target.value })}
                        placeholder="Ex.: 4"
                      />
                    </Field>
                  )}
                  {form.reajuste_tipo === "fixo" && (
                    <Field label="Aumento fixo por reajuste (R$)">
                      <Input
                        inputMode="decimal"
                        value={form.reajuste_valor_fixo}
                        onChange={(e) => setForm({ ...form, reajuste_valor_fixo: e.target.value })}
                        placeholder="Ex.: 400,00"
                      />
                    </Field>
                  )}
                  {form.reajuste_tipo !== "nenhum" && (
                    <Field label="Mês do 1º reajuste (opcional)">
                      <Input
                        type="month"
                        value={form.reajuste_inicio}
                        onChange={(e) => setForm({ ...form, reajuste_inicio: e.target.value })}
                      />
                    </Field>
                  )}
                </div>
                {proximoReajuste && (
                  <p className="text-xs text-muted-foreground">
                    Ex.: em {monthLabelLong(proximoReajuste.competencia)} o valor passa a{" "}
                    <strong>{formatBRL(proximoReajuste.valor)}</strong>.
                  </p>
                )}
              </div>
            )}

            {!tagsPendentes && (
              <Field label="Tags" className="sm:col-span-2">
                <SeletorTags valor={tagsForm} onChange={setTagsForm} />
              </Field>
            )}
            <Field label="Observações" className="sm:col-span-2">
              <Textarea
                value={form.observacoes}
                onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
                rows={2}
              />
            </Field>
          </div>
          <DialogFooter className="gap-2">
            {!editId && (
              <Button variant="outline" onClick={() => tentarSalvar(true)} disabled={salvar.isPending}>
                Salvar e adicionar outro
              </Button>
            )}
            <Button onClick={() => tentarSalvar()} disabled={salvar.isPending}>
              {duplicata ? "Salvar mesmo assim" : editId ? "Salvar alterações" : "Salvar receita"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}

export function Field({
  label,
  children,
  className,
  erro,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
  /** Mensagem de campo obrigatório: deixa rótulo e borda em vermelho. */
  erro?: string | undefined;
}) {
  return (
    <div
      data-erro={erro ? "true" : undefined}
      className={`space-y-1.5 ${erro ? "[&_input]:border-destructive [&_button[role=combobox]]:border-destructive [&_.campo-categoria]:border-destructive" : ""} ${className ?? ""}`}
    >
      <Label className={`text-xs ${erro ? "text-destructive" : ""}`}>{label}</Label>
      {children}
      {erro && <p className="text-xs font-medium text-destructive">{erro}</p>}
    </div>
  );
}
