import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type {
  GastoVaquinha,
  ModoDivisao,
  PagamentoVaquinha,
  ParteGasto,
  ParticipanteVaquinha,
} from "@/lib/vaquinha";

/**
 * 05/12/2026 (Control Tudo): Vaquinha, rateio de despesas entre amigos. Tabelas vaquinhas, vaquinha_participantes,
 * vaquinha_gastos, vaquinha_gasto_partes e vaquinha_pagamentos (RLS por grupo; SQL em docs/sql/2026-12-05-vaquinha.sql).
 * Regras de cálculo em src/lib/vaquinha.ts. Mesmos dados no app: controlall/src/lib/vaquinha-dados.ts.
 */
export type Vaquinha = {
  id: string;
  titulo: string;
  data: string;
  observacao: string | null;
  chave_pix: string | null;
  token: string;
  encerrada: boolean;
  created_at: string;
};
export type ParticipanteLinha = ParticipanteVaquinha & {
  user_id: string | null;
  despesa_id: string | null;
  despesa_valor_centavos: number | null;
};
export type PagamentoLinha = PagamentoVaquinha & { id: string; feitoEm: string | null };
export type VaquinhaCompleta = {
  vaquinha: Vaquinha;
  participantes: ParticipanteLinha[];
  gastos: GastoVaquinha[];
  pagamentos: PagamentoLinha[];
};
export type GastoEntrada = {
  id?: string;
  descricao: string;
  valorCentavos: number;
  pagoPor: string;
  modo: ModoDivisao;
  partes: ParteGasto[];
};

const db = () => supabase as any;
const CAMPOS = "id,titulo,data,observacao,chave_pix,token,encerrada,created_at";
export const SQL_VAQUINHA = "Rode o SQL docs/sql/2026-12-05-vaquinha.sql para usar a Vaquinha.";

/** Tabela ainda não criada no banco vira uma mensagem que o admin entende. */
function traduzir(error: any): Error {
  const msg = String(error?.message ?? error ?? "");
  if (
    error?.code === "42P01" ||
    error?.code === "PGRST205" ||
    /does not exist|schema cache/i.test(msg)
  )
    return new Error(SQL_VAQUINHA);
  if (error?.code === "23503")
    return new Error(
      "Essa pessoa já aparece em gastos ou pagamentos. Apague esses lançamentos antes.",
    );
  return new Error(msg || "Não foi possível concluir.");
}

