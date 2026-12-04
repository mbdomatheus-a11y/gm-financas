import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * 04/12/2026 (plano de performance, fase 1): os dados pesados (despesas, parcelas, receitas, cartões,
 * bancos, categorias) ficam em cache por 10 minutos em vez de 30 segundos. Para a tela não ficar
 * desatualizada, este vigia lê a tabela dados_versao (um número por grupo, que o banco aumenta por
 * gatilho a cada lançamento) e só manda recarregar quando o número muda. É uma consulta de uma linha
 * no lugar de baixar o histórico inteiro a cada volta para a aba. O app já usa a mesma tabela no Início.
 */
export const CACHE_DADOS_MS = 10 * 60_000;

const CHAVES_DE_DADOS = new Set(["despesas", "parcelas", "receitas", "cartoes", "bancos", "categorias", "fatura-mes"]);

export function useVersaoDados(pathname: string) {
  const qc = useQueryClient();
  const { data: versao } = useQuery({
    queryKey: ["dados-versao"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("dados_versao").select("versao").maybeSingle();
      // Sem conseguir ler a versão, devolve um valor sempre novo: as telas recarregam como antes.
      if (error) return -Date.now();
      return Number(data?.versao ?? 0);
    },
    staleTime: 15_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: 0,
  });

  const anterior = useRef<number | null>(null);
  useEffect(() => {
    if (versao === undefined) return;
    if (anterior.current !== null && anterior.current !== versao) {
      void qc.invalidateQueries({ predicate: (q) => CHAVES_DE_DADOS.has(String(q.queryKey[0])) });
    }
    anterior.current = versao;
  }, [versao, qc]);

  // Ao trocar de tela confere a versão de novo (só se a última leitura tiver mais de 15 segundos).
  useEffect(() => {
    void qc.refetchQueries({ queryKey: ["dados-versao"], stale: true });
  }, [pathname, qc]);
}
