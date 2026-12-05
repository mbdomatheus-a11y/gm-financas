import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  caminhoArquivoSaude,
  CATEGORIA_DESPESA_SAUDE,
  erroArquivoSaude,
  type ConsultaBase,
  type ContatoEmergencia,
  type EventoSaudeBase,
  type ExameBase,
  type FichaBase,
  type TipoEventoSaude,
} from "@/lib/saude-regras";

/**
 * 05/12/2026 (Control Tudo): dados do módulo Saúde (antigo Exames).
 * Tabelas: exames_registros, exame_medicoes, saude_fichas, saude_consultas, saude_eventos (docs/sql/2026-12-05-saude.sql).
 * Privacidade: o banco só entrega o que é do próprio usuário ou o que outra pessoa do grupo marcou como compartilhado.
 * Espelho no app: controlall/src/lib/exames.ts.
 */
const db = supabase as any;
const BUCKET = "exames";

export type Medicao = {
  id: string;
  exame_id: string;
  indicador: string;
  valor: number | null;
  valor_texto: string | null;
  unidade: string | null;
  referencia: string | null;
  data_medicao: string | null;
};
export type Exame = ExameBase & {
  user_id: string;
  observacao: string | null;
  arquivo_nome?: string | null;
  exame_medicoes: Medicao[];
};
export type Consulta = ConsultaBase & {
  user_id: string;
  anotacoes: string | null;
  arquivo_nome: string | null;
  despesa_id: string | null;
};
export type EventoSaude = EventoSaudeBase & {
  user_id: string;
  anotacoes: string | null;
  arquivo_nome: string | null;
  despesa_id: string | null;
};
export type Ficha = FichaBase & {
  id: string;
  user_id: string;
  pessoa_id: string | null;
  observacao: string | null;
  compartilhado_grupo: boolean;
};

export type DadosSaude = {
  meuId: string | null;
  exames: Exame[];
  consultas: Consulta[];
  eventos: EventoSaude[];
  fichas: Ficha[];
  /** Verdadeiro quando as tabelas novas ainda não existem no banco (SQL do módulo não rodou). */
  faltaBanco: boolean;
};

const tabelaAusente = (e: any) =>
  e?.code === "PGRST205" ||
  e?.code === "42P01" ||
  /could not find the table|does not exist/i.test(String(e?.message ?? ""));

async function lerNova(tabela: string, ordem: string): Promise<any[] | null> {
  const { data, error } = await db.from(tabela).select("*").order(ordem, { ascending: false });
  if (error) {
    if (tabelaAusente(error)) return null;
    throw error;
  }
  return data ?? [];
}

export function useSaude() {
  return useQuery({
    queryKey: ["saude"],
    staleTime: 60_000,
    queryFn: async (): Promise<DadosSaude> => {
      const { data: sessao } = await supabase.auth.getSession();
      const [exames, consultas, eventos, fichas] = await Promise.all([
        db
          .from("exames_registros")
          .select("*, exame_medicoes(*)")
          .eq("status_importacao", "aprovado")
          .order("data_exame", { ascending: false }),
        lerNova("saude_consultas", "data"),
        lerNova("saude_eventos", "data"),
        lerNova("saude_fichas", "updated_at"),
      ]);
      if (exames.error) throw exames.error;
      return {
        meuId: sessao.session?.user.id ?? null,
        exames: (exames.data ?? []).map((e: any) => ({
          ...e,
          exame_medicoes: e.exame_medicoes ?? [],
        })),
        consultas: consultas ?? [],
        eventos: eventos ?? [],
        fichas: fichas ?? [],
        faltaBanco: consultas === null || eventos === null || fichas === null,
      };
    },
  });
}

async function meuUsuario(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("Sessão expirada. Entre de novo.");
  return id;
}

// ---------- Arquivos ----------

export async function enviarArquivoSaude(
  pasta: "exames" | "consultas" | "eventos",
  arquivo: File,
): Promise<{ path: string; nome: string }> {
  const erro = erroArquivoSaude(arquivo.type, arquivo.size);
  if (erro) throw new Error(erro);
  const path = caminhoArquivoSaude(await meuUsuario(), pasta, arquivo.name, crypto.randomUUID());
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, arquivo, { contentType: arquivo.type, upsert: false });
  if (error) throw new Error(`Não foi possível enviar o arquivo: ${error.message}`);
  return { path, nome: arquivo.name };
}

