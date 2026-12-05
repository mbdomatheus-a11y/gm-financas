// Regras do módulo Veículo: funções puras, sem banco e sem tela.
// CÓPIA IDÊNTICA no site (gm-financas/src/lib/veiculo-regras.ts) e no app (controlall/src/lib/veiculo-regras.ts).
// Mudou aqui, copie o arquivo inteiro para o outro projeto.

export type CategoriaCusto = "combustivel" | "manutencao" | "seguro_impostos" | "outros";

export type TipoEventoVeiculo =
  | "troca_oleo"
  | "filtros"
  | "revisao_preventiva"
  | "troca_pneus"
  | "rodizio_pneus"
  | "freios"
  | "bateria"
  | "alinhamento_balanceamento"
  | "correia"
  | "abastecimento"
  | "lavagem"
  | "seguro"
  | "ipva"
  | "licenciamento"
  | "multa"
  | "estacionamento_pedagio"
  | "outro";

export const TIPOS_EVENTO_VEICULO: { value: TipoEventoVeiculo; label: string; categoria: CategoriaCusto }[] = [
  { value: "troca_oleo", label: "Troca de óleo", categoria: "manutencao" },
  { value: "filtros", label: "Filtros", categoria: "manutencao" },
  { value: "revisao_preventiva", label: "Revisão preventiva", categoria: "manutencao" },
  { value: "troca_pneus", label: "Troca de pneus", categoria: "manutencao" },
  { value: "rodizio_pneus", label: "Rodízio de pneus", categoria: "manutencao" },
  { value: "freios", label: "Freios", categoria: "manutencao" },
  { value: "bateria", label: "Bateria", categoria: "manutencao" },
  { value: "alinhamento_balanceamento", label: "Alinhamento e balanceamento", categoria: "manutencao" },
  { value: "correia", label: "Correia", categoria: "manutencao" },
  { value: "abastecimento", label: "Abastecimento", categoria: "combustivel" },
  { value: "lavagem", label: "Lavagem", categoria: "outros" },
  { value: "seguro", label: "Seguro", categoria: "seguro_impostos" },
  { value: "ipva", label: "IPVA", categoria: "seguro_impostos" },
  { value: "licenciamento", label: "Licenciamento", categoria: "seguro_impostos" },
  { value: "multa", label: "Multa", categoria: "outros" },
  { value: "estacionamento_pedagio", label: "Estacionamento e pedágio", categoria: "outros" },
  { value: "outro", label: "Outro", categoria: "outros" },
];

export const CATEGORIAS_CUSTO: { value: CategoriaCusto; label: string }[] = [
  { value: "combustivel", label: "Combustível" },
  { value: "manutencao", label: "Manutenção" },
  { value: "seguro_impostos", label: "Seguro e impostos" },
  { value: "outros", label: "Outros" },
];

export const COMBUSTIVEIS: { value: string; label: string }[] = [
  { value: "flex", label: "Flex" },
  { value: "gasolina", label: "Gasolina" },
  { value: "etanol", label: "Etanol" },
  { value: "diesel", label: "Diesel" },
  { value: "gnv", label: "GNV" },
  { value: "hibrido", label: "Híbrido" },
  { value: "eletrico", label: "Elétrico" },
];

export const TIPOS_VEICULO: { value: "carro" | "moto"; label: string }[] = [
  { value: "carro", label: "Carro" },
  { value: "moto", label: "Moto" },
];

export function labelTipoEvento(tipo: string): string {
  return TIPOS_EVENTO_VEICULO.find((t) => t.value === tipo)?.label ?? tipo;
}

export function categoriaDoTipo(tipo: string): CategoriaCusto {
  return TIPOS_EVENTO_VEICULO.find((t) => t.value === tipo)?.categoria ?? "outros";
}

export function labelCombustivel(valor: string | null | undefined): string {
  if (!valor) return "";
  return COMBUSTIVEIS.find((c) => c.value === valor)?.label ?? valor;
}

// ---------------------------------------------------------------------------
// Datas (sempre texto AAAA-MM-DD, sem fuso)
// ---------------------------------------------------------------------------

