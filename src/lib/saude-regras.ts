// 05/12/2026 (Control Tudo): regras puras do módulo Saúde. Sem banco, sem tela, sem data do sistema escondida.
// CÓPIA IDÊNTICA no site (gm-financas/src/lib/saude-regras.ts) e no app (controlall/src/lib/saude-regras.ts).
// Mudou aqui, copie para o outro. O módulo só organiza registros: nada aqui interpreta resultado.

export const AVISO_SAUDE =
  "O Control ALL só organiza os seus registros de saúde. Ele não interpreta resultados e não substitui a orientação de um médico.";
export const AVISO_PRIVACIDADE_SAUDE =
  "Dados de saúde são sensíveis (LGPD). Tudo fica privado: você escolhe, item por item, o que compartilhar com a família. Cadastre só dados seus ou de quem você é responsável.";

export const TIPOS_SANGUINEOS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export const PARENTESCOS = [
  "Cônjuge",
  "Filho(a)",
  "Pai",
  "Mãe",
  "Irmão(ã)",
  "Avô(ó)",
  "Outro",
] as const;

export type TipoEventoSaude = "cirurgia" | "internacao" | "vacina" | "outro";
export const TIPOS_EVENTO_SAUDE: { value: TipoEventoSaude; label: string }[] = [
  { value: "vacina", label: "Vacina" },
  { value: "cirurgia", label: "Cirurgia" },
  { value: "internacao", label: "Internação" },
  { value: "outro", label: "Outro" },
];

export type TipoLinhaTempo = "exame" | "consulta" | TipoEventoSaude;
export const TIPOS_LINHA_TEMPO: { value: TipoLinhaTempo; label: string }[] = [
  { value: "exame", label: "Exame" },
  { value: "consulta", label: "Consulta" },
  { value: "vacina", label: "Vacina" },
  { value: "cirurgia", label: "Cirurgia" },
  { value: "internacao", label: "Internação" },
  { value: "outro", label: "Outro" },
];
export function labelTipoSaude(tipo: string): string {
  return TIPOS_LINHA_TEMPO.find((t) => t.value === tipo)?.label ?? tipo;
}

// ---------- Pessoas ----------

/** Chave da pessoa "Eu" (registros sem pessoa_id criados por quem está logado). */
export const PESSOA_EU = "eu";
/** Registros sem pessoa_id que outra pessoa do grupo compartilhou. */
export const PESSOA_COMPARTILHADO = "compartilhado";

export type RegistroComPessoa = { pessoa_id?: string | null; user_id?: string | null };

/** De quem é o registro, do ponto de vista de quem está logado. Registro antigo sem pessoa conta como "Eu". */
export function chavePessoa(r: RegistroComPessoa, meuId: string | null): string {
  if (r.pessoa_id) return r.pessoa_id;
  if (!r.user_id || !meuId || r.user_id === meuId) return PESSOA_EU;
  return PESSOA_COMPARTILHADO;
}

export function nomePessoa(chave: string, pessoas: { id: string; nome: string }[]): string {
  if (chave === PESSOA_EU) return "Eu";
  if (chave === PESSOA_COMPARTILHADO) return "Compartilhado comigo";
  return pessoas.find((p) => p.id === chave)?.nome ?? "Pessoa removida";
}

/** pessoa_id que vai para o banco a partir da chave escolhida na tela. */
export function pessoaIdParaSalvar(chave: string): string | null {
  return chave === PESSOA_EU || chave === PESSOA_COMPARTILHADO ? null : chave;
}

/** Idade em anos completos na data "hoje" (AAAA-MM-DD). Nulo se a data for inválida ou futura. */
export function idadeEmAnos(nascimento: string | null | undefined, hoje: string): number | null {
  const n = partesData(nascimento);
  const h = partesData(hoje);
  if (!n || !h) return null;
  let idade = h.ano - n.ano;
  if (h.mes < n.mes || (h.mes === n.mes && h.dia < n.dia)) idade -= 1;
  return idade >= 0 && idade < 130 ? idade : null;
}

