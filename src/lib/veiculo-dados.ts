// Acesso a dados do módulo Veículo no site (plano de manutenção, orçamentos, abastecimento e
// evento que vira despesa). As regras de cálculo ficam em veiculo-regras.ts.
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { labelTipoEvento, type OrcamentoRegra, type PlanoSalvo } from "@/lib/veiculo-regras";

// O cliente tipado ainda não conhece as colunas e tabelas novas (docs/sql/2026-12-05-veiculo.sql).
const db = supabase as any;

/** Tabela ou coluna que ainda não existe porque o SQL do módulo não foi rodado. */
export function faltaEstruturaVeiculo(erro: any): boolean {
  const codigo = String(erro?.code ?? "");
  const texto = String(erro?.message ?? "");
  return (
    codigo === "42P01" ||
    codigo === "42703" ||
    codigo === "PGRST204" ||
    codigo === "PGRST205" ||
    codigo === "23514" ||
    /schema cache|does not exist|veiculo_eventos_tipo_check/i.test(texto)
  );
}

export function mensagemErroVeiculo(erro: any, padrao = "Não foi possível salvar"): string {
  if (faltaEstruturaVeiculo(erro)) {
    return "Esta parte do módulo Veículo ainda não foi ligada no banco. Avise o administrador.";
  }
  return erro?.errors?.[0]?.message ?? erro?.message ?? padrao;
}

export interface PlanoSalvoLinha extends PlanoSalvo {
  id: string;
  veiculo_id: string;
}

export interface Orcamento extends OrcamentoRegra {
  created_at: string;
}

/** Plano de manutenção de todos os veículos do grupo. Sem a tabela, devolve lista vazia. */
export function usePlanoManutencao() {
  return useQuery({
    queryKey: ["veiculos", "plano"],
    queryFn: async (): Promise<PlanoSalvoLinha[]> => {
      const { data, error } = await db.from("veiculo_plano_manutencao").select("*");
      if (error) {
        if (faltaEstruturaVeiculo(error)) return [];
        throw error;
      }
      return data ?? [];
    },
  });
}

/** Orçamentos de todos os veículos do grupo. Sem a tabela, devolve lista vazia. */
export function useOrcamentosVeiculo() {
  return useQuery({
    queryKey: ["veiculos", "orcamentos"],
    queryFn: async (): Promise<Orcamento[]> => {
      const { data, error } = await db
        .from("veiculo_orcamentos")
        .select("*")
        .order("data", { ascending: false });
      if (error) {
        if (faltaEstruturaVeiculo(error)) return [];
        throw error;
      }
      return (data ?? []).map((o: any) => ({ ...o, valor: Number(o.valor) }));
    },
  });
}

export async function salvarItemPlano(
  veiculoId: string,
  item: string,
  dados: { intervalo_km: number | null; intervalo_meses: number | null; ativo: boolean },
) {
  const { error } = await db
    .from("veiculo_plano_manutencao")
    .upsert(
      { veiculo_id: veiculoId, item, ...dados, updated_at: new Date().toISOString() },
      { onConflict: "veiculo_id,item" },
    );
  if (error) throw error;
}

export interface DadosEvento {
  tipo: string;
  data: string;
  km: number | null;
  custo: number | null;
  descricao: string | null;
  aparecer_em_despesas: boolean;
  litros?: number | null;
  preco_litro?: number | null;
  posto?: string | null;
  tanque_cheio?: boolean | null;
  pontos?: number | null;
  data_prazo?: string | null;
}

/**
 * Registra um evento do veículo. Quando marcado e com custo, cria também a despesa espelhada
 * (categoria "Veículo") e guarda o `despesa_id` no evento, como o módulo já fazia.
 * Se o km do evento for maior que o do cadastro, atualiza o km atual do veículo.
 */
export async function registrarEventoVeiculo(
  veiculoId: string,
  dados: DadosEvento,
  userId: string | null,
): Promise<string> {
  const linha: Record<string, unknown> = {
    veiculo_id: veiculoId,
    tipo: dados.tipo,
    data: dados.data,
    km: dados.km,
    custo: dados.custo,
    descricao: dados.descricao,
    aparecer_em_despesas: dados.aparecer_em_despesas,
    criado_por: userId,
  };
  // Só manda as colunas novas quando têm valor, para os tipos antigos continuarem
  // funcionando mesmo antes de o SQL novo rodar.
  for (const campo of ["litros", "preco_litro", "posto", "tanque_cheio", "pontos", "data_prazo"] as const) {
    const valor = dados[campo];
    if (valor !== undefined && valor !== null && valor !== "") linha[campo] = valor;
  }
  const { data: evento, error } = await db.from("veiculo_eventos").insert(linha).select().single();
  if (error) throw error;

  if (dados.aparecer_em_despesas && dados.custo != null && dados.custo > 0) {
    const complemento = dados.descricao || dados.posto || "";
    const descricaoDespesa = `${labelTipoEvento(dados.tipo)}${complemento ? `: ${complemento}` : ""}`;
    const { data: despesa, error: despesaErr } = await supabase
      .from("despesas")
      .insert({
        categoria: "Veículo",
        descricao: descricaoDespesa,
        data_compra: dados.data,
        data_primeira_parcela: dados.data,
        valor_total: dados.custo,
        total_parcelas: 1,
        moeda: "BRL",
        direcao: "debito",
        tipo: "variavel",
        origem: "manual",
        created_by: userId,
      })
      .select("id")
      .single();
    if (despesaErr) throw despesaErr;
    const { error: parcelaErr } = await supabase.from("parcelas").insert({
      despesa_id: despesa.id,
      numero: 1,
      total: 1,
      valor: dados.custo,
      moeda: "BRL",
      vencimento: dados.data,
      paga: true,
      data_pagamento: dados.data,
    });
    if (parcelaErr) throw parcelaErr;
    const { error: linkErr } = await db
      .from("veiculo_eventos")
      .update({ despesa_id: despesa.id })
      .eq("id", evento.id);
    if (linkErr) throw linkErr;
  }

  if (dados.km != null) {
    // Só sobe o km do cadastro, nunca desce.
    await db.from("veiculos").update({ km_atual: dados.km }).eq("id", veiculoId).or(`km_atual.is.null,km_atual.lt.${dados.km}`);
  }
  return evento.id as string;
}