export function useVaquinhas(ativo = true) {
  return useQuery({
    queryKey: ["vaquinhas"],
    enabled: ativo,
    queryFn: async (): Promise<Vaquinha[]> => {
      const { data, error } = await db()
        .from("vaquinhas")
        .select(CAMPOS)
        .order("encerrada")
        .order("data", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw traduzir(error);
      return data ?? [];
    },
  });
}

export function useVaquinha(id: string | null) {
  return useQuery({
    queryKey: ["vaquinha", id],
    enabled: !!id,
    queryFn: async (): Promise<VaquinhaCompleta | null> => {
      const [v, part, gastos, pags] = await Promise.all([
        db().from("vaquinhas").select(CAMPOS).eq("id", id).maybeSingle(),
        db()
          .from("vaquinha_participantes")
          .select("id,nome,user_id,ordem,despesa_id,despesa_valor_centavos,created_at")
          .eq("vaquinha_id", id)
          .order("ordem")
          .order("created_at"),
        db()
          .from("vaquinha_gastos")
          .select(
            "id,descricao,valor_centavos,pago_por,modo,created_at,vaquinha_gasto_partes(participante_id,partes,valor_centavos)",
          )
          .eq("vaquinha_id", id)
          .order("created_at"),
        db()
          .from("vaquinha_pagamentos")
          .select("id,de_id,para_id,valor_centavos,feito_em")
          .eq("vaquinha_id", id)
          .order("feito_em"),
      ]);
      const erro = v.error || part.error || gastos.error || pags.error;
      if (erro) throw traduzir(erro);
      if (!v.data) return null;
      return {
        vaquinha: v.data as Vaquinha,
        participantes: ((part.data ?? []) as any[]).map((p) => ({
          id: p.id,
          nome: p.nome,
          user_id: p.user_id ?? null,
          despesa_id: p.despesa_id ?? null,
          despesa_valor_centavos:
            p.despesa_valor_centavos == null ? null : Number(p.despesa_valor_centavos),
        })),
        gastos: ((gastos.data ?? []) as any[]).map((g) => ({
          id: g.id,
          descricao: g.descricao,
          valorCentavos: Number(g.valor_centavos),
          pagoPor: g.pago_por,
          modo: g.modo as ModoDivisao,
          partes: ((g.vaquinha_gasto_partes ?? []) as any[]).map((x) => ({
            participanteId: x.participante_id,
            partes: x.partes == null ? null : Number(x.partes),
            valorCentavos: x.valor_centavos == null ? null : Number(x.valor_centavos),
          })),
        })),
        pagamentos: ((pags.data ?? []) as any[]).map((p) => ({
          id: p.id,
          de: p.de_id,
          para: p.para_id,
          valorCentavos: Number(p.valor_centavos),
          feitoEm: p.feito_em ?? null,
        })),
      };
    },
  });
}

/** Todas as ações da Vaquinha. Cada uma recarrega a lista e a vaquinha aberta. */
export function useAcoesVaquinha() {
  const qc = useQueryClient();
  const recarregar = () => {
    void qc.invalidateQueries({ queryKey: ["vaquinhas"] });
    void qc.invalidateQueries({ queryKey: ["vaquinha"] });
  };
  const useAcao = <T>(fn: (entrada: T) => Promise<unknown>) =>
    useMutation({ mutationFn: fn, onSuccess: recarregar });

  return {
    /** Cria a vaquinha e já coloca quem criou como primeiro participante (com o user_id, para o vínculo com Finanças). */
    criar: useMutation({
      mutationFn: async (e: {
        titulo: string;
        data: string;
        observacao?: string | null;
        chavePix?: string | null;
        meuNome: string;
        userId: string | null;
      }) => {
        const { data, error } = await db()
          .from("vaquinhas")
          .insert({
            titulo: e.titulo.trim(),
            data: e.data,
            observacao: e.observacao?.trim() || null,
            chave_pix: e.chavePix?.trim() || null,
          })
          .select("id")
          .single();
        if (error) throw traduzir(error);
        const { error: e2 } = await db()
          .from("vaquinha_participantes")
          .insert({
            vaquinha_id: data.id,
            nome: e.meuNome.trim() || "Eu",
            user_id: e.userId,
            ordem: 0,
          });
        if (e2) throw traduzir(e2);
        return data.id as string;
      },
      onSuccess: recarregar,
    }),
    editar: useAcao(
      async (e: {
        id: string;
        titulo: string;
        data: string;
        observacao?: string | null;
        chavePix?: string | null;
      }) => {
        const { error } = await db()
          .from("vaquinhas")
          .update({
            titulo: e.titulo.trim(),
            data: e.data,
            observacao: e.observacao?.trim() || null,
            chave_pix: e.chavePix?.trim() || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", e.id);
        if (error) throw traduzir(error);
      },
    ),
    encerrar: useAcao(async (e: { id: string; encerrada: boolean }) => {
      const agora = new Date().toISOString();
      const { error } = await db()
        .from("vaquinhas")
        .update({
          encerrada: e.encerrada,
          encerrada_em: e.encerrada ? agora : null,
          updated_at: agora,
        })
        .eq("id", e.id);
      if (error) throw traduzir(error);
    }),
    excluir: useAcao(async (id: string) => {
      const { error } = await db().from("vaquinhas").delete().eq("id", id);
      if (error) throw traduzir(error);
    }),
    adicionarParticipante: useAcao(
      async (e: { vaquinhaId: string; nome: string; ordem: number }) => {
        const { error } = await db()
          .from("vaquinha_participantes")
          .insert({ vaquinha_id: e.vaquinhaId, nome: e.nome.trim(), ordem: e.ordem });
        if (error) throw traduzir(error);
      },
    ),
    renomearParticipante: useAcao(async (e: { id: string; nome: string }) => {
      const { error } = await db()
        .from("vaquinha_participantes")
        .update({ nome: e.nome.trim() })
        .eq("id", e.id);
      if (error) throw traduzir(error);
    }),
    /** "Sou eu": liga ou desliga o participante à conta de quem está usando (um por vaquinha). */
    marcarSouEu: useAcao(
      async (e: { vaquinhaId: string; participanteId: string | null; userId: string }) => {
        const { error } = await db()
          .from("vaquinha_participantes")
          .update({ user_id: null })
          .eq("vaquinha_id", e.vaquinhaId)
          .eq("user_id", e.userId);
        if (error) throw traduzir(error);
        if (!e.participanteId) return;
        const { error: e2 } = await db()
          .from("vaquinha_participantes")
          .update({ user_id: e.userId })
          .eq("id", e.participanteId);
        if (e2) throw traduzir(e2);
      },
    ),
    removerParticipante: useAcao(async (id: string) => {
      const { error } = await db().from("vaquinha_participantes").delete().eq("id", id);
      if (error) throw traduzir(error);
    }),
    /** Salva o gasto e troca as linhas de quem divide (modo "todos" não guarda linhas). */
    salvarGasto: useAcao(async (e: { vaquinhaId: string; gasto: GastoEntrada }) => {
      const g = e.gasto;
      const linha = {
        descricao: g.descricao.trim(),
        valor_centavos: g.valorCentavos,
        pago_por: g.pagoPor,
        modo: g.modo,
      };
      let gastoId = g.id;
      if (gastoId) {
        const { error } = await db().from("vaquinha_gastos").update(linha).eq("id", gastoId);
        if (error) throw traduzir(error);
        const { error: e2 } = await db()
          .from("vaquinha_gasto_partes")
          .delete()
          .eq("gasto_id", gastoId);
        if (e2) throw traduzir(e2);
      } else {
        const { data, error } = await db()
          .from("vaquinha_gastos")
          .insert({ ...linha, vaquinha_id: e.vaquinhaId })
          .select("id")
          .single();
        if (error) throw traduzir(error);
        gastoId = data.id as string;
      }
      const partes = g.modo === "todos" ? [] : g.partes;
      if (partes.length > 0) {
        const { error } = await db()
          .from("vaquinha_gasto_partes")
          .insert(
            partes.map((p) => ({
              gasto_id: gastoId,
              participante_id: p.participanteId,
              partes: g.modo === "partes" ? (p.partes ?? 0) : null,
              valor_centavos: g.modo === "valor" ? (p.valorCentavos ?? 0) : null,
            })),
          );
        if (error) throw traduzir(error);
      }
    }),
    excluirGasto: useAcao(async (id: string) => {
      const { error } = await db().from("vaquinha_gastos").delete().eq("id", id);
      if (error) throw traduzir(error);
    }),
    /** Marca um acerto como feito. Só registro: o Control ALL não movimenta dinheiro. */
    marcarPago: useAcao(
      async (e: { vaquinhaId: string; de: string; para: string; valorCentavos: number }) => {
        const { error } = await db().from("vaquinha_pagamentos").insert({
          vaquinha_id: e.vaquinhaId,
          de_id: e.de,
          para_id: e.para,
          valor_centavos: e.valorCentavos,
        });
        if (error) throw traduzir(error);
      },
    ),
    desfazerPagamento: useAcao(async (id: string) => {
      const { error } = await db().from("vaquinha_pagamentos").delete().eq("id", id);
      if (error) throw traduzir(error);
    }),
    /**
     * Vínculo com Finanças, no mesmo padrão do Veículo (evento que vira despesa): cria uma despesa comum
     * com uma parcela paga e guarda o id no participante, para não lançar duas vezes.
     */
    lancarMinhaParte: useMutation({
      mutationFn: async (e: {
        participanteId: string;
        titulo: string;
        data: string;
        valorCentavos: number;
        userId: string | null;
      }) => {
        const valor = e.valorCentavos / 100;
        const { data: despesa, error } = await supabase
          .from("despesas")
          .insert({
            categoria: "Lazer",
            descricao: `Vaquinha: ${e.titulo}`,
            data_compra: e.data,
            data_primeira_parcela: e.data,
            valor_total: valor,
            total_parcelas: 1,
            moeda: "BRL",
            direcao: "debito",
            tipo: "variavel",
            origem: "manual",
            created_by: e.userId,
          } as any)
          .select("id")
          .single();
        if (error) throw error;
        const { error: e2 } = await supabase.from("parcelas").insert({
          despesa_id: despesa.id,
          numero: 1,
          total: 1,
          valor,
          moeda: "BRL",
          vencimento: e.data,
          paga: true,
          data_pagamento: e.data,
        } as any);
        if (e2) throw e2;
        const { error: e3 } = await db()
          .from("vaquinha_participantes")
          .update({ despesa_id: despesa.id, despesa_valor_centavos: e.valorCentavos })
          .eq("id", e.participanteId);
        if (e3) throw traduzir(e3);
      },
      onSuccess: () => {
        recarregar();
        void qc.invalidateQueries({ queryKey: ["despesas"] });
      },
    }),
    removerMinhaParte: useMutation({
      mutationFn: async (e: { participanteId: string; despesaId: string }) => {
        const { error } = await supabase.from("despesas").delete().eq("id", e.despesaId);
        if (error) throw error;
        const { error: e2 } = await db()
          .from("vaquinha_participantes")
          .update({ despesa_id: null, despesa_valor_centavos: null })
          .eq("id", e.participanteId);
        if (e2) throw traduzir(e2);
      },
      onSuccess: () => {
        recarregar();
        void qc.invalidateQueries({ queryKey: ["despesas"] });
      },
    }),
  };
}
