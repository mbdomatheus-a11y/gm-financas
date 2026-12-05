// CALENDÁRIO DA FAMÍLIA (05/12/2026, Control Tudo). Regras puras, sem imports.
// CÓPIA IDÊNTICA em gm-financas/src/lib/datas-familia.ts (site) e controlall/src/lib/datas-familia.ts (app).
// Datas sempre em texto "AAAA-MM-DD" (sem fuso): a conta de dias usa UTC para não escorregar no horário de verão.

export type TipoDataFamilia = 'aniversario' | 'comemorativa' | 'compromisso' | 'escola' | 'saude' | 'viagem' | 'outro';

export const TIPOS_DATA_FAMILIA: { id: TipoDataFamilia; rotulo: string }[] = [
  { id: 'aniversario', rotulo: 'Aniversário' },
  { id: 'comemorativa', rotulo: 'Data comemorativa' },
  { id: 'compromisso', rotulo: 'Compromisso' },
  { id: 'escola', rotulo: 'Escola' },
  { id: 'saude', rotulo: 'Saúde' },
  { id: 'viagem', rotulo: 'Viagem' },
  { id: 'outro', rotulo: 'Outro' },
];

export type DataFamilia = {
  id: string;
  titulo: string;
  tipo: TipoDataFamilia;
  data: string;
  hora: string | null;
  repete_anualmente: boolean;
  pessoas_ids: string[];
  local: string | null;
  observacao: string | null;
  lembretes_dias: number[];
};

export type PessoaDaCasa = { id: string; nome: string; nascimento: string | null };

export type CamadaId = 'familia' | 'contas' | 'pet' | 'veiculo';

export const CAMADAS: { id: CamadaId; rotulo: string }[] = [
  { id: 'familia', rotulo: 'Datas da família' },
  { id: 'contas', rotulo: 'Contas a vencer' },
  { id: 'pet', rotulo: 'Pet' },
  { id: 'veiculo', rotulo: 'Veículo' },
];

export const CAMADAS_PADRAO: CamadaId[] = ['familia', 'contas', 'pet', 'veiculo'];

/** Uma marcação no calendário, de qualquer camada. */
export type Ocorrencia = {
  /** Único por ocorrência (inclui o ano quando a data se repete). */
  id: string;
  camada: CamadaId;
  tipo: string;
  data: string;
  hora: string | null;
  titulo: string;
  detalhe: string | null;
  /** Idade que a pessoa faz (só aniversário com ano de nascimento conhecido). */
  idade: number | null;
  /** Id da linha de datas_familia (para editar). Nulo em aniversário automático e nas outras camadas. */
  dataFamiliaId: string | null;
  pessoasIds: string[];
  /** Aniversário que veio sozinho do cadastro da pessoa. */
  automatico: boolean;
  valor: number | null;
  lembretesDias: number[];
};

export const LEMBRETES_PADRAO: number[] = [7, 1, 0];
export const DIAS_PROXIMAS_DATAS = 30;

const dois = (n: number) => String(n).padStart(2, '0');

export function dataValida(iso: string | null | undefined): boolean {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const a = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  const d = Number(iso.slice(8, 10));
  return m >= 1 && m <= 12 && d >= 1 && d <= ultimoDiaDoMesDe(a, m);
}

