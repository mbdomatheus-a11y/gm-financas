// VAQUINHA (05/12/2026): rateio de despesas entre amigos. Regras puras, sem imports.
// CÓPIA IDÊNTICA em gm-financas/src/lib/vaquinha.ts e controlall/src/lib/vaquinha.ts.
// Tudo em centavos inteiros. O app só calcula e registra: não movimenta dinheiro.

export type ModoDivisao = "todos" | "escolhidos" | "valor" | "partes";

export const MODOS_DIVISAO: { value: ModoDivisao; label: string; ajuda: string }[] = [
  { value: "todos", label: "Todos", ajuda: "Igual entre todos" },
  { value: "escolhidos", label: "Alguns", ajuda: "Igual só entre quem você marcar" },
  { value: "valor", label: "Por valor", ajuda: "Você informa quanto cada um deve" },
  { value: "partes", label: "Por partes", ajuda: "Ex.: casal conta 2 partes, solteiro 1" },
];

export type ParticipanteVaquinha = { id: string; nome: string };
/** Linha de vaquinha_gasto_partes. "escolhidos": só a presença conta; "valor": valorCentavos; "partes": partes. */
export type ParteGasto = {
  participanteId: string;
  partes?: number | null;
  valorCentavos?: number | null;
};
export type GastoVaquinha = {
  id: string;
  descricao: string;
  valorCentavos: number;
  pagoPor: string;
  modo: ModoDivisao;
  partes: ParteGasto[];
};
export type PagamentoVaquinha = { de: string; para: string; valorCentavos: number };
export type SaldoVaquinha = {
  participanteId: string;
  nome: string;
  /** Quanto pagou nos gastos. */
  pagou: number;
  /** Quanto deve pela sua parte nos gastos. */
  deveu: number;
  /** Acertos já feitos: o que mandou e o que recebeu. */
  acertou: number;
  recebeu: number;
  /** Positivo: tem a receber. Negativo: tem a pagar. */
  saldo: number;
};
export type AcertoVaquinha = { de: string; para: string; valorCentavos: number };

const inteiro = (n: unknown): number => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? v : 0;
};

