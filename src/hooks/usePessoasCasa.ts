import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * 05/12/2026 (Control Tudo): pessoas da casa, com ou sem conta (filhos, pais, cônjuge).
 * Base comum de Saúde, Calendário da família e outros módulos. Tabela pessoas_casa (RLS por grupo).
 * Cópia da regra no app: controlall/src/lib/pessoas-casa.ts.
 */
export type PessoaCasa = {
  id: string;
  nome: string;
  parentesco: string | null;
  nascimento: string | null;
  user_id: string | null;
  foto_path: string | null;
  observacao: string | null;
  ativo: boolean;
};
export type PessoaCasaEntrada = { nome: string; parentesco?: string | null; nascimento?: string | null; observacao?: string | null };

const tabela = () => (supabase as any).from("pessoas_casa");
const CAMPOS = "id,nome,parentesco,nascimento,user_id,foto_path,observacao,ativo";

export function usePessoasCasa() {
  return useQuery({
    queryKey: ["pessoas-casa"],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<PessoaCasa[]> => {
      const { data, error } = await tabela().select(CAMPOS).eq("ativo", true).order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useSalvarPessoaCasa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: PessoaCasaEntrada & { id?: string }) => {
      const linha = { nome: p.nome.trim(), parentesco: p.parentesco || null, nascimento: p.nascimento || null, observacao: p.observacao || null };
      const { error } = p.id ? await tabela().update({ ...linha, updated_at: new Date().toISOString() }).eq("id", p.id) : await tabela().insert(linha);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pessoas-casa"] }),
  });
}

/** Não apaga: desativa, para não quebrar registros já vinculados à pessoa. */
export function useDesativarPessoaCasa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await tabela().update({ ativo: false, updated_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pessoas-casa"] }),
  });
}