export async function removerArquivoSaude(path: string | null | undefined) {
  if (path) await supabase.storage.from(BUCKET).remove([path]);
}

/** Link temporário (5 minutos) do arquivo privado. */
export async function linkArquivoSaude(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 5);
  if (error || !data?.signedUrl) throw new Error("Não foi possível abrir o arquivo.");
  return data.signedUrl;
}

// ---------- Despesa (mesmo padrão do módulo Veículo) ----------

async function criarDespesaSaude(d: {
  descricao: string;
  data: string;
  valor: number;
}): Promise<string> {
  const userId = await meuUsuario();
  const { data: despesa, error } = await supabase
    .from("despesas")
    .insert({
      categoria: CATEGORIA_DESPESA_SAUDE,
      descricao: d.descricao,
      data_compra: d.data,
      data_primeira_parcela: d.data,
      valor_total: d.valor,
      total_parcelas: 1,
      moeda: "BRL",
      direcao: "debito",
      tipo: "variavel",
      origem: "manual",
      created_by: userId,
    } as any)
    .select("id")
    .single();
  if (error) throw error;
  const { error: parcelaErr } = await supabase.from("parcelas").insert({
    despesa_id: despesa.id,
    numero: 1,
    total: 1,
    valor: d.valor,
    moeda: "BRL",
    vencimento: d.data,
    paga: true,
    data_pagamento: d.data,
  } as any);
  if (parcelaErr) {
    await supabase.from("despesas").delete().eq("id", despesa.id);
    throw parcelaErr;
  }
  return despesa.id as string;
}

async function apagarDespesa(id: string | null | undefined) {
  if (!id) return;
  const { error } = await supabase.from("despesas").delete().eq("id", id);
  if (error) throw error;
}

/** Cria, troca ou remove a despesa ligada ao registro, conforme a escolha do usuário. Devolve o novo despesa_id. */
async function sincronizarDespesa(p: {
  anterior: string | null;
  lancar: boolean;
  descricao: string;
  data: string;
  valor: number | null;
}): Promise<string | null> {
  await apagarDespesa(p.anterior);
  if (!p.lancar || p.valor == null || p.valor <= 0) return null;
  return criarDespesaSaude({ descricao: p.descricao, data: p.data, valor: p.valor });
}

// ---------- Exames ----------

export type MedicaoNova = {
  indicador: string;
  valor: number | null;
  valorTexto: string;
  unidade: string;
  referencia: string;
};
export type ExameEntrada = {
  id?: string | undefined;
  titulo: string;
  laboratorio: string;
  medico: string;
  data: string;
  valor: number | null;
  pessoaId: string | null;
  compartilhar: boolean;
  origem?: "manual" | "imagem" | "pdf" | undefined;
  /** Só na criação. */
  medicoes?: MedicaoNova[] | undefined;
  arquivo?: File | null | undefined;
};

async function salvarExame(e: ExameEntrada) {
  if (!e.titulo.trim()) throw new Error("Informe um título para o exame.");
  const userId = await meuUsuario();
  const agora = new Date().toISOString();
  const enviado = e.arquivo ? await enviarArquivoSaude("exames", e.arquivo) : null;
  const linha: any = {
    titulo: e.titulo.trim(),
    laboratorio: e.laboratorio.trim() || null,
    data_exame: e.data || null,
    compartilhado_grupo: e.compartilhar,
  };
  // Colunas novas só entram quando têm valor ou na edição: assim a tela antiga continua salvando mesmo antes do SQL novo.
  if (e.id || e.pessoaId) linha.pessoa_id = e.pessoaId;
  if (e.id || e.medico.trim()) linha.medico_solicitante = e.medico.trim() || null;
  if (e.id || e.valor != null) linha.valor = e.valor;
  if (enviado) {
    linha.arquivo_path = enviado.path;
    linha.arquivo_nome = enviado.nome;
  }
  try {
    if (e.id) {
      const { error } = await db
        .from("exames_registros")
        .update({ ...linha, updated_at: agora })
        .eq("id", e.id);
      if (error) throw error;
      return;
    }
    const { data: profile } = await db
      .from("profiles")
      .select("grupo_id")
      .eq("id", userId)
      .single();
    const { data: exame, error } = await db
      .from("exames_registros")
      .insert({
        ...linha,
        user_id: userId,
        grupo_id: profile?.grupo_id,
        origem: e.origem ?? "manual",
        status_importacao: "aprovado",
        revisado_em: agora,
      })
      .select("id")
      .single();
    if (error) throw error;
    const medicoes = (e.medicoes ?? [])
      .filter((m) => m.indicador.trim())
      .map((m) => ({
        exame_id: exame.id,
        indicador: m.indicador.trim(),
        valor: m.valor,
        valor_texto: m.valorTexto.trim() || null,
        unidade: m.unidade.trim() || null,
        referencia: m.referencia.trim() || null,
        data_medicao: e.data || agora.slice(0, 10),
        aprovado_em: agora,
      }));
    if (medicoes.length) {
      const { error: medicaoErro } = await db.from("exame_medicoes").insert(medicoes);
      if (medicaoErro) {
        await db.from("exames_registros").delete().eq("id", exame.id);
        throw medicaoErro;
      }
    }
  } catch (erro) {
    await removerArquivoSaude(enviado?.path);
    throw erro;
  }
}

