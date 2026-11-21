import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { agruparProdutos, type ItemComprado } from "@/lib/historico-precos";

/** Itens bipados do grupo, mais novos primeiro, e o agrupamento por produto. */
export function useHistoricoPrecos() {
  const q = useQuery({
    queryKey: ["itens-comprados"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("itens_comprados")
        .select("*")
        .order("data_compra", { ascending: false })
        .limit(5000);
      if (error) throw error;
      return ((data ?? []) as any[]).map((r) => ({
        ...r,
        quantidade: Number(r.quantidade) || 1,
        valor_unitario: Number(r.valor_unitario) || 0,
        valor_unitario_original: Number(r.valor_unitario_original) || 0,
        valor_total: Number(r.valor_total) || 0,
      })) as ItemComprado[];
    },
    retry: false,
  });
  const itens = q.data ?? [];
  const produtos = useMemo(() => agruparProdutos(itens), [itens]);
  return { itens, produtos, carregando: q.isLoading };
}
