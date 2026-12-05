// Regras de cálculo do módulo Pet (05/12/2026). Funções puras, sem acesso a banco nem a tela.
// Cópia idêntica no site (gm-financas/src/lib/pet-regras.ts) e no app (controlall/src/lib/pet-regras.ts).
// Datas sempre em texto AAAA-MM-DD.

export type UnidadeRepeticao = "dias" | "semanas" | "meses";
export type TipoCuidado = "antipulgas" | "vermifugo" | "banho_tosa" | "outro";
export type TipoConsulta = "consulta" | "procedimento" | "exame" | "cirurgia" | "outro";
export type TipoCusto = "racao" | "veterinario" | "banho" | "outros";
export type Urgencia = "critica" | "atencao";

export const TIPOS_CUIDADO: { value: TipoCuidado; label: string }[] = [
  { value: "antipulgas", label: "Antipulgas e carrapatos" },
  { value: "vermifugo", label: "Vermífugo" },
  { value: "banho_tosa", label: "Banho e tosa" },
  { value: "outro", label: "Outro cuidado" },
];
export const UNIDADES_REPETICAO: { value: UnidadeRepeticao; label: string }[] = [
  { value: "dias", label: "dias" },
  { value: "semanas", label: "semanas" },
  { value: "meses", label: "meses" },
];
export const TIPOS_CONSULTA: { value: TipoConsulta; label: string }[] = [
  { value: "consulta", label: "Consulta" },
  { value: "procedimento", label: "Procedimento" },
  { value: "exame", label: "Exame" },
  { value: "cirurgia", label: "Cirurgia" },
  { value: "outro", label: "Outro" },
];
export const TIPOS_CUSTO: { value: TipoCusto; label: string }[] = [
  { value: "racao", label: "Ração" },
  { value: "veterinario", label: "Veterinário" },
  { value: "banho", label: "Banho e tosa" },
  { value: "outros", label: "Outros" },
];
/** Repetição sugerida ao escolher o tipo de cuidado. O tutor pode trocar. */
export const REPETICAO_SUGERIDA: Record<TipoCuidado, { cada: number; unidade: UnidadeRepeticao }> =
  {
    antipulgas: { cada: 1, unidade: "meses" },
    vermifugo: { cada: 3, unidade: "meses" },
    banho_tosa: { cada: 2, unidade: "semanas" },
    outro: { cada: 1, unidade: "meses" },
  };

export const AVISO_RACAO_PADRAO_DIAS = 7;
export const RACAO_ACABANDO_DIAS = 3;
export const VACINA_BREVE_DIAS = 30;
export const CUIDADO_BREVE_DIAS = 7;

export function labelCuidado(tipo: string): string {
  return TIPOS_CUIDADO.find((t) => t.value === tipo)?.label ?? tipo;
}
export function labelConsulta(tipo: string): string {
  return TIPOS_CONSULTA.find((t) => t.value === tipo)?.label ?? tipo;
}
export function labelCusto(tipo: string): string {
  return TIPOS_CUSTO.find((t) => t.value === tipo)?.label ?? tipo;
}

// ---------- Datas ----------