function doisDigitos(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function hojeISO(agora: Date = new Date()): string {
  return `${agora.getFullYear()}-${doisDigitos(agora.getMonth() + 1)}-${doisDigitos(agora.getDate())}`;
}

function paraUTC(iso: string): number {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(a || 1970, (m || 1) - 1, d || 1);
}

/** Dias de `de` até `ate` (negativo quando `ate` já passou). */
export function diasEntre(de: string, ate: string): number {
  return Math.round((paraUTC(ate) - paraUTC(de)) / 86400000);
}

/** Soma meses a uma data; dia 31 em mês curto cai no último dia do mês. */
export function somarMeses(iso: string, meses: number): string {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  const indice = (a || 1970) * 12 + ((m || 1) - 1) + meses;
  const ano = Math.floor(indice / 12);
  const mes = indice - ano * 12;
  const ultimoDia = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  return `${ano}-${doisDigitos(mes + 1)}-${doisDigitos(Math.min(d || 1, ultimoDia))}`;
}

export function mesDe(iso: string): string {
  return iso.slice(0, 7);
}

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "2026-12" vira "dez/2026". */
export function rotuloMes(mes: string): string {
  const [a, m] = mes.split("-");
  return `${MESES_CURTOS[Number(m) - 1] ?? m}/${a}`;
}

// ---------------------------------------------------------------------------
// Situação (em dia, perto, vencida)
// ---------------------------------------------------------------------------

export type Situacao = "em_dia" | "perto" | "vencida" | "sem_dados";

export const LIMIAR_PERTO_DIAS = 30;
export const LIMIAR_PERTO_KM = 1000;

export const ROTULO_SITUACAO: Record<Situacao, string> = {
  em_dia: "Em dia",
  perto: "Perto",
  vencida: "Vencida",
  sem_dados: "Sem registro",
};

const ORDEM_SITUACAO: Record<Situacao, number> = { vencida: 0, perto: 1, sem_dados: 2, em_dia: 3 };

function situacaoPorDias(dias: number | null): Situacao | null {
  if (dias === null) return null;
  if (dias < 0) return "vencida";
  if (dias <= LIMIAR_PERTO_DIAS) return "perto";
  return "em_dia";
}

function situacaoPorKm(km: number | null): Situacao | null {
  if (km === null) return null;
  if (km <= 0) return "vencida";
  if (km <= LIMIAR_PERTO_KM) return "perto";
  return "em_dia";
}

function piorSituacao(a: Situacao | null, b: Situacao | null): Situacao {
  if (a === null && b === null) return "sem_dados";
  if (a === null) return b as Situacao;
  if (b === null) return a;
  return ORDEM_SITUACAO[a] <= ORDEM_SITUACAO[b] ? a : b;
}

/** "vence em 12 dias", "vence hoje", "venceu há 3 dias". */
export function textoDias(dias: number): string {
  if (dias === 0) return "vence hoje";
  const n = Math.abs(dias);
  const unidade = n === 1 ? "dia" : "dias";
  return dias > 0 ? `vence em ${n} ${unidade}` : `venceu há ${n} ${unidade}`;
}

function milhar(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

// ---------------------------------------------------------------------------
// Eventos
// ---------------------------------------------------------------------------

export interface EventoRegra {
  id: string;
  tipo: string;
  data: string;
  km: number | null;
  custo: number | null;
  descricao?: string | null;
  litros?: number | null;
  preco_litro?: number | null;
  posto?: string | null;
  tanque_cheio?: boolean | null;
  pontos?: number | null;
  data_prazo?: string | null;
  despesa_id?: string | null;
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Maior quilometragem conhecida: a do cadastro ou a do evento mais rodado. */
export function kmAtualDoVeiculo(kmCadastro: number | null | undefined, eventos: EventoRegra[]): number | null {
  let maior = num(kmCadastro);
  for (const e of eventos) {
    const km = num(e.km);
    if (km !== null && (maior === null || km > maior)) maior = km;
  }
  return maior;
}

// ---------------------------------------------------------------------------
// Plano de manutenção: por km OU por tempo, o que vier primeiro
// ---------------------------------------------------------------------------

export type ItemPlanoChave =
  | "oleo"
  | "filtros"
  | "pneus"
  | "freios"
  | "bateria"
  | "alinhamento"
  | "correia"
  | "revisao";

export interface ItemPlanoDefinicao {
  chave: ItemPlanoChave;
  label: string;
  /** Tipos de evento que contam como "feito". */
  tipos: TipoEventoVeiculo[];
  /** Tipo sugerido ao registrar o serviço a partir do plano. */
  tipoRegistro: TipoEventoVeiculo;
  km: number | null;
  meses: number | null;
  kmMoto: number | null;
  mesesMoto: number | null;
}

/** Intervalos de partida, comuns em manuais. O manual do veículo sempre manda; a pessoa ajusta por item. */
export const ITENS_PLANO: ItemPlanoDefinicao[] = [
  { chave: "oleo", label: "Óleo do motor", tipos: ["troca_oleo"], tipoRegistro: "troca_oleo", km: 10000, meses: 12, kmMoto: 4000, mesesMoto: 6 },
  { chave: "filtros", label: "Filtros", tipos: ["filtros"], tipoRegistro: "filtros", km: 10000, meses: 12, kmMoto: 8000, mesesMoto: 12 },
  { chave: "pneus", label: "Pneus e rodízio", tipos: ["rodizio_pneus", "troca_pneus"], tipoRegistro: "rodizio_pneus", km: 10000, meses: 12, kmMoto: 12000, mesesMoto: 24 },
  { chave: "freios", label: "Freios", tipos: ["freios"], tipoRegistro: "freios", km: 20000, meses: 12, kmMoto: 10000, mesesMoto: 12 },
  { chave: "bateria", label: "Bateria", tipos: ["bateria"], tipoRegistro: "bateria", km: null, meses: 36, kmMoto: null, mesesMoto: 24 },
  { chave: "alinhamento", label: "Alinhamento e balanceamento", tipos: ["alinhamento_balanceamento"], tipoRegistro: "alinhamento_balanceamento", km: 10000, meses: 12, kmMoto: null, mesesMoto: null },
  { chave: "correia", label: "Correia", tipos: ["correia"], tipoRegistro: "correia", km: 60000, meses: 48, kmMoto: 20000, mesesMoto: 24 },
  { chave: "revisao", label: "Revisão", tipos: ["revisao_preventiva"], tipoRegistro: "revisao_preventiva", km: 10000, meses: 12, kmMoto: 6000, mesesMoto: 12 },
];

/** Linha salva na tabela veiculo_plano_manutencao. */
export interface PlanoSalvo {
  veiculo_id?: string;
  item: string;
  intervalo_km: number | null;
  intervalo_meses: number | null;
  ativo: boolean;
}

export interface ItemPlano {
  chave: ItemPlanoChave;
  label: string;
  tipos: TipoEventoVeiculo[];
  tipoRegistro: TipoEventoVeiculo;
  intervaloKm: number | null;
  intervaloMeses: number | null;
  ativo: boolean;
  /** true quando a pessoa ainda não ajustou o item e vale o intervalo de partida. */
  padrao: boolean;
}

/** Junta os intervalos de partida com o que a pessoa salvou para o veículo. */
export function planoDoVeiculo(tipoVeiculo: string | null | undefined, salvos: PlanoSalvo[]): ItemPlano[] {
  const moto = tipoVeiculo === "moto";
  return ITENS_PLANO.map((def) => {
    const salvo = salvos.find((s) => s.item === def.chave);
    const km = moto ? def.kmMoto : def.km;
    const meses = moto ? def.mesesMoto : def.meses;
    if (salvo) {
      return {
        chave: def.chave,
        label: def.label,
        tipos: def.tipos,
        tipoRegistro: def.tipoRegistro,
        intervaloKm: num(salvo.intervalo_km),
        intervaloMeses: num(salvo.intervalo_meses),
        ativo: !!salvo.ativo,
        padrao: false,
      };
    }
    return {
      chave: def.chave,
      label: def.label,
      tipos: def.tipos,
      tipoRegistro: def.tipoRegistro,
      intervaloKm: km,
      intervaloMeses: meses,
      // Item sem intervalo de partida para o tipo (ex.: alinhamento em moto) nasce desligado.
      ativo: km !== null || meses !== null,
      padrao: true,
    };
  });
}

export interface SituacaoItemPlano {
  item: ItemPlano;
  ultimaData: string | null;
  ultimoKm: number | null;
  proximaData: string | null;
  proximoKm: number | null;
  diasRestantes: number | null;
  kmRestantes: number | null;
  situacao: Situacao;
  /** Frase pronta: "Próxima em 2.300 km ou em 45 dias". */
  texto: string;
}

function ultimoEventoDosTipos(eventos: EventoRegra[], tipos: string[]): EventoRegra | null {
  let ultimo: EventoRegra | null = null;
  for (const e of eventos) {
    if (!tipos.includes(e.tipo)) continue;
    if (
      ultimo === null ||
      e.data > ultimo.data ||
      (e.data === ultimo.data && (num(e.km) ?? -1) > (num(ultimo.km) ?? -1))
    ) {
      ultimo = e;
    }
  }
  return ultimo;
}

/**
 * Calcula a "próxima em" de cada item ativo a partir do último evento daquele tipo.
 * Vale o que vier primeiro: km ou tempo. Sem evento registrado, o item fica "sem registro".
 */
export function calcularPlano(
  plano: ItemPlano[],
  eventos: EventoRegra[],
  kmAtual: number | null,
  hoje: string = hojeISO(),
): SituacaoItemPlano[] {
  const linhas = plano
    .filter((item) => item.ativo)
    .map((item): SituacaoItemPlano => {
      const ultimo = ultimoEventoDosTipos(eventos, item.tipos);
      if (!ultimo) {
        return {
          item,
          ultimaData: null,
          ultimoKm: null,
          proximaData: null,
          proximoKm: null,
          diasRestantes: null,
          kmRestantes: null,
          situacao: "sem_dados",
          texto: "Registre a última vez para calcular a próxima",
        };
      }
      const ultimoKm = num(ultimo.km);
      const proximoKm = item.intervaloKm !== null && ultimoKm !== null ? ultimoKm + item.intervaloKm : null;
      const proximaData = item.intervaloMeses !== null ? somarMeses(ultimo.data, item.intervaloMeses) : null;
      const kmRestantes = proximoKm !== null && kmAtual !== null ? proximoKm - kmAtual : null;
      const dias = proximaData !== null ? diasEntre(hoje, proximaData) : null;
      const situacao = piorSituacao(situacaoPorKm(kmRestantes), situacaoPorDias(dias));

      const partes: string[] = [];
      if (kmRestantes !== null) {
        partes.push(kmRestantes > 0 ? `faltam ${milhar(kmRestantes)} km` : kmRestantes === 0 ? "chegou no km" : `passou ${milhar(-kmRestantes)} km`);
      } else if (proximoKm !== null) {
        partes.push(`aos ${milhar(proximoKm)} km`);
      }
      if (dias !== null) partes.push(textoDias(dias));
      let texto = partes.join(" ou ");
      if (!texto) {
        texto = item.intervaloKm !== null
          ? "Informe o km no último registro para calcular a próxima"
          : "Defina um intervalo em km ou em meses";
      }
      return {
        item,
        ultimaData: ultimo.data,
        ultimoKm,
        proximaData,
        proximoKm,
        diasRestantes: dias,
        kmRestantes,
        situacao,
        texto: texto.charAt(0).toUpperCase() + texto.slice(1),
      };
    });
  return linhas.sort((a, b) => ORDEM_SITUACAO[a.situacao] - ORDEM_SITUACAO[b.situacao]);
}

// ---------------------------------------------------------------------------
// Vencimentos: IPVA, licenciamento e seguro
// ---------------------------------------------------------------------------

export interface VeiculoVencimentos {
  data_vencimento_ipva?: string | null;
  data_vencimento_licenciamento?: string | null;
  data_vencimento_seguro?: string | null;
}

export interface Vencimento {
  chave: "ipva" | "licenciamento" | "seguro";
  label: string;
  data: string | null;
  dias: number | null;
  situacao: Situacao;
  texto: string;
}

export function vencimentosDoVeiculo(v: VeiculoVencimentos, hoje: string = hojeISO()): Vencimento[] {
  const itens: { chave: Vencimento["chave"]; label: string; data: string | null | undefined }[] = [
    { chave: "ipva", label: "IPVA", data: v.data_vencimento_ipva },
    { chave: "licenciamento", label: "Licenciamento", data: v.data_vencimento_licenciamento },
    { chave: "seguro", label: "Seguro", data: v.data_vencimento_seguro },
  ];
  return itens.map((i) => {
    const data = i.data ? i.data.slice(0, 10) : null;
    const dias = data ? diasEntre(hoje, data) : null;
    const texto = dias === null ? "Sem data cadastrada" : textoDias(dias);
    return {
      chave: i.chave,
      label: i.label,
      data,
      dias,
      situacao: situacaoPorDias(dias) ?? "sem_dados",
      texto: texto.charAt(0).toUpperCase() + texto.slice(1),
    };
  });
}

// ---------------------------------------------------------------------------
// Abastecimento: consumo entre tanques cheios e custo por km
// ---------------------------------------------------------------------------

export interface TrechoConsumo {
  /** Abastecimento de tanque cheio que fecha o trecho. */
  eventoId: string;
  data: string;
  distancia: number;
  litros: number;
  custo: number;
  kmPorLitro: number;
  custoPorKm: number;
}

export interface ResumoConsumo {
  trechos: TrechoConsumo[];
  /** Média ponderada: km rodados dividido pelos litros de todos os trechos fechados. */
  kmPorLitro: number | null;
  custoPorKm: number | null;
  kmRodados: number;
  litros: number;
  custo: number;
}

/**
 * Consumo pelo método de tanque cheio a tanque cheio: os litros de todos os abastecimentos
 * depois de um tanque cheio até o próximo tanque cheio, divididos pela distância entre os dois.
 * Abastecimento parcial entra na soma e não fecha trecho. Abastecimento sem km ou sem litros
 * quebra a sequência (o trecho é descartado e a conta recomeça no próximo tanque cheio).
 */
export function calcularConsumo(eventos: EventoRegra[]): ResumoConsumo {
  const abastecimentos = eventos
    .filter((e) => e.tipo === "abastecimento")
    .slice()
    .sort((a, b) => (a.data === b.data ? (num(a.km) ?? 0) - (num(b.km) ?? 0) : a.data < b.data ? -1 : 1));

  const trechos: TrechoConsumo[] = [];
  let kmInicio: number | null = null;
  let litrosAcumulados = 0;
  let custoAcumulado = 0;
  let kmAnterior: number | null = null;

  for (const a of abastecimentos) {
    const km = num(a.km);
    const litros = num(a.litros);
    const custo = num(a.custo) ?? 0;
    const valido = km !== null && litros !== null && litros > 0 && (kmAnterior === null || km >= kmAnterior);
    if (!valido) {
      // Falta informação: não dá para confiar no trecho em aberto.
      kmInicio = null;
      litrosAcumulados = 0;
      custoAcumulado = 0;
      kmAnterior = km !== null ? km : kmAnterior;
      continue;
    }
    kmAnterior = km;
    if (kmInicio !== null) {
      litrosAcumulados += litros as number;
      custoAcumulado += custo;
    }
    if (a.tanque_cheio) {
      if (kmInicio !== null) {
        const distancia = (km as number) - kmInicio;
        if (distancia > 0 && litrosAcumulados > 0) {
          trechos.push({
            eventoId: a.id,
            data: a.data,
            distancia,
            litros: litrosAcumulados,
            custo: custoAcumulado,
            kmPorLitro: distancia / litrosAcumulados,
            custoPorKm: custoAcumulado / distancia,
          });
        }
      }
      kmInicio = km;
      litrosAcumulados = 0;
      custoAcumulado = 0;
    }
  }

  const kmRodados = trechos.reduce((s, t) => s + t.distancia, 0);
  const litros = trechos.reduce((s, t) => s + t.litros, 0);
  const custo = trechos.reduce((s, t) => s + t.custo, 0);
  return {
    trechos,
    kmPorLitro: litros > 0 ? kmRodados / litros : null,
    custoPorKm: kmRodados > 0 ? custo / kmRodados : null,
    kmRodados,
    litros,
    custo,
  };
}

/** Preço por litro a partir do total e dos litros (2 casas a mais para não perder centavo). */
export function precoPorLitro(valorTotal: number | null, litros: number | null): number | null {
  if (valorTotal === null || litros === null || litros <= 0) return null;
  return Math.round((valorTotal / litros) * 1000) / 1000;
}

export interface ResumoAbastecimentoMes {
  mes: string;
  quantidade: number;
  litros: number;
  custo: number;
  precoMedioLitro: number | null;
  /** Média dos trechos fechados no mês (tanque cheio a tanque cheio). */
  kmPorLitro: number | null;
  custoPorKm: number | null;
}

export function resumoAbastecimentoMes(eventos: EventoRegra[], mes: string = mesDe(hojeISO())): ResumoAbastecimentoMes {
  const doMes = eventos.filter((e) => e.tipo === "abastecimento" && mesDe(e.data) === mes);
  const litros = doMes.reduce((s, e) => s + (num(e.litros) ?? 0), 0);
  const custo = doMes.reduce((s, e) => s + (num(e.custo) ?? 0), 0);
  const trechos = calcularConsumo(eventos).trechos.filter((t) => mesDe(t.data) === mes);
  const km = trechos.reduce((s, t) => s + t.distancia, 0);
  const litrosTrechos = trechos.reduce((s, t) => s + t.litros, 0);
  const custoTrechos = trechos.reduce((s, t) => s + t.custo, 0);
  return {
    mes,
    quantidade: doMes.length,
    litros,
    custo,
    precoMedioLitro: litros > 0 ? custo / litros : null,
    kmPorLitro: litrosTrechos > 0 ? km / litrosTrechos : null,
    custoPorKm: km > 0 ? custoTrechos / km : null,
  };
}

// ---------------------------------------------------------------------------
// Custo total do veículo: por mês, por tipo e por km
// ---------------------------------------------------------------------------

export interface CustoMes {
  mes: string;
  total: number;
  combustivel: number;
  manutencao: number;
  seguro_impostos: number;
  outros: number;
}

export interface ResumoCustos {
  total: number;
  porCategoria: Record<CategoriaCusto, number>;
  /** Do mês mais recente para o mais antigo. */
  porMes: CustoMes[];
  /** Diferença entre o maior e o menor km dos eventos considerados. */
  kmRodados: number | null;
  custoPorKm: number | null;
}

/**
 * Soma os custos dos eventos. `desde` (AAAA-MM-DD) limita o período.
 * Custo por km = total do período dividido pelos km rodados no período
 * (maior km menos menor km dos registros). Com menos de dois km registrados, fica vazio.
 */
export function custosDoVeiculo(eventos: EventoRegra[], desde?: string | null): ResumoCustos {
  const lista = desde ? eventos.filter((e) => e.data >= desde) : eventos;
  const porCategoria: Record<CategoriaCusto, number> = { combustivel: 0, manutencao: 0, seguro_impostos: 0, outros: 0 };
  const meses = new Map<string, CustoMes>();
  let total = 0;
  let menorKm: number | null = null;
  let maiorKm: number | null = null;

  for (const e of lista) {
    const km = num(e.km);
    if (km !== null) {
      if (menorKm === null || km < menorKm) menorKm = km;
      if (maiorKm === null || km > maiorKm) maiorKm = km;
    }
    const custo = num(e.custo);
    if (custo === null || custo <= 0) continue;
    const categoria = categoriaDoTipo(e.tipo);
    const mes = mesDe(e.data);
    let linha = meses.get(mes);
    if (!linha) {
      linha = { mes, total: 0, combustivel: 0, manutencao: 0, seguro_impostos: 0, outros: 0 };
      meses.set(mes, linha);
    }
    linha[categoria] += custo;
    linha.total += custo;
    porCategoria[categoria] += custo;
    total += custo;
  }

  const kmRodados = menorKm !== null && maiorKm !== null && maiorKm > menorKm ? maiorKm - menorKm : null;
  return {
    total,
    porCategoria,
    porMes: Array.from(meses.values()).sort((a, b) => (a.mes < b.mes ? 1 : -1)),
    kmRodados,
    custoPorKm: kmRodados !== null && total > 0 ? total / kmRodados : null,
  };
}

// ---------------------------------------------------------------------------
// Orçamentos: comparar lado a lado
// ---------------------------------------------------------------------------

export type StatusOrcamento = "pendente" | "aprovado" | "recusado";

export interface OrcamentoRegra {
  id: string;
  veiculo_id: string;
  tipo: string;
  fornecedor: string;
  valor: number;
  data: string;
  validade: string | null;
  descricao: string | null;
  status: StatusOrcamento;
  evento_id: string | null;
}

export interface OrcamentoComparado {
  orcamento: OrcamentoRegra;
  /** Quanto custa a mais que o menor do grupo (0 no menor). */
  diferenca: number;
  menor: boolean;
  /** Validade já passou. */
  vencido: boolean;
}

export interface GrupoOrcamentos {
  tipo: string;
  label: string;
  itens: OrcamentoComparado[];
  menorValor: number;
  maiorValor: number;
  /** Diferença entre o mais caro e o mais barato. */
  economia: number;
}

/** Agrupa os orçamentos pendentes pelo tipo de serviço, do mais barato para o mais caro. */
export function compararOrcamentos(orcamentos: OrcamentoRegra[], hoje: string = hojeISO()): GrupoOrcamentos[] {
  const grupos = new Map<string, OrcamentoRegra[]>();
  for (const o of orcamentos) {
    if (o.status !== "pendente") continue;
    const lista = grupos.get(o.tipo) ?? [];
    lista.push(o);
    grupos.set(o.tipo, lista);
  }
  const saida: GrupoOrcamentos[] = [];
  grupos.forEach((lista, tipo) => {
    const ordenados = lista.slice().sort((a, b) => Number(a.valor) - Number(b.valor));
    const primeiro = ordenados[0];
    const ultimo = ordenados[ordenados.length - 1];
    if (!primeiro || !ultimo) return;
    const menorValor = Number(primeiro.valor);
    const maiorValor = Number(ultimo.valor);
    saida.push({
      tipo,
      label: labelTipoEvento(tipo),
      itens: ordenados.map((o, i) => ({
        orcamento: o,
        diferenca: Number(o.valor) - menorValor,
        menor: i === 0,
        vencido: !!o.validade && diasEntre(hoje, o.validade) < 0,
      })),
      menorValor,
      maiorValor,
      economia: maiorValor - menorValor,
    });
  });
  return saida.sort((a, b) => a.label.localeCompare(b.label));
}

// ---------------------------------------------------------------------------
// Linha do tempo única
// ---------------------------------------------------------------------------

export type FiltroLinhaTempo = "todos" | "manutencao" | "abastecimento" | "documento" | "orcamento" | "outros";

export const FILTROS_LINHA_TEMPO: { value: FiltroLinhaTempo; label: string }[] = [
  { value: "todos", label: "Tudo" },
  { value: "manutencao", label: "Manutenções" },
  { value: "abastecimento", label: "Abastecimentos" },
  { value: "orcamento", label: "Orçamentos" },
  { value: "documento", label: "Documentos" },
  { value: "outros", label: "Seguro, impostos e outros" },
];

export interface DocumentoRegra {
  id: string;
  nome: string;
  tipo?: string | null;
  evento_id?: string | null;
  orcamento_id?: string | null;
  created_at?: string | null;
}

export interface ItemLinhaTempo {
  /** Único na lista: "evento:<id>", "orcamento:<id>" ou "documento:<id>". */
  chave: string;
  grupo: Exclude<FiltroLinhaTempo, "todos">;
  origem: "evento" | "orcamento" | "documento";
  id: string;
  data: string;
  titulo: string;
  detalhe: string;
  valor: number | null;
  km: number | null;
}

function decimal(n: number, casas: number): string {
  return n.toFixed(casas).replace(".", ",");
}

/**
 * Junta manutenções, abastecimentos, orçamentos e documentos soltos em uma lista só, do mais novo para o mais antigo.
 * Documento preso a um evento ou a um orçamento aparece dentro dele, não como linha própria.
 */
export function linhaDoTempo(
  eventos: EventoRegra[],
  orcamentos: OrcamentoRegra[],
  documentos: DocumentoRegra[],
  filtro: FiltroLinhaTempo = "todos",
): ItemLinhaTempo[] {
  const itens: ItemLinhaTempo[] = [];

  for (const e of eventos) {
    const categoria = categoriaDoTipo(e.tipo);
    const grupo: ItemLinhaTempo["grupo"] =
      categoria === "combustivel" ? "abastecimento" : categoria === "manutencao" ? "manutencao" : "outros";
    const partes: string[] = [];
    if (e.tipo === "abastecimento") {
      const litros = num(e.litros);
      if (litros !== null) partes.push(`${decimal(litros, 2)} L`);
      const preco = num(e.preco_litro);
      if (preco !== null) partes.push(`R$ ${decimal(preco, 3)} por litro`);
      partes.push(e.tanque_cheio ? "tanque cheio" : "parcial");
      if (e.posto) partes.push(e.posto);
    }
    if (e.tipo === "multa") {
      const pontos = num(e.pontos);
      if (pontos !== null) partes.push(`${pontos} ${pontos === 1 ? "ponto" : "pontos"}`);
      if (e.data_prazo) partes.push(`prazo ${e.data_prazo.slice(8, 10)}/${e.data_prazo.slice(5, 7)}/${e.data_prazo.slice(0, 4)}`);
    }
    if (e.descricao) partes.push(e.descricao);
    itens.push({
      chave: `evento:${e.id}`,
      grupo,
      origem: "evento",
      id: e.id,
      data: e.data,
      titulo: labelTipoEvento(e.tipo),
      detalhe: partes.join(" · "),
      valor: num(e.custo),
      km: num(e.km),
    });
  }

  for (const o of orcamentos) {
    const status = o.status === "aprovado" ? "aprovado" : o.status === "recusado" ? "recusado" : "aguardando decisão";
    itens.push({
      chave: `orcamento:${o.id}`,
      grupo: "orcamento",
      origem: "orcamento",
      id: o.id,
      data: o.data,
      titulo: `Orçamento de ${labelTipoEvento(o.tipo).toLowerCase()}`,
      detalhe: [o.fornecedor, status, o.descricao].filter(Boolean).join(" · "),
      valor: num(o.valor),
      km: null,
    });
  }

  for (const d of documentos) {
    if (d.evento_id || d.orcamento_id) continue;
    itens.push({
      chave: `documento:${d.id}`,
      grupo: "documento",
      origem: "documento",
      id: d.id,
      data: (d.created_at ?? "").slice(0, 10),
      titulo: d.nome,
      detalhe: "Documento",
      valor: null,
      km: null,
    });
  }

  const filtrados = filtro === "todos" ? itens : itens.filter((i) => i.grupo === filtro);
  return filtrados.sort((a, b) => (a.data === b.data ? (a.chave < b.chave ? 1 : -1) : a.data < b.data ? 1 : -1));
}

// ---------------------------------------------------------------------------
// Multas com prazo e avisos do veículo (o que vence e quando)
// ---------------------------------------------------------------------------

export type TipoAvisoVeiculo =
  | "veiculo_manutencao"
  | "veiculo_ipva"
  | "veiculo_licenciamento"
  | "veiculo_seguro"
  | "veiculo_multa_prazo"
  | "veiculo_orcamento_validade";

export interface AvisoVeiculo {
  tipo: TipoAvisoVeiculo;
  /** Estável enquanto o motivo do aviso for o mesmo; serve para "já li". */
  chave: string;
  urgencia: "critica" | "atencao";
  mensagem: string;
  /** Data em que vence (quando o aviso é por data). */
  data: string | null;
}

/**
 * Tudo que merece aviso neste veículo hoje: manutenção perto ou vencida, IPVA, licenciamento,
 * seguro, multa com prazo chegando e orçamento pendente com validade acabando.
 * A rotina de avisos pode chamar esta função e usar `chave` para não repetir.
 */
export function avisosDoVeiculo(
  veiculo: VeiculoVencimentos & { id: string },
  situacoesPlano: SituacaoItemPlano[],
  eventos: EventoRegra[],
  orcamentos: OrcamentoRegra[],
  hoje: string = hojeISO(),
): AvisoVeiculo[] {
  const avisos: AvisoVeiculo[] = [];

  for (const s of situacoesPlano) {
    if (s.situacao !== "perto" && s.situacao !== "vencida") continue;
    avisos.push({
      tipo: "veiculo_manutencao",
      chave: `veiculo:${veiculo.id}:manutencao:${s.item.chave}:${s.ultimaData ?? ""}:${s.situacao}`,
      urgencia: s.situacao === "vencida" ? "critica" : "atencao",
      mensagem: `${s.item.label}: ${s.texto.charAt(0).toLowerCase()}${s.texto.slice(1)}`,
      data: s.proximaData,
    });
  }

  for (const v of vencimentosDoVeiculo(veiculo, hoje)) {
    if (v.situacao !== "perto" && v.situacao !== "vencida") continue;
    avisos.push({
      tipo: `veiculo_${v.chave}` as TipoAvisoVeiculo,
      chave: `veiculo:${veiculo.id}:${v.chave}:${v.data ?? ""}`,
      urgencia: v.situacao === "vencida" || (v.dias !== null && v.dias <= 15) ? "critica" : "atencao",
      mensagem: `${v.label} ${v.texto.charAt(0).toLowerCase()}${v.texto.slice(1)}`,
      data: v.data,
    });
  }

  for (const e of eventos) {
    if (e.tipo !== "multa" || !e.data_prazo) continue;
    const dias = diasEntre(hoje, e.data_prazo);
    // Multa com prazo já passado há mais de 60 dias sai da lista para não virar ruído.
    if (dias > LIMIAR_PERTO_DIAS || dias < -60) continue;
    avisos.push({
      tipo: "veiculo_multa_prazo",
      chave: `veiculo:${veiculo.id}:multa:${e.id}:${e.data_prazo}`,
      urgencia: dias <= 7 ? "critica" : "atencao",
      mensagem: `Multa: prazo ${textoDias(dias)}`,
      data: e.data_prazo,
    });
  }

  for (const o of orcamentos) {
    if (o.status !== "pendente" || !o.validade) continue;
    const dias = diasEntre(hoje, o.validade);
    if (dias > 7 || dias < 0) continue;
    avisos.push({
      tipo: "veiculo_orcamento_validade",
      chave: `veiculo:${veiculo.id}:orcamento:${o.id}:${o.validade}`,
      urgencia: "atencao",
      mensagem: `Orçamento de ${o.fornecedor} ${textoDias(dias)}`,
      data: o.validade,
    });
  }

  return avisos.sort((a, b) => (a.urgencia === b.urgencia ? 0 : a.urgencia === "critica" ? -1 : 1));
}

/** Soma de pontos de multas nos últimos 12 meses (a contagem oficial é do Detran; isto é só um apoio). */
export function pontosUltimos12Meses(eventos: EventoRegra[], hoje: string = hojeISO()): number {
  const desde = somarMeses(hoje, -12);
  return eventos
    .filter((e) => e.tipo === "multa" && e.data >= desde)
    .reduce((s, e) => s + (num(e.pontos) ?? 0), 0);
}