async function excluirExame(exame: { id: string; arquivo_path?: string | null }) {
  const { error } = await db.from("exames_registros").delete().eq("id", exame.id);
  if (error) throw error;
  await removerArquivoSaude(exame.arquivo_path);
}

// ---------- Consultas e eventos ----------

export type ConsultaEntrada = {
  id?: string | undefined;
  pessoaId: string | null;
  data: string;
  especialidade: string;
  profissional: string;
  motivo: string;
  anotacoes: string;
  valor: number | null;
  retorno: string;
  compartilhar: boolean;
  lancarDespesa: boolean;
  descricaoDespesa: string;
  arquivo?: File | null | undefined;
  anterior?: { despesa_id: string | null; arquivo_path: string | null } | null | undefined;
};

async function salvarConsulta(c: ConsultaEntrada) {
  if (!c.data) throw new Error("Informe a data da consulta.");
  if (c.valor != null && (Number.isNaN(c.valor) || c.valor < 0)) throw new Error("Valor inválido.");
  const enviado = c.arquivo ? await enviarArquivoSaude("consultas", c.arquivo) : null;
  try {
    const despesaId = await sincronizarDespesa({
      anterior: c.anterior?.despesa_id ?? null,
      lancar: c.lancarDespesa,
      descricao: c.descricaoDespesa,
      data: c.data,
      valor: c.valor,
    });
    const linha: any = {
      pessoa_id: c.pessoaId,
      data: c.data,
      especialidade: c.especialidade.trim() || null,
      profissional: c.profissional.trim() || null,
      motivo: c.motivo.trim() || null,
      anotacoes: c.anotacoes.trim() || null,
      valor: c.valor,
      retorno_previsto: c.retorno || null,
      compartilhado_grupo: c.compartilhar,
      despesa_id: despesaId,
    };
    if (enviado) {
      linha.arquivo_path = enviado.path;
      linha.arquivo_nome = enviado.nome;
    }
    const { error } = c.id
      ? await db
          .from("saude_consultas")
          .update({ ...linha, updated_at: new Date().toISOString() })
          .eq("id", c.id)
      : await db.from("saude_consultas").insert(linha);
    if (error) {
      await apagarDespesa(despesaId).catch(() => {});
      throw error;
    }
    if (enviado && c.anterior?.arquivo_path) await removerArquivoSaude(c.anterior.arquivo_path);
  } catch (erro) {
    await removerArquivoSaude(enviado?.path);
    throw erro;
  }
}

export type EventoEntrada = {
  id?: string | undefined;
  pessoaId: string | null;
  tipo: TipoEventoSaude;
  data: string;
  titulo: string;
  local: string;
  anotacoes: string;
  valor: number | null;
  compartilhar: boolean;
  lancarDespesa: boolean;
  descricaoDespesa: string;
  arquivo?: File | null | undefined;
  anterior?: { despesa_id: string | null; arquivo_path: string | null } | null | undefined;
};

