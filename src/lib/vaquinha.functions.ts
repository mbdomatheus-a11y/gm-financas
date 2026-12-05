import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  entreQuem,
  resumoDaVaquinha,
  type GastoVaquinha,
  type ModoDivisao,
  type PagamentoVaquinha,
  type ParticipanteVaquinha,
} from "@/lib/vaquinha";

/**
 * Vaquinha (05/12/2026): página pública só de leitura em /vaquinha/<token>.
 * Quem não tem conta só VÊ o resultado por esse link; não lança gasto.
 * Busca pelo token com o cliente de serviço e devolve APENAS os dados daquela vaquinha:
 * nada de e-mail, user_id, grupo ou ids do banco (os participantes saem como p1, p2...).
 */
export type VaquinhaPublica = {
  titulo: string;
  data: string | null;
  observacao: string | null;
  chavePix: string | null;
  encerrada: boolean;
  totalCentavos: number;
  participantes: { id: string; nome: string }[];
  gastos: { descricao: string; valorCentavos: number; pagoPor: string; entreQuem: string }[];
  saldos: { nome: string; pagou: number; deveu: number; saldo: number }[];
  acertos: { de: string; para: string; valorCentavos: number }[];
  pagamentos: { de: string; para: string; valorCentavos: number; feitoEm: string | null }[];
};

export const obterVaquinhaPublica = createServerFn({ method: "GET" })
  .inputValidator((v: unknown) =>
    z.object({ token: z.string().regex(/^[a-f0-9]{32,128}$/) }).parse(v),
  )
  .handler(async ({ data }): Promise<VaquinhaPublica | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    // Freio contra quem tenta adivinhar links (o token tem 64 caracteres aleatórios).
    const { aplicarLimitePorIp } = await import("@/lib/rate-limit.server");
    await aplicarLimitePorIp(db, "vaquinha-publica", 60, 10);

    const { data: v } = await db
      .from("vaquinhas")
      .select("id,titulo,data,observacao,chave_pix,encerrada")
      .eq("token", data.token)
      .maybeSingle();
    if (!v) return null;

    const [partR, gastosR, pagR] = await Promise.all([
      db
        .from("vaquinha_participantes")
        .select("id,nome,ordem,created_at")
        .eq("vaquinha_id", v.id)
        .order("ordem")
        .order("created_at"),
      db
        .from("vaquinha_gastos")
        .select(
          "id,descricao,valor_centavos,pago_por,modo,created_at,vaquinha_gasto_partes(participante_id,partes,valor_centavos)",
        )
        .eq("vaquinha_id", v.id)
        .order("created_at"),
      db
        .from("vaquinha_pagamentos")
        .select("de_id,para_id,valor_centavos,feito_em")
        .eq("vaquinha_id", v.id)
        .order("feito_em"),
    ]);
    if (partR.error || gastosR.error || pagR.error) return null;

    // Ids do banco trocados por apelidos locais (p1, p2...): a página não precisa deles.
    const apelido = new Map<string, string>();
    const participantes: ParticipanteVaquinha[] = ((partR.data ?? []) as any[]).map((p, i) => {
      apelido.set(p.id, `p${i + 1}`);
      return { id: `p${i + 1}`, nome: String(p.nome) };
    });
    const ap = (id: string) => apelido.get(id) ?? "";
    const gastos: GastoVaquinha[] = ((gastosR.data ?? []) as any[]).map((g) => ({
      // O id real só entra na conta (define para quem vai o centavo extra, igual à tela logada); não sai na resposta.
      id: String(g.id),
      descricao: String(g.descricao),
      valorCentavos: Number(g.valor_centavos),
      pagoPor: ap(g.pago_por),
      modo: g.modo as ModoDivisao,
      partes: ((g.vaquinha_gasto_partes ?? []) as any[]).map((x) => ({
        participanteId: ap(x.participante_id),
        partes: x.partes == null ? null : Number(x.partes),
        valorCentavos: x.valor_centavos == null ? null : Number(x.valor_centavos),
      })),
    }));
    const pagamentosBrutos = (pagR.data ?? []) as any[];
    const pagamentos: PagamentoVaquinha[] = pagamentosBrutos.map((p) => ({
      de: ap(p.de_id),
      para: ap(p.para_id),
      valorCentavos: Number(p.valor_centavos),
    }));

    const resumo = resumoDaVaquinha(participantes, gastos, pagamentos);
    const nome = (id: string) => participantes.find((p) => p.id === id)?.nome ?? "Alguém";

    return {
      titulo: String(v.titulo),
      data: v.data ?? null,
      observacao: v.observacao ?? null,
      chavePix: v.chave_pix ?? null,
      encerrada: !!v.encerrada,
      totalCentavos: resumo.totalCentavos,
      participantes,
      gastos: gastos.map((g) => ({
        descricao: g.descricao,
        valorCentavos: g.valorCentavos,
        pagoPor: nome(g.pagoPor),
        entreQuem: entreQuem(g, participantes),
      })),
      saldos: resumo.saldos.map((s) => ({
        nome: s.nome,
        pagou: s.pagou,
        deveu: s.deveu,
        saldo: s.saldo,
      })),
      acertos: resumo.acertos.map((a) => ({
        de: nome(a.de),
        para: nome(a.para),
        valorCentavos: a.valorCentavos,
      })),
      pagamentos: pagamentosBrutos.map((p) => ({
        de: nome(ap(p.de_id)),
        para: nome(ap(p.para_id)),
        valorCentavos: Number(p.valor_centavos),
        feitoEm: p.feito_em ?? null,
      })),
    };
  });