export function ehBissexto(ano: number): boolean {
  return (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
}

export function ultimoDiaDoMesDe(ano: number, mes: number): number {
  if (mes === 2) return ehBissexto(ano) ? 29 : 28;
  return [4, 6, 9, 11].includes(mes) ? 30 : 31;
}

/** Número de dias desde 01/01/1970 (UTC). */
function numeroDoDia(iso: string): number {
  return Math.round(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000);
}

export function somarDias(iso: string, dias: number): string {
  const dt = new Date((numeroDoDia(iso) + dias) * 86_400_000);
  return `${dt.getUTCFullYear()}-${dois(dt.getUTCMonth() + 1)}-${dois(dt.getUTCDate())}`;
}

/** Dias de hoje até a data (negativo se já passou). */
export function diasRestantes(dataISO: string, hojeISO: string): number {
  return numeroDoDia(dataISO) - numeroDoDia(hojeISO);
}

export function textoDiasRestantes(dias: number): string {
  if (dias === 0) return 'Hoje';
  if (dias === 1) return 'Amanhã';
  if (dias === -1) return 'Ontem';
  if (dias < 0) return `Há ${-dias} dias`;
  return `Em ${dias} dias`;
}

/**
 * A mesma data (dia e mês) em outro ano. 29 de fevereiro em ano que não é bissexto cai em 28 de fevereiro,
 * para a data nunca sumir nem pular para março.
 */
export function dataNoAno(dataISO: string, ano: number): string {
  const m = Number(dataISO.slice(5, 7));
  const d = Math.min(Number(dataISO.slice(8, 10)), ultimoDiaDoMesDe(ano, m));
  return `${String(ano).padStart(4, '0')}-${dois(m)}-${dois(d)}`;
}

/** Próxima vez que a data anual acontece, contando hoje. Nunca antes da data original. */
export function proximaOcorrenciaAnual(dataISO: string, hojeISO: string): string {
  if (dataISO >= hojeISO) return dataISO;
  const ano = Number(hojeISO.slice(0, 4));
  const esteAno = dataNoAno(dataISO, ano);
  return esteAno >= hojeISO ? esteAno : dataNoAno(dataISO, ano + 1);
}

/** Anos completos na data de referência (idade). Nulo se a referência for antes do nascimento. */
export function idadeEm(nascimentoISO: string, referenciaISO: string): number | null {
  if (!dataValida(nascimentoISO) || !dataValida(referenciaISO) || referenciaISO < nascimentoISO) return null;
  const anoRef = Number(referenciaISO.slice(0, 4));
  let idade = anoRef - Number(nascimentoISO.slice(0, 4));
  if (referenciaISO < dataNoAno(nascimentoISO, anoRef)) idade -= 1;
  return idade;
}

/** Antecedências válidas: inteiros de 0 a 365, sem repetir, da maior para a menor, no máximo 6. */
export function normalizarLembretes(lista: unknown): number[] {
  if (!Array.isArray(lista)) return [...LEMBRETES_PADRAO];
  const ok = lista.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n >= 0 && n <= 365);
  return Array.from(new Set(ok)).sort((a, b) => b - a).slice(0, 6);
}

/** Lê "7, 1, 0" digitado na tela. Nulo se tiver algo que não é número de 0 a 365. */
export function lerLembretes(texto: string): number[] | null {
  const partes = texto.split(/[,;\s]+/).filter(Boolean);
  const nums = partes.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 365)) return null;
  return normalizarLembretes(nums);
}

export function textoAntecedencia(dias: number): string {
  if (dias === 0) return 'no dia';
  if (dias === 1) return '1 dia antes';
  if (dias === 7) return '1 semana antes';
  return `${dias} dias antes`;
}

/** Dias em que o lembrete de uma ocorrência deve sair, do mais antigo para o mais novo. */
export function datasLembrete(dataISO: string, antecedencias: number[]): { data: string; diasAntes: number }[] {
  return normalizarLembretes(antecedencias).map((n) => ({ data: somarDias(dataISO, -n), diasAntes: n }));
}

export function horaValida(hora: string | null | undefined): boolean {
  if (!hora) return true;
  const m = /^(\d{2}):(\d{2})$/.exec(hora);
  return !!m && Number(m[1]) <= 23 && Number(m[2]) <= 59;
}

/** Hora do banco ("08:30:00") para a tela ("08:30"). */
export function horaCurta(hora: string | null | undefined): string | null {
  return hora ? String(hora).slice(0, 5) : null;
}

/** Máscara de hora enquanto digita: 0830 vira 08:30. */
export function mascaraHora(texto: string): string {
  const n = texto.replace(/\D/g, '').slice(0, 4);
  return n.length <= 2 ? n : `${n.slice(0, 2)}:${n.slice(2)}`;
}

export type EntradaDataFamilia = Omit<DataFamilia, 'id'> & { id?: string | undefined };