export interface DadosOrcamento {
  tipo: string;
  fornecedor: string;
  valor: number;
  data: string;
  validade: string | null;
  descricao: string | null;
}

export async function criarOrcamento(veiculoId: string, dados: DadosOrcamento): Promise<string> {
  const { data, error } = await db
    .from("veiculo_orcamentos")
    .insert({ veiculo_id: veiculoId, ...dados })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function mudarStatusOrcamento(id: string, status: "pendente" | "recusado") {
  const { error } = await db
    .from("veiculo_orcamentos")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function excluirOrcamento(id: string, documentos: { id: string; storage_path: string }[]) {
  if (documentos.length > 0) {
    await supabase.storage.from("anexos").remove(documentos.map((d) => d.storage_path));
    const { error: docErr } = await db
      .from("veiculo_documentos")
      .delete()
      .in("id", documentos.map((d) => d.id));
    if (docErr) throw docErr;
  }
  const { error } = await db.from("veiculo_orcamentos").delete().eq("id", id);
  if (error) throw error;
}

/**
 * Aprova um orçamento: cria o evento de manutenção (que pode virar despesa), marca o orçamento
 * como aprovado, leva os anexos para o evento e, se pedido, recusa os outros pendentes do mesmo serviço.
 */
export async function aprovarOrcamento(
  orcamento: OrcamentoRegra,
  opcoes: {
    data: string;
    km: number | null;
    aparecer_em_despesas: boolean;
    recusarOutrosIds: string[];
  },
  userId: string | null,
): Promise<string> {
  const descricao = [orcamento.fornecedor, orcamento.descricao].filter(Boolean).join(" · ").slice(0, 300);
  const eventoId = await registrarEventoVeiculo(
    orcamento.veiculo_id,
    {
      tipo: orcamento.tipo,
      data: opcoes.data,
      km: opcoes.km,
      custo: Number(orcamento.valor),
      descricao,
      aparecer_em_despesas: opcoes.aparecer_em_despesas,
    },
    userId,
  );
  const agora = new Date().toISOString();
  const { error } = await db
    .from("veiculo_orcamentos")
    .update({ status: "aprovado", evento_id: eventoId, updated_at: agora })
    .eq("id", orcamento.id);
  if (error) throw error;
  const { error: docErr } = await db
    .from("veiculo_documentos")
    .update({ evento_id: eventoId })
    .eq("orcamento_id", orcamento.id);
  if (docErr) throw docErr;
  if (opcoes.recusarOutrosIds.length > 0) {
    const { error: outrosErr } = await db
      .from("veiculo_orcamentos")
      .update({ status: "recusado", updated_at: agora })
      .in("id", opcoes.recusarOutrosIds);
    if (outrosErr) throw outrosErr;
  }
  return eventoId;
}

/** Envia PDF ou imagem para o bucket "anexos" e registra em veiculo_documentos. */
export async function anexarDocumentoVeiculo(
  veiculoId: string,
  file: File,
  destino: { eventoId?: string; orcamentoId?: string; tipo?: string },
  userId: string | null,
) {
  if (
    file.size > 10 * 1024 * 1024 ||
    !["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(file.type)
  ) {
    throw new Error("Envie PDF ou imagem de até 10 MB.");
  }
  const pasta = destino.orcamentoId
    ? `orcamentos/${destino.orcamentoId}`
    : destino.eventoId
      ? `eventos/${destino.eventoId}`
      : "documentos";
  const path = `veiculos/${veiculoId}/${pasta}/${crypto.randomUUID()}-${file.name.replace(/[\\/\r\n]/g, "_")}`;
  const up = await supabase.storage.from("anexos").upload(path, file, { upsert: false });
  if (up.error) throw up.error;
  const linha: Record<string, unknown> = {
    veiculo_id: veiculoId,
    nome: file.name,
    storage_path: path,
    tipo: destino.tipo ?? "orcamento",
    criado_por: userId,
  };
  if (destino.eventoId) linha["evento_id"] = destino.eventoId;
  if (destino.orcamentoId) linha["orcamento_id"] = destino.orcamentoId;
  const { error } = await db.from("veiculo_documentos").insert(linha);
  if (error) {
    await supabase.storage.from("anexos").remove([path]);
    throw error;
  }
}