async function salvarEvento(ev: EventoEntrada) {
  if (!ev.data) throw new Error("Informe a data.");
  if (!ev.titulo.trim()) throw new Error("Informe um título.");
  if (ev.valor != null && (Number.isNaN(ev.valor) || ev.valor < 0))
    throw new Error("Valor inválido.");
  const enviado = ev.arquivo ? await enviarArquivoSaude("eventos", ev.arquivo) : null;
  try {
    const despesaId = await sincronizarDespesa({
      anterior: ev.anterior?.despesa_id ?? null,
      lancar: ev.lancarDespesa,
      descricao: ev.descricaoDespesa,
      data: ev.data,
      valor: ev.valor,
    });
    const linha: any = {
      pessoa_id: ev.pessoaId,
      tipo: ev.tipo,
      data: ev.data,
      titulo: ev.titulo.trim(),
      local: ev.local.trim() || null,
      anotacoes: ev.anotacoes.trim() || null,
      valor: ev.valor,
      compartilhado_grupo: ev.compartilhar,
      despesa_id: despesaId,
    };
    if (enviado) {
      linha.arquivo_path = enviado.path;
      linha.arquivo_nome = enviado.nome;
    }
    const { error } = ev.id
      ? await db
          .from("saude_eventos")
          .update({ ...linha, updated_at: new Date().toISOString() })
          .eq("id", ev.id)
      : await db.from("saude_eventos").insert(linha);
    if (error) {
      await apagarDespesa(despesaId).catch(() => {});
      throw error;
    }
    if (enviado && ev.anterior?.arquivo_path) await removerArquivoSaude(ev.anterior.arquivo_path);
  } catch (erro) {
    await removerArquivoSaude(enviado?.path);
    throw erro;
  }
}

async function excluirRegistro(
  tabela: "saude_consultas" | "saude_eventos",
  r: { id: string; despesa_id?: string | null; arquivo_path?: string | null },
) {
  await apagarDespesa(r.despesa_id);
  const { error } = await db.from(tabela).delete().eq("id", r.id);
  if (error) throw error;
  await removerArquivoSaude(r.arquivo_path);
}

/** Liga ou desliga o compartilhamento de um item com a família. */
async function compartilhar(p: {
  origem: "exame" | "consulta" | "evento";
  id: string;
  valor: boolean;
}) {
  const tabela =
    p.origem === "exame"
      ? "exames_registros"
      : p.origem === "consulta"
        ? "saude_consultas"
        : "saude_eventos";
  const { error } = await db.from(tabela).update({ compartilhado_grupo: p.valor }).eq("id", p.id);
  if (error) throw error;
}

// ---------- Ficha ----------

export type FichaEntrada = {
  id?: string | undefined;
  pessoaId: string | null;
  tipo_sanguineo: string;
  alergias: string;
  condicoes: string;
  medicamentos: string;
  plano_operadora: string;
  plano_carteirinha: string;
  contatos: ContatoEmergencia[];
  observacao: string;
  compartilhar: boolean;
};

async function salvarFicha(f: FichaEntrada) {
  const linha = {
    pessoa_id: f.pessoaId,
    tipo_sanguineo: f.tipo_sanguineo || null,
    alergias: f.alergias.trim() || null,
    condicoes: f.condicoes.trim() || null,
    medicamentos: f.medicamentos.trim() || null,
    plano_operadora: f.plano_operadora.trim() || null,
    plano_carteirinha: f.plano_carteirinha.trim() || null,
    contatos_emergencia: f.contatos.filter((c) => c.nome.trim() || c.telefone.trim()),
    observacao: f.observacao.trim() || null,
    compartilhado_grupo: f.compartilhar,
  };
  const { error } = f.id
    ? await db
        .from("saude_fichas")
        .update({ ...linha, updated_at: new Date().toISOString() })
        .eq("id", f.id)
    : await db.from("saude_fichas").insert(linha);
  if (error) throw error;
}

// ---------- Mutations ----------

function useMutacaoSaude<T>(fn: (v: T) => Promise<unknown>, mexeEmDespesas = false) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["saude"] });
      qc.invalidateQueries({ queryKey: ["exames"] });
      qc.invalidateQueries({ queryKey: ["exames-compartilhar"] });
      if (mexeEmDespesas) qc.invalidateQueries({ queryKey: ["despesas"] });
    },
  });
}

export const useSalvarExame = () => useMutacaoSaude(salvarExame);
export const useExcluirExame = () => useMutacaoSaude(excluirExame);
export const useSalvarConsulta = () => useMutacaoSaude(salvarConsulta, true);
export const useSalvarEvento = () => useMutacaoSaude(salvarEvento, true);
export const useExcluirConsulta = () =>
  useMutacaoSaude((r: Consulta) => excluirRegistro("saude_consultas", r), true);
export const useExcluirEvento = () =>
  useMutacaoSaude((r: EventoSaude) => excluirRegistro("saude_eventos", r), true);
export const useCompartilharItem = () => useMutacaoSaude(compartilhar);
export const useSalvarFicha = () => useMutacaoSaude(salvarFicha);