/** Mensagem do primeiro problema do cadastro, ou nulo se estiver tudo certo. */
export function validarDataFamilia(e: EntradaDataFamilia): string | null {
  if (!e.titulo.trim()) return 'Dê um nome para a data.';
  if (e.titulo.trim().length > 120) return 'O nome pode ter até 120 letras.';
  if (!TIPOS_DATA_FAMILIA.some((t) => t.id === e.tipo)) return 'Escolha o tipo da data.';
  if (!dataValida(e.data)) return 'Informe uma data válida.';
  if (!horaValida(e.hora)) return 'Informe a hora no formato 08:30.';
  return null;
}

export function primeiroDiaDoMes(mes: string): string {
  return `${mes}-01`;
}

export function ultimoDiaDoMes(mes: string): string {
  return `${mes}-${dois(ultimoDiaDoMesDe(Number(mes.slice(0, 4)), Number(mes.slice(5, 7))))}`;
}

/** Datas (AAAA-MM-DD) em que uma data anual cai dentro do intervalo, nunca antes da data original. */
export function ocorrenciasAnuaisNoIntervalo(dataISO: string, inicio: string, fim: string): string[] {
  const out: string[] = [];
  if (!dataValida(dataISO) || fim < inicio) return out;
  const anoIni = Math.max(Number(inicio.slice(0, 4)), Number(dataISO.slice(0, 4)));
  for (let ano = anoIni; ano <= Number(fim.slice(0, 4)); ano++) {
    const d = dataNoAno(dataISO, ano);
    if (d >= inicio && d <= fim && d >= dataISO) out.push(d);
  }
  return out;
}

function mesmoDiaEMes(a: string, b: string): boolean {
  return a.slice(5, 10) === b.slice(5, 10);
}

/**
 * Marcações da camada "Datas da família" no intervalo: datas cadastradas (as anuais em todos os anos)
 * e o aniversário de cada pessoa da casa que tem nascimento, com a idade que ela faz.
 * Se já existe uma data do tipo aniversário, anual, ligada à pessoa e no mesmo dia, o automático não repete.
 */
export function ocorrenciasFamilia(datas: DataFamilia[], pessoas: PessoaDaCasa[], inicio: string, fim: string): Ocorrencia[] {
  const out: Ocorrencia[] = [];
  const nomes = new Map(pessoas.map((p) => [p.id, p.nome]));
  for (const d of datas) {
    if (!dataValida(d.data)) continue;
    const dias = d.repete_anualmente ? ocorrenciasAnuaisNoIntervalo(d.data, inicio, fim) : d.data >= inicio && d.data <= fim ? [d.data] : [];
    const quem = (d.pessoas_ids ?? []).map((id) => nomes.get(id)).filter(Boolean) as string[];
    for (const dia of dias) {
      // Aniversário cadastrado à mão: a idade vem do nascimento da pessoa ligada, se houver uma só.
      let idade: number | null = null;
      if (d.tipo === 'aniversario' && (d.pessoas_ids ?? []).length === 1) {
        const p = pessoas.find((x) => x.id === d.pessoas_ids[0]);
        if (p?.nascimento) idade = idadeEm(p.nascimento, dia);
      }
      const partes = [idade != null && idade > 0 ? `Faz ${idade} ${idade === 1 ? 'ano' : 'anos'}` : null, quem.length ? quem.join(', ') : null, d.local || null].filter(Boolean);
      out.push({
        id: `familia:${d.id}:${dia}`,
        camada: 'familia',
        tipo: d.tipo,
        data: dia,
        hora: horaCurta(d.hora),
        titulo: d.titulo,
        detalhe: partes.length ? partes.join(' · ') : null,
        idade: idade != null && idade > 0 ? idade : null,
        dataFamiliaId: d.id,
        pessoasIds: d.pessoas_ids ?? [],
        automatico: false,
        valor: null,
        lembretesDias: normalizarLembretes(d.lembretes_dias),
      });
    }
  }
  for (const p of pessoas) {
    if (!p.nascimento || !dataValida(p.nascimento)) continue;
    const jaTem = datas.some(
      (d) => d.tipo === 'aniversario' && d.repete_anualmente && (d.pessoas_ids ?? []).includes(p.id) && mesmoDiaEMes(d.data, p.nascimento!),
    );
    if (jaTem) continue;
    for (const dia of ocorrenciasAnuaisNoIntervalo(p.nascimento, inicio, fim)) {
      const idade = idadeEm(p.nascimento, dia);
      if (idade == null || idade < 1) continue;
      out.push({
        id: `aniversario:${p.id}:${dia}`,
        camada: 'familia',
        tipo: 'aniversario',
        data: dia,
        hora: null,
        titulo: `Aniversário de ${p.nome}`,
        detalhe: `Faz ${idade} ${idade === 1 ? 'ano' : 'anos'}`,
        idade,
        dataFamiliaId: null,
        pessoasIds: [p.id],
        automatico: true,
        valor: null,
        lembretesDias: [...LEMBRETES_PADRAO],
      });
    }
  }
  return out;
}