function p2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}
function partes(iso: string | null | undefined): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}
function montar(ano: number, mes: number, dia: number): string {
  return `${ano}-${p2(mes)}-${p2(dia)}`;
}
function ultimoDia(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

/** Data de hoje no fuso do aparelho, AAAA-MM-DD. */
export function hojeISO(agora: Date = new Date()): string {
  return montar(agora.getFullYear(), agora.getMonth() + 1, agora.getDate());
}

/** Dias corridos de `de` até `ate` (negativo se `ate` já passou). */
export function diasEntre(de: string, ate: string): number | null {
  const a = partes(de);
  const b = partes(ate);
  if (!a || !b) return null;
  return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
}

export function somarDias(iso: string, dias: number): string | null {
  const a = partes(iso);
  if (!a || !Number.isFinite(dias)) return null;
  const d = new Date(Date.UTC(a[0], a[1] - 1, a[2] + Math.round(dias)));
  return montar(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Soma meses mantendo o dia; se o mês de destino for mais curto, usa o último dia dele. */
export function somarMeses(iso: string, meses: number): string | null {
  const a = partes(iso);
  if (!a || !Number.isFinite(meses)) return null;
  const total = a[0] * 12 + (a[1] - 1) + Math.round(meses);
  const ano = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  return montar(ano, mes, Math.min(a[2], ultimoDia(ano, mes)));
}

export function dataBR(iso: string | null | undefined): string {
  const a = partes(iso);
  return a ? `${p2(a[2])}/${p2(a[1])}/${a[0]}` : "";
}

/** Lê número digitado no padrão brasileiro ("1.234,5") ou com ponto decimal ("12.5"). */
export function numeroDigitado(texto: string | number | null | undefined): number | null {
  if (texto == null) return null;
  if (typeof texto === "number") return Number.isFinite(texto) ? texto : null;
  const t = texto.trim();
  if (!t) return null;
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  return Number.isFinite(n) ? n : null;
}

function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

// ---------- Perfil ----------

export type IdadePet = { anos: number; meses: number; texto: string };

/** Idade pela data de nascimento. Nulo se a data for inválida ou futura. */
export function idadePet(
  nascimento: string | null | undefined,
  hoje: string = hojeISO(),
): IdadePet | null {
  const n = partes(nascimento);
  const h = partes(hoje);
  if (!n || !h) return null;
  let meses = (h[0] - n[0]) * 12 + (h[1] - n[1]);
  if (h[2] < n[2]) meses -= 1;
  if (meses < 0) return null;
  const anos = Math.floor(meses / 12);
  const resto = meses % 12;
  let texto: string;
  if (anos === 0 && resto === 0) {
    const dias = diasEntre(nascimento as string, hoje) ?? 0;
    texto = plural(dias, "dia", "dias");
  } else if (anos === 0) texto = plural(resto, "mês", "meses");
  else if (resto === 0) texto = plural(anos, "ano", "anos");
  else texto = `${plural(anos, "ano", "anos")} e ${plural(resto, "mês", "meses")}`;
  return { anos, meses: resto, texto };
}

// ---------- Vacinas ----------

export type SituacaoVacina = "em_dia" | "vence_em_breve" | "atrasada" | "sem_data";
export type ResultadoVacina = { situacao: SituacaoVacina; dias: number | null; texto: string };

export function situacaoVacina(
  proximaDose: string | null | undefined,
  hoje: string = hojeISO(),
  limiteBreve: number = VACINA_BREVE_DIAS,
): ResultadoVacina {
  const dias = proximaDose ? diasEntre(hoje, proximaDose) : null;
  if (dias === null) return { situacao: "sem_data", dias: null, texto: "Próxima dose a definir" };
  if (dias < 0)
    return { situacao: "atrasada", dias, texto: `Atrasada há ${plural(-dias, "dia", "dias")}` };
  if (dias === 0) return { situacao: "vence_em_breve", dias, texto: "Próxima dose é hoje" };
  if (dias <= limiteBreve)
    return { situacao: "vence_em_breve", dias, texto: `Vence em ${plural(dias, "dia", "dias")}` };
  return { situacao: "em_dia", dias, texto: `Em dia, próxima em ${plural(dias, "dia", "dias")}` };
}

function chaveTexto(t: string | null | undefined): string {
  return (t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** Mantém só o registro mais recente de cada vacina por pet (o reforço aplicado substitui o aviso antigo). */
export function vacinasVigentes<
  V extends {
    pet_id: string;
    nome: string;
    aplicada_em: string | null;
    proxima_dose_em: string | null;
  },
>(vacinas: V[]): V[] {
  const porChave = new Map<string, V>();
  for (const v of vacinas) {
    const chave = `${v.pet_id}|${chaveTexto(v.nome)}`;
    const atual = porChave.get(chave);
    const dataV = v.aplicada_em ?? v.proxima_dose_em ?? "";
    const dataA = atual ? (atual.aplicada_em ?? atual.proxima_dose_em ?? "") : "";
    if (!atual || dataV > dataA) porChave.set(chave, v);
  }
  return Array.from(porChave.values());
}

// ---------- Cuidados recorrentes ----------

/** Próxima data de um cuidado: data em que foi feito mais N dias, semanas ou meses. */
export function proximaData(
  feitoEm: string | null | undefined,
  cada: number | null | undefined,
  unidade: UnidadeRepeticao | string | null | undefined,
): string | null {
  if (!feitoEm || !cada || !(cada > 0)) return null;
  const n = Math.round(cada);
  if (unidade === "dias") return somarDias(feitoEm, n);
  if (unidade === "semanas") return somarDias(feitoEm, n * 7);
  if (unidade === "meses") return somarMeses(feitoEm, n);
  return null;
}

export function textoRepeticao(
  cada: number | null | undefined,
  unidade: string | null | undefined,
): string {
  if (!cada || !(cada > 0) || !unidade) return "Sem repetição";
  const n = Math.round(cada);
  if (unidade === "dias") return n === 1 ? "Todo dia" : `A cada ${n} dias`;
  if (unidade === "semanas") return n === 1 ? "Toda semana" : `A cada ${n} semanas`;
  return n === 1 ? "Todo mês" : `A cada ${n} meses`;
}

export type SituacaoCuidado = "em_dia" | "vence_em_breve" | "atrasado" | "sem_data";
export type ResultadoCuidado = { situacao: SituacaoCuidado; dias: number | null; texto: string };

export function situacaoCuidado(
  proxima: string | null | undefined,
  hoje: string = hojeISO(),
  limiteBreve: number = CUIDADO_BREVE_DIAS,
): ResultadoCuidado {
  const dias = proxima ? diasEntre(hoje, proxima) : null;
  if (dias === null) return { situacao: "sem_data", dias: null, texto: "Sem próxima data" };
  if (dias < 0)
    return { situacao: "atrasado", dias, texto: `Atrasado há ${plural(-dias, "dia", "dias")}` };
  if (dias === 0) return { situacao: "vence_em_breve", dias, texto: "É hoje" };
  if (dias <= limiteBreve)
    return { situacao: "vence_em_breve", dias, texto: `Em ${plural(dias, "dia", "dias")}` };
  return { situacao: "em_dia", dias, texto: `Em dia, próximo em ${plural(dias, "dia", "dias")}` };
}

/** Último registro de cada cuidado por pet (por tipo; em "outro", por produto). */
export function cuidadosVigentes<
  C extends { pet_id: string; tipo: string; produto: string | null; feito_em: string },
>(cuidados: C[]): C[] {
  const porChave = new Map<string, C>();
  for (const c of cuidados) {
    const chave = `${c.pet_id}|${c.tipo}|${c.tipo === "outro" ? chaveTexto(c.produto) : ""}`;
    const atual = porChave.get(chave);
    if (!atual || c.feito_em > atual.feito_em) porChave.set(chave, c);
  }
  return Array.from(porChave.values());
}

// ---------- Ração ----------

export type SituacaoRacao = "tranquilo" | "comprar_em_breve" | "acabando" | "acabou" | "sem_dados";
export type EntradaRacao = {
  peso_pacote_kg: number | null;
  consumo_dia_g: number | null;
  aberta_em: string | null;
  aviso_dias?: number | null;
};
export type ResultadoRacao = {
  situacao: SituacaoRacao;
  /** Quantos dias o pacote dura do começo ao fim. */
  duracaoDias: number | null;
  terminoPrevisto: string | null;
  diasRestantes: number | null;
  /** Dia a partir do qual o aviso de compra aparece (término menos a antecedência). */
  comprarAPartirDe: string | null;
  /** Quanto ainda deve ter no pacote, de 0 a 100. */
  percentualRestante: number | null;
  gramasRestantes: number | null;
  texto: string;
};

/**
 * Pacote em gramas dividido pelo consumo diário dá a duração em dias (arredondada para baixo,
 * para o aviso nunca chegar tarde). O dia em que abriu conta como primeiro dia de consumo.
 */
export function calcularRacao(r: EntradaRacao, hoje: string = hojeISO()): ResultadoRacao {
  const vazio: ResultadoRacao = {
    situacao: "sem_dados",
    duracaoDias: null,
    terminoPrevisto: null,
    diasRestantes: null,
    comprarAPartirDe: null,
    percentualRestante: null,
    gramasRestantes: null,
    texto: "Informe o peso do pacote, o consumo por dia e a data em que abriu.",
  };
  const peso = r.peso_pacote_kg ?? 0;
  const consumo = r.consumo_dia_g ?? 0;
  if (!(peso > 0) || !(consumo > 0) || !r.aberta_em) return vazio;
  const total = peso * 1000;
  const duracaoDias = Math.max(1, Math.floor(total / consumo));
  const terminoPrevisto = somarDias(r.aberta_em, duracaoDias);
  const passados = diasEntre(r.aberta_em, hoje);
  if (!terminoPrevisto || passados === null) return vazio;
  const diasRestantes = duracaoDias - passados;
  const aviso =
    r.aviso_dias != null && r.aviso_dias >= 0 ? Math.round(r.aviso_dias) : AVISO_RACAO_PADRAO_DIAS;
  const gramasRestantes = Math.max(0, Math.min(total, total - Math.max(0, passados) * consumo));
  const percentualRestante = Math.round((gramasRestantes / total) * 100);
  let situacao: SituacaoRacao;
  let texto: string;
  if (diasRestantes <= 0) {
    situacao = "acabou";
    texto =
      diasRestantes === 0
        ? "Pela conta, acaba hoje"
        : `Pela conta, acabou há ${plural(-diasRestantes, "dia", "dias")}`;
  } else if (diasRestantes <= Math.min(RACAO_ACABANDO_DIAS, Math.max(aviso, 1))) {
    situacao = "acabando";
    texto = `Acabando: dura mais ${plural(diasRestantes, "dia", "dias")}`;
  } else if (diasRestantes <= aviso) {
    situacao = "comprar_em_breve";
    texto = `Comprar em breve: dura mais ${plural(diasRestantes, "dia", "dias")}`;
  } else {
    situacao = "tranquilo";
    texto = `Tranquilo: dura mais ${plural(diasRestantes, "dia", "dias")}`;
  }
  return {
    situacao,
    duracaoDias,
    terminoPrevisto,
    diasRestantes,
    comprarAPartirDe: somarDias(terminoPrevisto, -aviso),
    percentualRestante,
    gramasRestantes: Math.round(gramasRestantes),
    texto,
  };
}

export function labelSituacaoRacao(s: SituacaoRacao): string {
  if (s === "tranquilo") return "Tranquilo";
  if (s === "comprar_em_breve") return "Comprar em breve";
  if (s === "acabando") return "Acabando";
  if (s === "acabou") return "Acabou";
  return "Faltam dados";
}

export type ConsumoReal = { gramasDia: number; pacotes: number; dias: number };

/**
 * Consumo real medido pelos pacotes já encerrados: gramas dos pacotes dividido pelos dias entre
 * abrir um e abrir o seguinte. Usa os últimos `ultimos` pacotes. Nulo se não houver histórico útil.
 */
export function consumoRealRacao(
  historico: {
    peso_pacote_kg: number | null;
    aberta_em: string | null;
    encerrada_em: string | null;
  }[],
  ultimos: number = 3,
): ConsumoReal | null {
  const fechados = historico
    .filter((h) => (h.peso_pacote_kg ?? 0) > 0 && h.aberta_em && h.encerrada_em)
    .sort((a, b) => ((a.encerrada_em as string) < (b.encerrada_em as string) ? 1 : -1))
    .slice(0, ultimos);
  let gramas = 0;
  let dias = 0;
  let pacotes = 0;
  for (const h of fechados) {
    const d = diasEntre(h.aberta_em as string, h.encerrada_em as string);
    if (d === null || d < 1) continue;
    gramas += (h.peso_pacote_kg as number) * 1000;
    dias += d;
    pacotes += 1;
  }
  if (!pacotes || !dias) return null;
  return { gramasDia: Math.round(gramas / dias), pacotes, dias };
}

/** Diferença relevante (10% ou mais) entre o consumo informado e o medido. */
export function consumoDivergente(
  informado: number | null | undefined,
  real: ConsumoReal | null,
): boolean {
  if (!real || !informado || !(informado > 0)) return false;
  return Math.abs(real.gramasDia - informado) / informado >= 0.1;
}

// ---------- Peso ----------

export type PontoPeso = { data: string; peso_kg: number };
export type PontoGrafico = { x: number; y: number; data: string; peso_kg: number };
export type GraficoPeso = { pontos: PontoGrafico[]; caminho: string; min: number; max: number };

/** Coordenadas prontas para desenhar o gráfico de peso em uma área de `largura` por `altura`. */
export function graficoPeso(
  pesos: PontoPeso[],
  largura: number,
  altura: number,
  margem: number = 12,
): GraficoPeso {
  const lista = pesos
    .filter((p) => partes(p.data) && Number.isFinite(p.peso_kg))
    .sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
  const inicio = lista[0];
  const fim = lista[lista.length - 1];
  if (!inicio || !fim) return { pontos: [], caminho: "", min: 0, max: 0 };
  const valores = lista.map((p) => p.peso_kg);
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const primeiro = inicio.data;
  const totalDias = diasEntre(primeiro, fim.data) ?? 0;
  const faixa = max - min;
  const w = Math.max(1, largura - margem * 2);
  const h = Math.max(1, altura - margem * 2);
  const pontos = lista.map((p) => {
    const dx = totalDias > 0 ? (diasEntre(primeiro, p.data) ?? 0) / totalDias : 0.5;
    const dy = faixa > 0 ? (p.peso_kg - min) / faixa : 0.5;
    return {
      x: Math.round((margem + dx * w) * 10) / 10,
      y: Math.round((margem + (1 - dy) * h) * 10) / 10,
      data: p.data,
      peso_kg: p.peso_kg,
    };
  });
  const caminho = pontos.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ");
  return { pontos, caminho, min, max };
}

export function formatarKg(kg: number | null | undefined): string {
  if (kg == null || !Number.isFinite(kg)) return "";
  return `${kg.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} kg`;
}

/** Diferença entre o último peso e o anterior. */
export function variacaoPeso(pesos: PontoPeso[]): { diferencaKg: number; texto: string } | null {
  const lista = [...pesos].sort((a, b) => (a.data < b.data ? -1 : 1));
  const ultimo = lista[lista.length - 1];
  const anterior = lista[lista.length - 2];
  if (!ultimo || !anterior) return null;
  const d = Math.round((ultimo.peso_kg - anterior.peso_kg) * 100) / 100;
  if (d === 0) return { diferencaKg: 0, texto: "Mesmo peso da última pesagem" };
  return {
    diferencaKg: d,
    texto: `${d > 0 ? "Ganhou" : "Perdeu"} ${formatarKg(Math.abs(d))} desde a última pesagem`,
  };
}

// ---------- Linha do tempo, custos e avisos ----------

export type RegVacina = {
  id: string;
  pet_id: string;
  nome: string;
  aplicada_em: string | null;
  proxima_dose_em: string | null;
  valor?: number | null;
};
export type RegCuidado = {
  id: string;
  pet_id: string;
  tipo: string;
  produto: string | null;
  feito_em: string;
  repete_cada: number | null;
  repete_unidade: string | null;
  proxima_em?: string | null;
  valor?: number | null;
};
export type RegConsulta = {
  id: string;
  pet_id: string;
  tipo: string;
  data: string;
  veterinario: string | null;
  motivo: string | null;
  valor?: number | null;
};
export type RegRacao = {
  id: string;
  pet_id: string;
  marca: string;
  peso_pacote_kg: number | null;
  consumo_dia_g: number | null;
  aberta_em: string;
  encerrada_em: string | null;
  aviso_dias?: number | null;
  valor?: number | null;
};
export type RegistrosPet = {
  vacinas: RegVacina[];
  cuidados: RegCuidado[];
  consultas: RegConsulta[];
  racoes: RegRacao[];
};

export type TipoEventoPet = "vacina" | "cuidado" | "consulta" | "racao";
export type EventoPet = {
  id: string;
  pet_id: string;
  data: string;
  tipo: TipoEventoPet;
  titulo: string;
  detalhe: string;
  valor: number | null;
};

/** Junta vacinas, cuidados, consultas e trocas de ração de um pet (ou de todos), do mais recente ao mais antigo. */
export function linhaDoTempo(reg: RegistrosPet, petId?: string | null): EventoPet[] {
  const doPet = <T extends { pet_id: string }>(l: T[]) =>
    petId ? l.filter((x) => x.pet_id === petId) : l;
  const eventos: EventoPet[] = [];
  for (const v of doPet(reg.vacinas)) {
    if (!v.aplicada_em) continue;
    eventos.push({
      id: `vacina-${v.id}`,
      pet_id: v.pet_id,
      data: v.aplicada_em,
      tipo: "vacina",
      titulo: `Vacina: ${v.nome}`,
      detalhe: v.proxima_dose_em ? `Próxima dose em ${dataBR(v.proxima_dose_em)}` : "",
      valor: v.valor ?? null,
    });
  }
  for (const c of doPet(reg.cuidados)) {
    eventos.push({
      id: `cuidado-${c.id}`,
      pet_id: c.pet_id,
      data: c.feito_em,
      tipo: "cuidado",
      titulo: labelCuidado(c.tipo),
      detalhe: c.produto ?? "",
      valor: c.valor ?? null,
    });
  }
  for (const c of doPet(reg.consultas)) {
    eventos.push({
      id: `consulta-${c.id}`,
      pet_id: c.pet_id,
      data: c.data,
      tipo: "consulta",
      titulo: `${labelConsulta(c.tipo)}${c.motivo ? `: ${c.motivo}` : ""}`,
      detalhe: c.veterinario ?? "",
      valor: c.valor ?? null,
    });
  }
  for (const r of doPet(reg.racoes)) {
    eventos.push({
      id: `racao-${r.id}`,
      pet_id: r.pet_id,
      data: r.aberta_em,
      tipo: "racao",
      titulo: `Pacote de ração aberto: ${r.marca}`,
      detalhe: r.peso_pacote_kg ? formatarKg(r.peso_pacote_kg) : "",
      valor: r.valor ?? null,
    });
  }
  return eventos.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
}

export type CustoMes = {
  mes: string;
  racao: number;
  veterinario: number;
  banho: number;
  outros: number;
  total: number;
};

/** Tipo de custo de cada registro: ração, veterinário (consultas e vacinas), banho e outros cuidados. */
export function lancamentosDeCusto(
  reg: RegistrosPet,
): { pet_id: string; data: string; tipo: TipoCusto; valor: number }[] {
  const itens: { pet_id: string; data: string; tipo: TipoCusto; valor: number }[] = [];
  const por = (
    pet_id: string,
    data: string | null,
    tipo: TipoCusto,
    valor: number | null | undefined,
  ) => {
    const v = Number(valor ?? 0);
    if (data && Number.isFinite(v) && v > 0) itens.push({ pet_id, data, tipo, valor: v });
  };
  for (const r of reg.racoes) por(r.pet_id, r.aberta_em, "racao", r.valor);
  for (const c of reg.consultas) por(c.pet_id, c.data, "veterinario", c.valor);
  for (const v of reg.vacinas) por(v.pet_id, v.aplicada_em, "veterinario", v.valor);
  for (const c of reg.cuidados)
    por(c.pet_id, c.feito_em, c.tipo === "banho_tosa" ? "banho" : "outros", c.valor);
  return itens;
}

/** Custo por mês (AAAA-MM) e por tipo, de um pet ou de todos. Mês mais recente primeiro. */
export function custosPorMes(reg: RegistrosPet, petId?: string | null): CustoMes[] {
  const mapa = new Map<string, CustoMes>();
  for (const i of lancamentosDeCusto(reg)) {
    if (petId && i.pet_id !== petId) continue;
    const mes = i.data.slice(0, 7);
    const linha = mapa.get(mes) ?? { mes, racao: 0, veterinario: 0, banho: 0, outros: 0, total: 0 };
    linha[i.tipo] += i.valor;
    linha.total += i.valor;
    mapa.set(mes, linha);
  }
  const arred = (n: number) => Math.round(n * 100) / 100;
  return Array.from(mapa.values())
    .map((l) => ({
      mes: l.mes,
      racao: arred(l.racao),
      veterinario: arred(l.veterinario),
      banho: arred(l.banho),
      outros: arred(l.outros),
      total: arred(l.total),
    }))
    .sort((a, b) => (a.mes < b.mes ? 1 : -1));
}

/** Total de um mês por pet, para comparar os pets entre si. */
export function custoDoMesPorPet(reg: RegistrosPet, mes: string): Record<string, number> {
  const r: Record<string, number> = {};
  for (const i of lancamentosDeCusto(reg)) {
    if (i.data.slice(0, 7) !== mes) continue;
    r[i.pet_id] = Math.round(((r[i.pet_id] ?? 0) + i.valor) * 100) / 100;
  }
  return r;
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export function labelMes(mes: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(mes);
  return m ? `${MESES[Number(m[2]) - 1] ?? m[2]}/${m[1]}` : mes;
}

export type TipoAvisoPet = "pet_vacina" | "pet_cuidado" | "pet_racao";
export type AvisoPet = {
  chave: string;
  pet_id: string;
  tipo: TipoAvisoPet;
  urgencia: Urgencia;
  data: string | null;
  mensagem: string;
};

/**
 * O que vence e quando: vacinas atrasadas ou perto de vencer, cuidados recorrentes e ração no fim.
 * A tela mostra esta lista; a rotina de avisos pode usar a mesma função.
 */
export function avisosPet(
  reg: RegistrosPet,
  nomes: Record<string, string>,
  hoje: string = hojeISO(),
): AvisoPet[] {
  const avisos: AvisoPet[] = [];
  const nome = (id: string) => nomes[id] ?? "Pet";
  for (const v of vacinasVigentes(reg.vacinas)) {
    const s = situacaoVacina(v.proxima_dose_em, hoje);
    if (s.situacao !== "atrasada" && s.situacao !== "vence_em_breve") continue;
    avisos.push({
      chave: `vacina-${v.id}`,
      pet_id: v.pet_id,
      tipo: "pet_vacina",
      urgencia: s.situacao === "atrasada" ? "critica" : "atencao",
      data: v.proxima_dose_em,
      mensagem: `${nome(v.pet_id)}: vacina ${v.nome}. ${s.texto}`,
    });
  }
  for (const c of cuidadosVigentes(reg.cuidados)) {
    const proxima = c.proxima_em ?? proximaData(c.feito_em, c.repete_cada, c.repete_unidade);
    const s = situacaoCuidado(proxima, hoje);
    if (s.situacao !== "atrasado" && s.situacao !== "vence_em_breve") continue;
    const rotulo = c.tipo === "outro" && c.produto ? c.produto : labelCuidado(c.tipo);
    avisos.push({
      chave: `cuidado-${c.id}`,
      pet_id: c.pet_id,
      tipo: "pet_cuidado",
      urgencia: s.situacao === "atrasado" ? "critica" : "atencao",
      data: proxima,
      mensagem: `${nome(c.pet_id)}: ${rotulo}. ${s.texto}`,
    });
  }
  for (const r of reg.racoes) {
    if (r.encerrada_em) continue;
    const c = calcularRacao(r, hoje);
    if (c.situacao === "tranquilo" || c.situacao === "sem_dados") continue;
    avisos.push({
      chave: `racao-${r.id}`,
      pet_id: r.pet_id,
      tipo: "pet_racao",
      urgencia: c.situacao === "comprar_em_breve" ? "atencao" : "critica",
      data: c.terminoPrevisto,
      mensagem: `${nome(r.pet_id)}: ração ${r.marca}. ${c.texto}`,
    });
  }
  const peso = (a: AvisoPet) => (a.urgencia === "critica" ? 0 : 1);
  return avisos.sort((a, b) => peso(a) - peso(b) || ((a.data ?? "") < (b.data ?? "") ? -1 : 1));
}