/** "12,34", "1.234,56", "12.5" ou 12.5 viram centavos inteiros (1234, 123456, 1250). Inválido vira 0. */
export function centavosDeTexto(entrada: string | number | null | undefined): number {
  if (typeof entrada === "number") return Number.isFinite(entrada) ? Math.round(entrada * 100) : 0;
  const s = String(entrada ?? "").replace(/[^\d.,-]/g, "");
  if (!s) return 0;
  const normal = s.includes(",")
    ? s.replace(/\./g, "").replace(",", ".")
    : /^-?\d{1,3}(\.\d{3})+$/.test(s)
      ? s.replace(/\./g, "")
      : s;
  const n = Number(normal);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/** 4000 vira "R$ 40,00"; 123456 vira "R$ 1.234,56". Sem depender do idioma do aparelho. */
export function formatarCentavos(centavos: number): string {
  const v = inteiro(centavos);
  const abs = Math.abs(v);
  const reais = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const cents = String(abs % 100).padStart(2, "0");
  return `${v < 0 ? "-" : ""}R$ ${reais},${cents}`;
}

/** 1250 vira "12,50" (para preencher campo de valor). */
export function centavosParaCampo(centavos: number | null | undefined): string {
  const v = inteiro(centavos);
  if (!v) return "";
  return formatarCentavos(v).replace("R$ ", "");
}

/**
 * Reparte um total em centavos conforme os pesos, sem perder nem criar centavo (método dos maiores restos).
 * Cada um recebe a parte inteira; os centavos que sobram vão um a um para quem teve o maior resto.
 * No empate, vale a ordem da lista a partir de `inicio` (assim o centavo extra não cai sempre na mesma pessoa).
 */
export function repartir(totalCentavos: number, pesos: number[], inicio = 0): number[] {
  const total = inteiro(totalCentavos);
  const n = pesos.length;
  if (n === 0) return [];
  // Pesos com até 3 casas (1,5 parte) viram inteiros para a conta ser exata.
  const w = pesos.map((p) => Math.max(0, Math.round((Number(p) || 0) * 1000)));
  const soma = w.reduce((a, b) => a + b, 0);
  if (soma === 0) return pesos.map(() => 0);
  const sinal = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const base = w.map((p) => Math.floor((abs * p) / soma));
  const resto = w.map((p) => (abs * p) % soma);
  let sobra = abs - base.reduce((a, b) => a + b, 0);
  const desloc = ((inteiro(inicio) % n) + n) % n;
  const ordem = w
    .map((_, i) => i)
    .filter((i) => (w[i] ?? 0) > 0)
    .sort(
      (a, b) =>
        (resto[b] ?? 0) - (resto[a] ?? 0) || ((a - desloc + n) % n) - ((b - desloc + n) % n),
    );
  for (let k = 0; sobra > 0 && ordem.length > 0; k++, sobra--) {
    const i = ordem[k % ordem.length] as number;
    base[i] = (base[i] ?? 0) + 1;
  }
  return base.map((v) => v * sinal);
}

/** Ponto de partida do centavo extra, fixo por gasto (mesmo resultado no site e no app). */
function deslocamentoDoGasto(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973;
  return h;
}

/** Confere o gasto antes de salvar. Devolve a mensagem do problema ou null se está certo. */
export function validarGasto(
  gasto: GastoVaquinha,
  participantes: ParticipanteVaquinha[],
): string | null {
  const ids = new Set(participantes.map((p) => p.id));
  if (!gasto.descricao.trim()) return "Diga o que foi o gasto.";
  if (!Number.isInteger(gasto.valorCentavos) || gasto.valorCentavos <= 0)
    return "Informe um valor maior que zero.";
  if (!ids.has(gasto.pagoPor)) return "Escolha quem pagou.";
  if (participantes.length === 0) return "Adicione os participantes primeiro.";
  const partes = gasto.partes.filter((p) => ids.has(p.participanteId));
  if (gasto.modo === "escolhidos" && partes.length === 0)
    return "Marque pelo menos uma pessoa para dividir.";
  if (gasto.modo === "valor") {
    if (partes.some((p) => inteiro(p.valorCentavos) < 0))
      return "Os valores não podem ser negativos.";
    const soma = partes.reduce((a, p) => a + inteiro(p.valorCentavos), 0);
    if (soma !== gasto.valorCentavos) {
      const dif = gasto.valorCentavos - soma;
      return dif > 0
        ? `Faltam ${formatarCentavos(dif)} para fechar o valor do gasto.`
        : `Passou ${formatarCentavos(-dif)} do valor do gasto.`;
    }
  }
  if (gasto.modo === "partes") {
    if (partes.some((p) => (Number(p.partes) || 0) < 0))
      return "As partes não podem ser negativas.";
    if (partes.reduce((a, p) => a + (Number(p.partes) || 0), 0) <= 0)
      return "Informe pelo menos uma parte.";
  }
  return null;
}

/**
 * Quanto cada participante deve em um gasto (id do participante para centavos). A soma é sempre o valor do gasto.
 * Dados incompletos não somem com dinheiro: "escolhidos" ou "partes" sem ninguém vale entre todos, e em "valor"
 * a diferença entre a soma informada e o total é repartida por igual entre os que estão na lista.
 */
export function divisaoDoGasto(
  gasto: GastoVaquinha,
  participantes: ParticipanteVaquinha[],
): Record<string, number> {
  const resultado: Record<string, number> = {};
  for (const p of participantes) resultado[p.id] = 0;
  const n = participantes.length;
  if (n === 0) return resultado;
  const total = inteiro(gasto.valorCentavos);
  const desloc = deslocamentoDoGasto(gasto.id);
  const porId = new Map<string, ParteGasto>();
  for (const p of gasto.partes) if (p.participanteId in resultado) porId.set(p.participanteId, p);

  let pesos: number[] = participantes.map(() => 1);
  if (gasto.modo === "escolhidos" && porId.size > 0)
    pesos = participantes.map((p) => (porId.has(p.id) ? 1 : 0));
  if (gasto.modo === "partes") {
    const w = participantes.map((p) => Math.max(0, Number(porId.get(p.id)?.partes) || 0));
    if (w.some((x) => x > 0)) pesos = w;
  }
  if (gasto.modo === "valor" && porId.size > 0) {
    const fixos = participantes.map((p) => Math.max(0, inteiro(porId.get(p.id)?.valorCentavos)));
    const dif = total - fixos.reduce((a, b) => a + b, 0);
    const ajuste =
      dif === 0
        ? fixos.map(() => 0)
        : repartir(
            dif,
            participantes.map((p) => (porId.has(p.id) ? 1 : 0)),
            desloc,
          );
    participantes.forEach((p, i) => (resultado[p.id] = (fixos[i] ?? 0) + (ajuste[i] ?? 0)));
    return resultado;
  }
  const fatias = repartir(total, pesos, desloc);
  participantes.forEach((p, i) => (resultado[p.id] = fatias[i] ?? 0));
  return resultado;
}

/** Nomes de quem entra na divisão do gasto ("Todos" quando ninguém fica de fora). */
export function entreQuem(gasto: GastoVaquinha, participantes: ParticipanteVaquinha[]): string {
  const div = divisaoDoGasto(gasto, participantes);
  const dentro = participantes.filter((p) => (div[p.id] ?? 0) !== 0);
  if (
    dentro.length === participantes.length &&
    (gasto.modo === "todos" || gasto.modo === "escolhidos")
  )
    return "Todos";
  if (gasto.modo === "valor" || gasto.modo === "partes")
    return dentro.map((p) => `${p.nome} ${formatarCentavos(div[p.id] ?? 0)}`).join(", ");
  return dentro.map((p) => p.nome).join(", ");
}

/**
 * Saldo de cada participante: pagou menos deveu, já contando os pagamentos marcados como feitos
 * (quem pagou um acerto sobe, quem recebeu desce). A soma dos saldos é sempre zero.
 */
export function saldosDaVaquinha(
  participantes: ParticipanteVaquinha[],
  gastos: GastoVaquinha[],
  pagamentos: PagamentoVaquinha[] = [],
): SaldoVaquinha[] {
  const mapa = new Map<string, SaldoVaquinha>();
  for (const p of participantes)
    mapa.set(p.id, {
      participanteId: p.id,
      nome: p.nome,
      pagou: 0,
      deveu: 0,
      acertou: 0,
      recebeu: 0,
      saldo: 0,
    });
  for (const g of gastos) {
    const pagador = mapa.get(g.pagoPor);
    if (!pagador) continue; // gasto sem pagador conhecido não entra na conta
    pagador.pagou += inteiro(g.valorCentavos);
    const div = divisaoDoGasto(g, participantes);
    for (const p of participantes) (mapa.get(p.id) as SaldoVaquinha).deveu += div[p.id] ?? 0;
  }
  for (const pg of pagamentos) {
    const de = mapa.get(pg.de);
    const para = mapa.get(pg.para);
    if (!de || !para) continue;
    de.acertou += inteiro(pg.valorCentavos);
    para.recebeu += inteiro(pg.valorCentavos);
  }
  return participantes.map((p) => {
    const s = mapa.get(p.id) as SaldoVaquinha;
    s.saldo = s.pagou - s.deveu + s.acertou - s.recebeu;
    return s;
  });
}

/**
 * Lista de acertos com poucas transferências: no máximo (pessoas com saldo menos 1).
 * Primeiro casa quem deve e quem recebe exatamente o mesmo valor (resolve dois de uma vez);
 * depois casa sempre o maior devedor com o maior credor. No empate vale a ordem dos participantes.
 */
export function acertosDaVaquinha(
  saldos: Pick<SaldoVaquinha, "participanteId" | "saldo">[],
): AcertoVaquinha[] {
  const itens = saldos.map((s, ordem) => ({ id: s.participanteId, v: inteiro(s.saldo), ordem }));
  const maiorPrimeiro = (a: { v: number; ordem: number }, b: { v: number; ordem: number }) =>
    b.v - a.v || a.ordem - b.ordem;
  const credores = itens.filter((i) => i.v > 0).sort(maiorPrimeiro);
  const devedores = itens
    .filter((i) => i.v < 0)
    .map((i) => ({ ...i, v: -i.v }))
    .sort(maiorPrimeiro);
  const acertos: AcertoVaquinha[] = [];
  // 1) pares exatos
  for (const d of devedores) {
    const c = credores.find((x) => x.v > 0 && x.v === d.v);
    if (!c) continue;
    acertos.push({ de: d.id, para: c.id, valorCentavos: d.v });
    c.v = 0;
    d.v = 0;
  }
  // 2) maior devedor com maior credor
  for (let guarda = 0; guarda < itens.length * 2 + 2; guarda++) {
    const d = devedores.filter((x) => x.v > 0).sort(maiorPrimeiro)[0];
    const c = credores.filter((x) => x.v > 0).sort(maiorPrimeiro)[0];
    if (!d || !c) break;
    const valor = Math.min(d.v, c.v);
    acertos.push({ de: d.id, para: c.id, valorCentavos: valor });
    d.v -= valor;
    c.v -= valor;
  }
  return acertos;
}

export type ResumoVaquinha = {
  totalCentavos: number;
  saldos: SaldoVaquinha[];
  acertos: AcertoVaquinha[];
  quitada: boolean;
};

export function resumoDaVaquinha(
  participantes: ParticipanteVaquinha[],
  gastos: GastoVaquinha[],
  pagamentos: PagamentoVaquinha[] = [],
): ResumoVaquinha {
  const saldos = saldosDaVaquinha(participantes, gastos, pagamentos);
  const acertos = acertosDaVaquinha(saldos);
  const ids = new Set(participantes.map((p) => p.id));
  const totalCentavos = gastos
    .filter((g) => ids.has(g.pagoPor))
    .reduce((a, g) => a + inteiro(g.valorCentavos), 0);
  return { totalCentavos, saldos, acertos, quitada: gastos.length > 0 && acertos.length === 0 };
}

/** "Ana paga R$ 40,00 para João". */
export function fraseDoAcerto(a: AcertoVaquinha, participantes: ParticipanteVaquinha[]): string {
  const nome = (id: string) => participantes.find((p) => p.id === id)?.nome ?? "Alguém";
  return `${nome(a.de)} paga ${formatarCentavos(a.valorCentavos)} para ${nome(a.para)}`;
}

/** "tem a receber R$ 10,00", "tem a pagar R$ 10,00" ou "está quite". */
export function fraseDoSaldo(saldo: number): string {
  if (saldo > 0) return `tem a receber ${formatarCentavos(saldo)}`;
  if (saldo < 0) return `tem a pagar ${formatarCentavos(-saldo)}`;
  return "está quite";
}

const dataBR = (iso: string | null | undefined) => {
  const [a, m, d] = String(iso ?? "")
    .slice(0, 10)
    .split("-");
  return a && m && d ? `${d}/${m}/${a}` : "";
};

/** Texto pronto para colar no WhatsApp (asteriscos viram negrito lá). */
export function textoParaCompartilhar(v: {
  titulo: string;
  data?: string | null;
  chavePix?: string | null;
  link?: string | null;
  participantes: ParticipanteVaquinha[];
  gastos: GastoVaquinha[];
  pagamentos?: PagamentoVaquinha[];
}): string {
  const r = resumoDaVaquinha(v.participantes, v.gastos, v.pagamentos ?? []);
  const nome = (id: string) => v.participantes.find((p) => p.id === id)?.nome ?? "Alguém";
  const linhas: string[] = [];
  linhas.push(`*${v.titulo.trim()}*${v.data ? ` (${dataBR(v.data)})` : ""}`);
  linhas.push(
    `Total: ${formatarCentavos(r.totalCentavos)} entre ${v.participantes.length} ${v.participantes.length === 1 ? "pessoa" : "pessoas"}`,
  );
  if (v.gastos.length > 0) {
    linhas.push("", "*Gastos*");
    for (const g of v.gastos)
      linhas.push(
        `- ${g.descricao}: ${formatarCentavos(g.valorCentavos)} (${nome(g.pagoPor)} pagou)`,
      );
  }
  linhas.push("", "*Quem paga quem*");
  if (r.acertos.length === 0)
    linhas.push(v.gastos.length > 0 ? "Tudo certo, ninguém deve nada." : "Ainda não há gastos.");
  for (const a of r.acertos) linhas.push(`- ${fraseDoAcerto(a, v.participantes)}`);
  if (v.chavePix && v.chavePix.trim()) linhas.push("", `Chave Pix: ${v.chavePix.trim()}`);
  if (v.link) linhas.push("", `Veja os detalhes: ${v.link}`);
  return linhas.join("\n");
}