export type VacinaPet = { id: string; pet_id: string; nome: string | null; proxima_dose_em: string | null };
export type AnimalPet = { id: string; nome: string | null };

/** Camada Pet: próxima dose de cada vacina (só leitura de pet_vacinas e pet_animais). */
export function ocorrenciasPet(vacinas: VacinaPet[], animais: AnimalPet[], inicio: string, fim: string): Ocorrencia[] {
  const nomes = new Map(animais.map((a) => [a.id, a.nome || 'Pet']));
  const out: Ocorrencia[] = [];
  for (const v of vacinas) {
    const dia = (v.proxima_dose_em ?? '').slice(0, 10);
    if (!dataValida(dia) || dia < inicio || dia > fim) continue;
    out.push({
      id: `pet:${v.id}`,
      camada: 'pet',
      tipo: 'vacina',
      data: dia,
      hora: null,
      titulo: `Vacina de ${nomes.get(v.pet_id) ?? 'Pet'}`,
      detalhe: v.nome ? `Próxima dose: ${v.nome}` : 'Próxima dose',
      idade: null,
      dataFamiliaId: null,
      pessoasIds: [],
      automatico: false,
      valor: null,
      lembretesDias: [],
    });
  }
  return out;
}

export type VeiculoDatas = {
  id: string;
  nome: string | null;
  data_proxima_troca_oleo: string | null;
  data_vencimento_ipva: string | null;
  data_vencimento_seguro: string | null;
};

/** Camada Veículo: troca de óleo, IPVA e seguro (só leitura de veiculos). */
export function ocorrenciasVeiculo(veiculos: VeiculoDatas[], inicio: string, fim: string): Ocorrencia[] {
  const out: Ocorrencia[] = [];
  const campos: { campo: 'data_proxima_troca_oleo' | 'data_vencimento_ipva' | 'data_vencimento_seguro'; tipo: string; rotulo: string }[] = [
    { campo: 'data_proxima_troca_oleo', tipo: 'oleo', rotulo: 'Troca de óleo' },
    { campo: 'data_vencimento_ipva', tipo: 'ipva', rotulo: 'Vencimento do IPVA' },
    { campo: 'data_vencimento_seguro', tipo: 'seguro', rotulo: 'Vencimento do seguro' },
  ];
  for (const v of veiculos) {
    for (const c of campos) {
      const dia = (v[c.campo] ?? '').slice(0, 10);
      if (!dataValida(dia) || dia < inicio || dia > fim) continue;
      out.push({
        id: `veiculo:${v.id}:${c.tipo}`,
        camada: 'veiculo',
        tipo: c.tipo,
        data: dia,
        hora: null,
        titulo: c.rotulo,
        detalhe: v.nome || 'Veículo',
        idade: null,
        dataFamiliaId: null,
        pessoasIds: [],
        automatico: false,
        valor: null,
        lembretesDias: [],
      });
    }
  }
  return out;
}

export type ContaAVencer = { id: string; data: string; titulo: string; valor?: number | null | undefined; detalhe?: string | null | undefined };

/** Camada Contas a vencer: o que o calendário financeiro já calcula, só reaproveitado aqui. */
export function ocorrenciasContas(contas: ContaAVencer[], inicio: string, fim: string): Ocorrencia[] {
  const out: Ocorrencia[] = [];
  for (const c of contas) {
    const dia = (c.data ?? '').slice(0, 10);
    if (!dataValida(dia) || dia < inicio || dia > fim) continue;
    out.push({
      id: `contas:${c.id}`,
      camada: 'contas',
      tipo: 'conta',
      data: dia,
      hora: null,
      titulo: c.titulo,
      detalhe: c.detalhe ?? null,
      idade: null,
      dataFamiliaId: null,
      pessoasIds: [],
      automatico: false,
      valor: c.valor ?? null,
      lembretesDias: [],
    });
  }
  return out;
}

