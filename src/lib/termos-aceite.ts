import { VERSAO_TEXTOS_LEGAIS } from "@/lib/textos-legais";

// LGPD (arts. 8º e 9º): guarda qual versão dos Termos e da Política a pessoa aceitou e quando.
// Fica nos metadados do usuário no Supabase Auth, sem mudar o banco.
export function metadadosAceite() {
  return {
    termos_versao: VERSAO_TEXTOS_LEGAIS,
    termos_aceitos_em: new Date().toISOString(),
    declarou_maioridade: true,
  };
}

export const MSG_MENOR_DE_IDADE =
  "O Control ALL é destinado a maiores de 18 anos e, por enquanto, ainda não temos contas para menores.";
export const MSG_NASCIMENTO_INVALIDA = "Confira a data de nascimento, por favor.";

/** Termos, item 4.2: só maiores de 18 anos criam conta. */
export function menorDeIdade(nascimento: Date, hoje = new Date()): boolean {
  if (Number.isNaN(nascimento.getTime())) return false;
  const limite = new Date(hoje.getFullYear() - 18, hoje.getMonth(), hoje.getDate());
  return nascimento > limite;
}

export type SituacaoNascimento = "ok" | "invalida" | "menor";

/** Confere uma data "AAAA-MM-DD" (calendário local, sem fuso): inválida, menor de 18 ou ok. */
export function situacaoNascimento(valor: string | null | undefined, hoje = new Date()): SituacaoNascimento {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(valor ?? "").trim());
  if (!m) return "invalida";
  const a = Number(m[1]);
  const mes = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(a, mes - 1, d);
  if (dt.getFullYear() !== a || dt.getMonth() !== mes - 1 || dt.getDate() !== d) return "invalida";
  if (a < 1900 || dt > hoje) return "invalida";
  return menorDeIdade(dt, hoje) ? "menor" : "ok";
}

/** Para servidores: lança o erro com a mensagem certa quando a data não serve para o cadastro. */
export function exigirMaioridade(valor: string | null | undefined): void {
  const s = situacaoNascimento(valor);
  if (s === "invalida") throw new Error(MSG_NASCIMENTO_INVALIDA);
  if (s === "menor") throw new Error(MSG_MENOR_DE_IDADE);
}