// ---------- Datas e números ----------

function partesData(
  iso: string | null | undefined,
): { ano: number; mes: number; dia: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!m) return null;
  const ano = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  return { ano, mes, dia };
}

/** Número de dias desde 01/01/1970 (UTC) de uma data AAAA-MM-DD. */
export function diaAbsoluto(iso: string | null | undefined): number | null {
  const p = partesData(iso);
  if (!p) return null;
  return Math.round(Date.UTC(p.ano, p.mes - 1, p.dia) / 86_400_000);
}

export function diasEntre(deIso: string, ateIso: string): number | null {
  const a = diaAbsoluto(deIso);
  const b = diaAbsoluto(ateIso);
  return a == null || b == null ? null : b - a;
}

/** AAAA-MM-DD para DD/MM/AAAA. */
export function dataBR(iso: string | null | undefined): string {
  const p = partesData(iso);
  if (!p) return "";
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${dois(p.dia)}/${dois(p.mes)}/${p.ano}`;
}

/** "1.234,56", "1234.56" ou "12,5" para número. Nulo se vazio ou inválido. */
export function numeroDoTexto(texto: string | null | undefined): number | null {
  const t = String(texto ?? "")
    .trim()
    .replace(/^[<>≤≥=~\s]+/, "");
  if (!t) return null;
  const limpo = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  const m = /^-?\d+(\.\d+)?/.exec(limpo);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

// ---------- Indicadores de exame ----------

const SEM_SENTIDO = new Set([
  "de",
  "do",
  "da",
  "dos",
  "das",
  "em",
  "no",
  "na",
  "e",
  "serico",
  "serica",
  "plasmatico",
  "plasmatica",
  "dosagem",
]);

// Apelidos comuns do mesmo indicador. Chave e valor já no formato normalizado (sem acento, minúsculo, palavras em ordem alfabética).
const APELIDOS: Record<string, string> = {
  glicemia: "glicose",
  "glicemia jejum": "glicose jejum",
  hba1c: "glicada hemoglobina",
  "a1c hemoglobina": "glicada hemoglobina",
  "glicada hba1c hemoglobina": "glicada hemoglobina",
  "glicosilada hemoglobina": "glicada hemoglobina",
  hdl: "colesterol hdl",
  ldl: "colesterol ldl",
  vldl: "colesterol vldl",
  triglicerides: "triglicerideos",
  tgo: "ast tgo",
  ast: "ast tgo",
  "aminotransferase aspartato": "ast tgo",
  tgp: "alt tgp",
  alt: "alt tgp",
  "alanina aminotransferase": "alt tgp",
  "gama gt": "ggt",
  "gama glutamil transferase": "ggt",
  "hormonio tireoestimulante": "tsh",
  "25 d hidroxi vitamina": "d vitamina",
  "25 d oh vitamina": "d vitamina",
  "25 d hidroxivitamina": "d vitamina",
  hemacias: "eritrocitos",
  pcr: "c proteina reativa",
};

/**
 * Nome padronizado para juntar medições do mesmo indicador mesmo quando cada laudo escreve de um jeito
 * ("Colesterol HDL", "HDL - Colesterol", "hdl colesterol"). Tira acento, pontuação, palavras de ligação
 * e ordena as palavras. É conservador: na dúvida, mantém separado.
 */
export function normalizarIndicador(nome: string): string {
  const base = String(nome ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, " ")
    .trim();
  if (!base) return "";
  const palavras = base.split(" ").filter((p) => p && !SEM_SENTIDO.has(p));
  const chave = [...new Set(palavras)].sort().join(" ");
  return APELIDOS[chave] ?? chave;
}

export type MedicaoEntrada = {
  indicador: string;
  valor: number | null;
  valor_texto?: string | null;
  unidade?: string | null;
  referencia?: string | null;
  data: string | null;
  exameId?: string | null;
  exameTitulo?: string | null;
};

export type PontoIndicador = {
  data: string;
  valor: number | null;
  valorTexto: string;
  unidade: string;
  referencia: string;
  exameId: string | null;
  exameTitulo: string;
};

export type SerieIndicador = {
  chave: string;
  /** Nome como aparece no laudo mais recente. */
  nome: string;
  /** Unidade do laudo mais recente. */
  unidade: string;
  /** Referência escrita no laudo mais recente (texto do laudo, sem interpretação). */
  referencia: string;
  /** Do mais antigo para o mais recente. */
  pontos: PontoIndicador[];
  /** Só os pontos com número e na mesma unidade do mais recente: são os que entram no gráfico. */
  pontosGrafico: PontoIndicador[];
  /** Verdadeiro quando os laudos usam unidades diferentes: o gráfico mostra só a unidade mais recente. */
  unidadesDiferentes: boolean;
};

const unidadePadrao = (u: string | null | undefined) =>
  String(u ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");

/** Junta as medições por indicador (nome normalizado), em ordem de data. */
export function agruparIndicadores(medicoes: MedicaoEntrada[]): SerieIndicador[] {
  const mapa = new Map<string, PontoIndicador[]>();
  for (const m of medicoes) {
    const chave = normalizarIndicador(m.indicador);
    if (!chave || !m.data) continue;
    const valor =
      m.valor != null && Number.isFinite(Number(m.valor))
        ? Number(m.valor)
        : numeroDoTexto(m.valor_texto);
    const ponto: PontoIndicador = {
      data: m.data.slice(0, 10),
      valor,
      valorTexto: String(m.valor_texto ?? valor ?? "").trim(),
      unidade: String(m.unidade ?? "").trim(),
      referencia: String(m.referencia ?? "").trim(),
      exameId: m.exameId ?? null,
      exameTitulo: String(m.exameTitulo ?? "").trim(),
    };
    const lista = mapa.get(chave);
    if (lista) lista.push(ponto);
    else mapa.set(chave, [ponto]);
  }
  const series: SerieIndicador[] = [];
  for (const [chave, lista] of mapa) {
    const pontos = [...lista].sort((a, b) => a.data.localeCompare(b.data));
    const ultimo = pontos[pontos.length - 1];
    if (!ultimo) continue;
    const unidadeAtual = unidadePadrao(ultimo.unidade);
    const comReferencia = [...pontos].reverse().find((p) => p.referencia);
    const nomeOriginal =
      medicoes.find(
        (m) => normalizarIndicador(m.indicador) === chave && m.data?.slice(0, 10) === ultimo.data,
      )?.indicador ?? chave;
    series.push({
      chave,
      nome: nomeOriginal.replace(/\s+/g, " ").trim(),
      unidade: ultimo.unidade,
      referencia: comReferencia?.referencia ?? "",
      pontos,
      pontosGrafico: pontos.filter(
        (p) => p.valor != null && unidadePadrao(p.unidade) === unidadeAtual,
      ),
      unidadesDiferentes: new Set(pontos.map((p) => unidadePadrao(p.unidade))).size > 1,
    });
  }
  return series.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/**
 * Lê a faixa escrita no laudo quando ela é simples ("70 a 99", "70 - 99", "até 200", "< 200", "> 40").
 * Serve só para desenhar a faixa do próprio laudo no gráfico. Texto mais complexo (por idade, por sexo) volta nulo.
 */
export function faixaDaReferencia(
  texto: string | null | undefined,
): { min: number | null; max: number | null } | null {
  const t = String(texto ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  if (!t || t.length > 40) return null;
  const num = "(\\d+(?:[.,]\\d+)?)";
  const entre = new RegExp(
    `^(?:de )?${num} ?(?:a|ate|até|-|\\u2013) ?${num}(?: ?[a-zµ%/³0-9.]*)?$`,
  ).exec(t);
  if (entre) {
    const min = numeroDoTexto(entre[1]);
    const max = numeroDoTexto(entre[2]);
    return min != null && max != null && max > min ? { min, max } : null;
  }
  const menor = new RegExp(
    `^(?:<|<=|≤|ate|até|inferior a|menor que|abaixo de) ?${num}(?: ?[a-zµ%/³0-9.]*)?$`,
  ).exec(t);
  if (menor) {
    const max = numeroDoTexto(menor[1]);
    return max != null ? { min: null, max } : null;
  }
  const maior = new RegExp(
    `^(?:>|>=|≥|superior a|maior que|acima de) ?${num}(?: ?[a-zµ%/³0-9.]*)?$`,
  ).exec(t);
  if (maior) {
    const min = numeroDoTexto(maior[1]);
    return min != null ? { min, max: null } : null;
  }
  return null;
}

export type GeometriaGrafico = {
  largura: number;
  altura: number;
  pontos: { x: number; y: number; ponto: PontoIndicador }[];
  /** Linha no formato "x,y x,y" (polyline). */
  linha: string;
  /** Faixa de referência do laudo, já em coordenadas do desenho. Nula quando não dá para ler a faixa. */
  faixa: { y: number; altura: number } | null;
  minimo: number;
  maximo: number;
};

/** Geometria do gráfico de linha de um indicador. A mesma conta desenha o SVG do site e o do app. */
export function geometriaGrafico(
  serie: SerieIndicador,
  largura: number,
  altura: number,
  margem = 14,
): GeometriaGrafico | null {
  const pts = serie.pontosGrafico;
  if (pts.length === 0) return null;
  const valores = pts.map((p) => p.valor as number);
  const faixa = faixaDaReferencia(serie.referencia);
  let minimo = Math.min(...valores);
  let maximo = Math.max(...valores);
  if (faixa?.min != null) minimo = Math.min(minimo, faixa.min);
  if (faixa?.max != null) maximo = Math.max(maximo, faixa.max);
  if (maximo === minimo) {
    const folga = Math.abs(maximo) * 0.1 || 1;
    minimo -= folga;
    maximo += folga;
  }
  const dias = pts.map((p) => diaAbsoluto(p.data) ?? 0);
  const d0 = Math.min(...dias);
  const d1 = Math.max(...dias);
  const util = { l: largura - margem * 2, a: altura - margem * 2 };
  const yDe = (v: number) => margem + util.a - ((v - minimo) / (maximo - minimo)) * util.a;
  const pontos = pts.map((ponto, i) => ({
    x: d1 === d0 ? largura / 2 : margem + (((dias[i] ?? d0) - d0) / (d1 - d0)) * util.l,
    y: yDe(ponto.valor as number),
    ponto,
  }));
  let faixaDesenho: GeometriaGrafico["faixa"] = null;
  if (faixa) {
    const topo = yDe(faixa.max ?? maximo);
    const base = yDe(faixa.min ?? minimo);
    faixaDesenho = { y: topo, altura: Math.max(0, base - topo) };
  }
  const arred = (n: number) => Math.round(n * 10) / 10;
  return {
    largura,
    altura,
    pontos: pontos.map((p) => ({ ...p, x: arred(p.x), y: arred(p.y) })),
    linha: pontos.map((p) => `${arred(p.x)},${arred(p.y)}`).join(" "),
    faixa: faixaDesenho,
    minimo,
    maximo,
  };
}

// ---------- Linha do tempo ----------

export type ExameBase = RegistroComPessoa & {
  id: string;
  titulo: string;
  data_exame: string | null;
  laboratorio?: string | null;
  medico_solicitante?: string | null;
  valor?: number | string | null;
  arquivo_path?: string | null;
  compartilhado_grupo?: boolean | null;
  created_at?: string | null;
};
export type ConsultaBase = RegistroComPessoa & {
  id: string;
  data: string;
  especialidade?: string | null;
  profissional?: string | null;
  motivo?: string | null;
  valor?: number | string | null;
  retorno_previsto?: string | null;
  arquivo_path?: string | null;
  compartilhado_grupo?: boolean | null;
};
export type EventoSaudeBase = RegistroComPessoa & {
  id: string;
  tipo: string;
  data: string;
  titulo: string;
  local?: string | null;
  valor?: number | string | null;
  arquivo_path?: string | null;
  compartilhado_grupo?: boolean | null;
};

export type ItemLinhaTempo = {
  /** Único entre os três tipos: "exame:<id>", "consulta:<id>" ou "evento:<id>". */
  chave: string;
  id: string;
  origem: "exame" | "consulta" | "evento";
  tipo: TipoLinhaTempo;
  /** AAAA-MM-DD ou vazio quando o exame não tem data. */
  data: string;
  titulo: string;
  detalhe: string;
  valor: number | null;
  arquivoPath: string | null;
  compartilhado: boolean;
  pessoa: string;
  meu: boolean;
};

const valorNumero = (v: number | string | null | undefined): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const juntar = (...partes: (string | null | undefined)[]) =>
  partes
    .map((p) => String(p ?? "").trim())
    .filter(Boolean)
    .join(" · ");

/** Uma lista só com exames, consultas e outros eventos, do mais recente para o mais antigo. */
export function montarLinhaDoTempo(
  dados: { exames: ExameBase[]; consultas: ConsultaBase[]; eventos: EventoSaudeBase[] },
  meuId: string | null,
): ItemLinhaTempo[] {
  const meu = (r: RegistroComPessoa) => !r.user_id || !meuId || r.user_id === meuId;
  const itens: ItemLinhaTempo[] = [];
  for (const e of dados.exames) {
    itens.push({
      chave: `exame:${e.id}`,
      id: e.id,
      origem: "exame",
      tipo: "exame",
      data: (e.data_exame ?? "").slice(0, 10),
      titulo: e.titulo,
      detalhe: juntar(
        e.laboratorio,
        e.medico_solicitante ? `Pedido por ${e.medico_solicitante}` : "",
      ),
      valor: valorNumero(e.valor),
      arquivoPath: e.arquivo_path || null,
      compartilhado: !!e.compartilhado_grupo,
      pessoa: chavePessoa(e, meuId),
      meu: meu(e),
    });
  }
  for (const c of dados.consultas) {
    itens.push({
      chave: `consulta:${c.id}`,
      id: c.id,
      origem: "consulta",
      tipo: "consulta",
      data: c.data.slice(0, 10),
      titulo: c.especialidade?.trim() ? `Consulta: ${c.especialidade.trim()}` : "Consulta",
      detalhe: juntar(c.profissional, c.motivo),
      valor: valorNumero(c.valor),
      arquivoPath: c.arquivo_path || null,
      compartilhado: !!c.compartilhado_grupo,
      pessoa: chavePessoa(c, meuId),
      meu: meu(c),
    });
  }
  for (const ev of dados.eventos) {
    const tipo = (TIPOS_EVENTO_SAUDE.find((t) => t.value === ev.tipo)?.value ??
      "outro") as TipoLinhaTempo;
    itens.push({
      chave: `evento:${ev.id}`,
      id: ev.id,
      origem: "evento",
      tipo,
      data: ev.data.slice(0, 10),
      titulo: ev.titulo,
      detalhe: juntar(ev.local),
      valor: valorNumero(ev.valor),
      arquivoPath: ev.arquivo_path || null,
      compartilhado: !!ev.compartilhado_grupo,
      pessoa: chavePessoa(ev, meuId),
      meu: meu(ev),
    });
  }
  // Sem data vai para o fim.
  return itens.sort(
    (a, b) => (b.data || "0000").localeCompare(a.data || "0000") || a.chave.localeCompare(b.chave),
  );
}

export function filtrarLinhaDoTempo(
  itens: ItemLinhaTempo[],
  pessoa: string | null,
  tipos: TipoLinhaTempo[],
): ItemLinhaTempo[] {
  return itens.filter(
    (i) => (!pessoa || i.pessoa === pessoa) && (tipos.length === 0 || tipos.includes(i.tipo)),
  );
}

// ---------- Gastos ----------

export type LinhaGasto = { chave: string; total: number; quantidade: number };
export type ResumoGastos = { total: number; porPessoa: LinhaGasto[]; porTipo: LinhaGasto[] };

function somar(itens: ItemLinhaTempo[], chaveDe: (i: ItemLinhaTempo) => string): LinhaGasto[] {
  const mapa = new Map<string, LinhaGasto>();
  for (const i of itens) {
    const chave = chaveDe(i);
    const linha = mapa.get(chave) ?? { chave, total: 0, quantidade: 0 };
    linha.total = Math.round((linha.total + (i.valor ?? 0)) * 100) / 100;
    linha.quantidade += 1;
    mapa.set(chave, linha);
  }
  return [...mapa.values()].sort((a, b) => b.total - a.total);
}

/**
 * Gastos de saúde de um período, por pessoa e por tipo. "periodo" é "AAAA-MM" (mês) ou "AAAA" (ano).
 * Conta consultas, exames e eventos que têm valor e data dentro do período.
 */
export function resumoGastos(itens: ItemLinhaTempo[], periodo: string): ResumoGastos {
  const doPeriodo = itens.filter(
    (i) => i.valor != null && i.valor > 0 && i.data.startsWith(periodo),
  );
  return {
    total: Math.round(doPeriodo.reduce((s, i) => s + (i.valor ?? 0), 0) * 100) / 100,
    porPessoa: somar(doPeriodo, (i) => i.pessoa),
    porTipo: somar(doPeriodo, (i) => i.tipo),
  };
}

// ---------- Lembretes (só calcula; quem avisa é a rotina de avisos, fora deste módulo) ----------

export type LembreteSaude = {
  tipo: "saude_retorno_consulta";
  consultaId: string;
  pessoa: string;
  data: string;
  /** Negativo quando a data já passou. */
  dias: number;
  mensagem: string;
};

/** Retornos previstos que já passaram (até 60 dias) ou chegam nos próximos "antecedencia" dias. */
export function lembretesDeRetorno(
  consultas: ConsultaBase[],
  hoje: string,
  meuId: string | null,
  antecedencia = 30,
): LembreteSaude[] {
  const lista: LembreteSaude[] = [];
  for (const c of consultas) {
    if (!c.retorno_previsto) continue;
    const dias = diasEntre(hoje, c.retorno_previsto);
    if (dias == null || dias > antecedencia || dias < -60) continue;
    // Já existe consulta mais nova da mesma pessoa e especialidade: o retorno foi feito.
    const feito = consultas.some(
      (o) =>
        o.id !== c.id &&
        o.data > c.data &&
        chavePessoa(o, meuId) === chavePessoa(c, meuId) &&
        (o.especialidade ?? "").trim().toLowerCase() ===
          (c.especialidade ?? "").trim().toLowerCase(),
    );
    if (feito) continue;
    const oQue = c.especialidade?.trim()
      ? `Retorno de ${c.especialidade.trim()}`
      : "Retorno de consulta";
    const quando =
      dias < 0
        ? `estava previsto para ${dataBR(c.retorno_previsto)}`
        : dias === 0
          ? "previsto para hoje"
          : `previsto para ${dataBR(c.retorno_previsto)} (em ${dias} ${dias === 1 ? "dia" : "dias"})`;
    lista.push({
      tipo: "saude_retorno_consulta",
      consultaId: c.id,
      pessoa: chavePessoa(c, meuId),
      data: c.retorno_previsto.slice(0, 10),
      dias,
      mensagem: `${oQue} ${quando}`,
    });
  }
  return lista.sort((a, b) => a.dias - b.dias);
}

// ---------- Arquivos e despesa ----------

export const MIMES_ARQUIVO_SAUDE = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const TAMANHO_MAXIMO_ARQUIVO_SAUDE = 10 * 1024 * 1024;

/** Texto do erro, ou vazio se o arquivo pode ser enviado. */
export function erroArquivoSaude(mime: string | null | undefined, bytes: number): string {
  if (!MIMES_ARQUIVO_SAUDE.includes(String(mime ?? "")))
    return "Envie PDF ou imagem (JPG, PNG ou WEBP).";
  if (!bytes) return "O arquivo está vazio.";
  if (bytes > TAMANHO_MAXIMO_ARQUIVO_SAUDE) return "O arquivo pode ter até 10 MB.";
  return "";
}

/** Caminho no bucket privado "exames": <dono>/<pasta>/<aleatório>-<nome>. A primeira pasta precisa ser o id do dono (política do banco). */
export function caminhoArquivoSaude(
  donoId: string,
  pasta: "exames" | "consultas" | "eventos",
  nomeArquivo: string,
  aleatorio: string,
): string {
  const nome = String(nomeArquivo || "arquivo")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .slice(-80);
  return `${donoId}/${pasta}/${aleatorio}-${nome}`;
}

export const CATEGORIA_DESPESA_SAUDE = "Saúde";

/** Descrição da despesa criada a partir de uma consulta ou evento. */
export function descricaoDespesaSaude(titulo: string, nomeDaPessoa: string): string {
  const t = titulo.trim() || "Saúde";
  return nomeDaPessoa && nomeDaPessoa !== "Eu" ? `${t} (${nomeDaPessoa})` : t;
}

// ---------- Ficha de saúde ----------

export type ContatoEmergencia = { nome: string; telefone: string; parentesco: string };

/** Lê o que veio do banco (jsonb) sem confiar no formato. */
export function contatosDaFicha(bruto: unknown): ContatoEmergencia[] {
  if (!Array.isArray(bruto)) return [];
  return bruto
    .map((c) => {
      const o = (c ?? {}) as Record<string, unknown>;
      return {
        nome: String(o["nome"] ?? "").trim(),
        telefone: String(o["telefone"] ?? "").trim(),
        parentesco: String(o["parentesco"] ?? "").trim(),
      };
    })
    .filter((c) => c.nome || c.telefone)
    .slice(0, 6);
}

export type FichaBase = {
  tipo_sanguineo?: string | null;
  alergias?: string | null;
  condicoes?: string | null;
  medicamentos?: string | null;
  plano_operadora?: string | null;
  plano_carteirinha?: string | null;
  contatos_emergencia?: unknown;
};

/** Texto curto da ficha para mostrar a um socorrista ou enviar a alguém. Só repete o que a pessoa escreveu. */
export function textoFichaEmergencia(
  nome: string,
  nascimento: string | null | undefined,
  ficha: FichaBase | null,
  hoje: string,
): string {
  const linhas: string[] = [`Ficha de saúde: ${nome}`];
  const idade = idadeEmAnos(nascimento, hoje);
  if (nascimento && dataBR(nascimento))
    linhas.push(`Nascimento: ${dataBR(nascimento)}${idade != null ? ` (${idade} anos)` : ""}`);
  if (ficha?.tipo_sanguineo) linhas.push(`Tipo sanguíneo: ${ficha.tipo_sanguineo}`);
  if (ficha?.alergias?.trim()) linhas.push(`Alergias: ${ficha.alergias.trim()}`);
  if (ficha?.condicoes?.trim()) linhas.push(`Condições: ${ficha.condicoes.trim()}`);
  if (ficha?.medicamentos?.trim())
    linhas.push(`Medicamentos de uso contínuo: ${ficha.medicamentos.trim()}`);
  if (ficha?.plano_operadora?.trim() || ficha?.plano_carteirinha?.trim()) {
    linhas.push(
      `Plano de saúde: ${[ficha.plano_operadora?.trim(), ficha.plano_carteirinha?.trim() ? `carteirinha ${ficha.plano_carteirinha.trim()}` : ""].filter(Boolean).join(", ")}`,
    );
  }
  for (const c of contatosDaFicha(ficha?.contatos_emergencia)) {
    linhas.push(
      `Contato de emergência: ${[c.nome, c.parentesco, c.telefone].filter(Boolean).join(", ")}`,
    );
  }
  return linhas.join("\n");
}