/** Ordena por dia, depois por hora (sem hora vem primeiro) e por nome. */
export function ordenarOcorrencias(lista: Ocorrencia[]): Ocorrencia[] {
  return [...lista].sort(
    (a, b) => a.data.localeCompare(b.data) || (a.hora ?? '').localeCompare(b.hora ?? '') || a.titulo.localeCompare(b.titulo),
  );
}

export function filtrarCamadas(lista: Ocorrencia[], ativas: CamadaId[]): Ocorrencia[] {
  return lista.filter((o) => ativas.includes(o.camada));
}

export function agruparPorDia(lista: Ocorrencia[]): Map<string, Ocorrencia[]> {
  const m = new Map<string, Ocorrencia[]>();
  for (const o of ordenarOcorrencias(lista)) {
    if (!m.has(o.data)) m.set(o.data, []);
    m.get(o.data)!.push(o);
  }
  return m;
}

/** Intervalo da lista "Próximas datas": de hoje até 30 dias à frente. */
export function intervaloProximas(hojeISO: string, dias: number = DIAS_PROXIMAS_DATAS): { inicio: string; fim: string } {
  return { inicio: hojeISO, fim: somarDias(hojeISO, dias) };
}

/** Meses (AAAA-MM) que o intervalo toca, para pedir as contas a vencer de cada um. */
export function mesesDoIntervalo(inicio: string, fim: string): string[] {
  const out: string[] = [];
  let a = Number(inicio.slice(0, 4));
  let m = Number(inicio.slice(5, 7));
  const ultimo = fim.slice(0, 7);
  for (let i = 0; i < 240; i++) {
    const chave = `${String(a).padStart(4, '0')}-${dois(m)}`;
    if (chave > ultimo) break;
    out.push(chave);
    m += 1;
    if (m > 12) {
      m = 1;
      a += 1;
    }
  }
  return out;
}

export type LembreteDoDia = { ocorrencia: Ocorrencia; diasAntes: number };

/**
 * Lembretes que caem hoje: cada ocorrência futura cujo aviso (data menos a antecedência) é hoje.
 * Serve para a tela e para a rotina de avisos montar UM resumo por dia, em vez de um aviso por data.
 */
export function lembretesDeHoje(ocorrencias: Ocorrencia[], hojeISO: string): LembreteDoDia[] {
  const out: LembreteDoDia[] = [];
  for (const o of ordenarOcorrencias(ocorrencias)) {
    const falta = diasRestantes(o.data, hojeISO);
    if (falta < 0) continue;
    if (o.lembretesDias.includes(falta)) out.push({ ocorrencia: o, diasAntes: falta });
  }
  return out;
}

/** Texto único do resumo do dia (um aviso só, mesmo com várias datas). */
export function resumoLembretes(lembretes: LembreteDoDia[]): string {
  if (lembretes.length === 0) return '';
  const partes = lembretes.map((l) => `${l.ocorrencia.titulo} (${textoDiasRestantes(l.diasAntes).toLowerCase()})`);
  return partes.length === 1 ? partes[0]! : `${partes.length} datas da família: ${partes.join('; ')}`;
}

/** Células da grade do mês, começando no domingo; nulo é espaço vazio. */
export function celulasDoMes(mes: string): (string | null)[] {
  const a = Number(mes.slice(0, 4));
  const m = Number(mes.slice(5, 7));
  const primeiro = new Date(Date.UTC(a, m - 1, 1)).getUTCDay();
  const arr: (string | null)[] = Array(primeiro).fill(null);
  for (let d = 1; d <= ultimoDiaDoMesDe(a, m); d++) arr.push(`${mes}-${dois(d)}`);
  while (arr.length % 7 !== 0) arr.push(null);
  return arr;
}

export function somarMeses(mes: string, delta: number): string {
  const total = Number(mes.slice(0, 4)) * 12 + (Number(mes.slice(5, 7)) - 1) + delta;
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${dois((total % 12) + 1)}`;
}
