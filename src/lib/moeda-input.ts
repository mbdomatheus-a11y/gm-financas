/**
 * Máscara de valor em reais enquanto a pessoa digita (29/11/2026).
 * "365566,2" vira "365.566,2"; ponto digitado no fim ("10.") vira vírgula decimal.
 * Mantém no máximo 2 casas decimais e não trava a digitação.
 */
export function mascararMoeda(entrada: string): string {
  let s = String(entrada ?? "").replace(/[^\d.,]/g, "");
  if (!s) return "";
  // Decimal: a última vírgula manda. Sem vírgula, um ponto seguido de 1 ou 2 dígitos no fim é decimal.
  let inteiro = s;
  let decimal: string | null = null;
  const iVirg = s.lastIndexOf(",");
  if (iVirg >= 0) {
    inteiro = s.slice(0, iVirg);
    decimal = s.slice(iVirg + 1);
  } else if (/^\d{4,}\.\d{1,2}$/.test(s)) {
    // Valor colado no formato 1666.66 (sem milhar): o ponto é decimal.
    const [i, d] = s.split(".");
    inteiro = i ?? "";
    decimal = d ?? "";
  } else if (/^[\d.]*\d\.$/.test(s)) {
    // Ponto digitado agora no fim ("10.") vira vírgula decimal; pontos de milhar da própria máscara ficam.
    inteiro = s.slice(0, -1);
    decimal = "";
  }
  inteiro = inteiro.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  const comMilhar = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  if (decimal === null) return comMilhar;
  return `${comMilhar || "0"},${decimal.replace(/\D/g, "").slice(0, 2)}`;
}

/** Converte o texto da máscara (ou um número em string, ex.: "1666.66") para número. */
export function lerMoeda(entrada: string | number | null | undefined): number {
  if (typeof entrada === "number") return Number.isFinite(entrada) ? entrada : 0;
  const s = String(entrada ?? "").trim();
  if (!s) return 0;
  const normal = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "") : s;
  const n = Number(normal);
  return Number.isFinite(n) ? n : 0;
}

/** Número vindo do banco para o texto do campo: 16174.52 vira "16.174,52". */
export function moedaParaCampo(valor: number | string | null | undefined): string {
  const n = lerMoeda(valor as any);
  if (!n) return "";
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
