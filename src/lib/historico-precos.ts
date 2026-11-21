/**
 * Histórico de preços (itens bipados nas notas). Regras iguais no site e no app.
 * Preço comparado = valor unitário (por kg ou por unidade), a data e o local ficam no registro.
 */

export type TipoItem = 'alimentacao' | 'duravel' | 'outro';

export type ItemComprado = {
  id: string;
  descricao: string;
  descricao_normalizada: string;
  produto: string | null;
  quantidade: number;
  valor_unitario: number;
  valor_unitario_original: number;
  valor_total: number;
  categoria: string | null;
  subcategoria: string | null;
  tipo: TipoItem;
  estabelecimento: string | null;
  data_compra: string;
  chave_acesso: string | null;
  url_consulta: string | null;
  nota_id: string | null;
  editado: boolean;
  editado_em: string | null;
};

const UNIDADES = /\b\d+([.,]\d+)?\s*(kg|g|gr|mg|ml|l|lt|un|und|unid|pct|cx|dz)\b/g;
const RUIDO = new Set(['kg', 'un', 'und', 'unid', 'pct', 'cx', 'tp', 'pc', 'pç', 'granel', 'a', 'de', 'da', 'do', 'com', 'sem']);

/** "BANANA PRATA KG 1,2kg" vira "banana prata". Sem acento, número, unidade e ruído. */
export function normalizarProduto(descricao: string): string {
  const base = String(descricao ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(UNIDADES, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !RUIDO.has(t) && t.length > 1);
  return base.slice(0, 4).join(' ');
}

/** Chave de agrupamento: o nome que o usuário deu ao produto, senão o nome normalizado. */
export function chaveProduto(i: Pick<ItemComprado, 'produto' | 'descricao_normalizada' | 'descricao'>): string {
  const nome = i.produto?.trim();
  return nome ? normalizarProduto(nome) || nome.toLowerCase() : i.descricao_normalizada || normalizarProduto(i.descricao);
}

export function nomeProduto(i: Pick<ItemComprado, 'produto' | 'descricao'>): string {
  return i.produto?.trim() || i.descricao;
}

/** Sugere o tipo pelo que o classificador já achou: comida é alimentação; o resto fica "outro". */
export function tipoPelaCategoria(categoria?: string | null, temDepreciacao?: boolean): TipoItem {
  const c = (categoria ?? '').toLowerCase();
  if (temDepreciacao) return 'duravel';
  if (c.includes('aliment') || c.includes('mercado')) return 'alimentacao';
  return 'outro';
}

export const ROTULO_TIPO: Record<TipoItem, string> = {
  alimentacao: 'Alimentação',
  duravel: 'Bens duráveis',
  outro: 'Outros',
};

export type EstatisticasPreco = {
  compras: number;
  ultimo: number;
  ultimaData: string;
  ultimoLocal: string | null;
  media: number;
  minimo: number;
  maximo: number;
  /** variação do último preço contra o anterior, em % (null se só há uma compra). */
  variacaoUltima: number | null;
};

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Estatísticas de uma lista de compras do mesmo produto (qualquer ordem). */
export function estatisticasPreco(compras: ItemComprado[]): EstatisticasPreco | null {
  if (!compras.length) return null;
  const ord = [...compras].sort((a, b) => a.data_compra.localeCompare(b.data_compra) || a.id.localeCompare(b.id));
  const precos = ord.map((c) => Number(c.valor_unitario) || 0);
  const ult = ord[ord.length - 1]!;
  const ant = ord.length > 1 ? Number(ord[ord.length - 2]!.valor_unitario) || 0 : null;
  return {
    compras: ord.length,
    ultimo: r2(Number(ult.valor_unitario) || 0),
    ultimaData: ult.data_compra,
    ultimoLocal: ult.estabelecimento,
    media: r2(precos.reduce((s, p) => s + p, 0) / precos.length),
    minimo: r2(Math.min(...precos)),
    maximo: r2(Math.max(...precos)),
    variacaoUltima: ant && ant > 0 ? r2(((precos[precos.length - 1]! - ant) / ant) * 100) : null,
  };
}

export type Veredito = {
  faixa: 'abaixo' | 'na-media' | 'acima' | 'sem-base';
  /** diferença do preço contra a média, em %. */
  difMedia: number | null;
  texto: string;
};

export const MIN_COMPRAS_VEREDITO = 3;
export const JANELA_MESES_VEREDITO = 6;
const TOLERANCIA = 10;

/** Compras dos últimos 6 meses (a partir de `hoje`), base do veredito. */
export function comprasDaJanela(compras: ItemComprado[], hoje: Date = new Date()): ItemComprado[] {
  const lim = new Date(hoje.getFullYear(), hoje.getMonth() - JANELA_MESES_VEREDITO, hoje.getDate());
  const iso = `${lim.getFullYear()}-${String(lim.getMonth() + 1).padStart(2, '0')}-${String(lim.getDate()).padStart(2, '0')}`;
  return compras.filter((c) => c.data_compra >= iso);
}

/**
 * Compara `preco` com a média dos últimos 6 meses. Só dá veredito com 3 compras ou mais;
 * abaixo disso devolve "sem-base" (a tela mostra só o histórico).
 */
export function vereditoPreco(preco: number, compras: ItemComprado[], formatar: (v: number) => string, hoje: Date = new Date()): Veredito {
  const base = comprasDaJanela(compras, hoje);
  if (base.length < MIN_COMPRAS_VEREDITO) {
    return { faixa: 'sem-base', difMedia: null, texto: `Poucas compras para opinar (${base.length} nos últimos ${JANELA_MESES_VEREDITO} meses). Preciso de ${MIN_COMPRAS_VEREDITO}.` };
  }
  const st = estatisticasPreco(base)!;
  if (!(st.media > 0) || !(preco > 0)) return { faixa: 'sem-base', difMedia: null, texto: 'Informe o preço para comparar.' };
  const dif = r2(((preco - st.media) / st.media) * 100);
  const abs = Math.abs(Math.round(dif));
  if (dif <= -TOLERANCIA) return { faixa: 'abaixo', difMedia: dif, texto: `${formatar(preco)} está ${abs}% abaixo da sua média de ${formatar(st.media)}. Bom preço para comprar.` };
  if (dif >= TOLERANCIA) return { faixa: 'acima', difMedia: dif, texto: `${formatar(preco)} está ${abs}% acima da sua média de ${formatar(st.media)}. Se der, espere ou compre menos (menor preço: ${formatar(st.minimo)}).` };
  return { faixa: 'na-media', difMedia: dif, texto: `${formatar(preco)} está na sua média de ${formatar(st.media)}. Preço normal.` };
}

export type ProdutoAgrupado = {
  chave: string;
  nome: string;
  tipo: TipoItem;
  compras: ItemComprado[];
  stats: EstatisticasPreco;
};

/** Agrupa as compras por produto, do mais recentemente comprado para o mais antigo. */
export function agruparProdutos(itens: ItemComprado[]): ProdutoAgrupado[] {
  const mapa = new Map<string, ItemComprado[]>();
  for (const i of itens) {
    const k = chaveProduto(i);
    if (!k) continue;
    mapa.set(k, [...(mapa.get(k) ?? []), i]);
  }
  const out: ProdutoAgrupado[] = [];
  for (const [chave, compras] of mapa) {
    const ord = [...compras].sort((a, b) => b.data_compra.localeCompare(a.data_compra));
    out.push({ chave, nome: nomeProduto(ord[0]!), tipo: ord[0]!.tipo, compras: ord, stats: estatisticasPreco(ord)! });
  }
  return out.sort((a, b) => b.stats.ultimaData.localeCompare(a.stats.ultimaData));
}

/** Acha o produto do histórico que casa com o texto digitado (ex.: item da lista de compras). */
export function acharProduto(nome: string, produtos: ProdutoAgrupado[]): ProdutoAgrupado | null {
  const n = normalizarProduto(nome);
  if (!n) return null;
  const exato = produtos.find((p) => p.chave === n);
  if (exato) return exato;
  const tokens = n.split(' ');
  return produtos.find((p) => tokens.every((t) => p.chave.split(' ').includes(t)) || p.chave.split(' ').every((t) => tokens.includes(t))) ?? null;
}
