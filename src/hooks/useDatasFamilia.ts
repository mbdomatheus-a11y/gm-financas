import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useModulosGlobais, usePermissoes } from "@/hooks/useAuthData";
import { useModoCliente } from "@/lib/modo-cliente";
import {
  normalizarLembretes,
  horaCurta,
  type AnimalPet,
  type DataFamilia,
  type EntradaDataFamilia,
  type VacinaPet,
  type VeiculoDatas,
} from "@/lib/datas-familia";

/**
 * 05/12/2026 (Control Tudo): Calendário da família. Tabela datas_familia (RLS por grupo).
 * Mesma regra no app: controlall/src/lib/datas-familia-dados.ts. Contas em src/lib/datas-familia.ts.
 */
export const MODULO_CALENDARIO_FAMILIA = "calendario_familia";

const tabela = () => (supabase as any).from("datas_familia");
const CAMPOS = "id,titulo,tipo,data,hora,repete_anualmente,pessoas_ids,local,observacao,lembretes_dias";

/**
 * O módulo está liberado para esta pessoa? Usa a mesma resposta do servidor que o menu usa
 * (useModulosGlobais). Exige a linha em modulos_globais com habilitado verdadeiro para ESTA pessoa:
 * sem a linha (SQL de bases ainda não rodado), em erro ou enquanto carrega, vale desligado.
 * A chave ainda não está no tipo ModuloGlobal de useAuthData.ts, por isso a leitura direta da lista.
 */
export function useCalendarioFamiliaLiberado(): boolean {
  const modulos = useModulosGlobais();
  // "Ver como cliente" (e o app do iPhone em webview): o admin só vê o que está ligado para todos.
  const modoCliente = useModoCliente();
  const linha = ((modulos.data as any[] | undefined) ?? []).find((x) => x?.modulo === MODULO_CALENDARIO_FAMILIA);
  if (modoCliente) return linha?.liberadoGeral === true;
  return linha?.habilitado === true;
}

function normalizar(l: any): DataFamilia {
  return {
    id: String(l.id),
    titulo: String(l.titulo ?? ""),
    tipo: l.tipo ?? "outro",
    data: String(l.data ?? "").slice(0, 10),
    hora: horaCurta(l.hora),
    repete_anualmente: !!l.repete_anualmente,
    pessoas_ids: Array.isArray(l.pessoas_ids) ? l.pessoas_ids.map(String) : [],
    local: l.local ?? null,
    observacao: l.observacao ?? null,
    lembretes_dias: normalizarLembretes(l.lembretes_dias),
  };
}

export function useDatasFamilia(ativo: boolean) {
  return useQuery({
    queryKey: ["datas-familia"],
    enabled: ativo,
    staleTime: 60_000,
    retry: false,
    queryFn: async (): Promise<DataFamilia[]> => {
      const { data, error } = await tabela().select(CAMPOS).order("data");
      if (error) throw error;
      return (data ?? []).map(normalizar);
    },
  });
}

export function useSalvarDataFamilia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (e: EntradaDataFamilia) => {
      const linha = {
        titulo: e.titulo.trim(),
        tipo: e.tipo,
        data: e.data,
        hora: e.hora || null,
        repete_anualmente: e.repete_anualmente,
        pessoas_ids: e.pessoas_ids,
        local: e.local?.trim() || null,
        observacao: e.observacao?.trim() || null,
        lembretes_dias: normalizarLembretes(e.lembretes_dias),
      };
      const { error } = e.id
        ? await tabela().update({ ...linha, updated_at: new Date().toISOString() }).eq("id", e.id)
        : await tabela().insert(linha);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["datas-familia"] }),
  });
}

export function useExcluirDataFamilia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await tabela().delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["datas-familia"] }),
  });
}

/**
 * Camada Pet (só leitura). Devolve null quando a pessoa não tem o módulo ou a consulta falha:
 * a camada some da tela sem quebrar nada.
 */
export function useCamadaPet(ativo: boolean): { vacinas: VacinaPet[]; animais: AnimalPet[] } | null {
  const modulos = useModulosGlobais();
  const liberado = ativo && !modulos.isLoading && modulos.habilitado("pet");
  const q = useQuery({
    queryKey: ["datas-familia-camada-pet"],
    enabled: liberado,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () => {
      const [v, a] = await Promise.all([
        (supabase as any).from("pet_vacinas").select("id,pet_id,nome,proxima_dose_em").not("proxima_dose_em", "is", null),
        (supabase as any).from("pet_animais").select("id,nome"),
      ]);
      if (v.error) throw v.error;
      if (a.error) throw a.error;
      return { vacinas: (v.data ?? []) as VacinaPet[], animais: (a.data ?? []) as AnimalPet[] };
    },
  });
  return liberado && q.isSuccess ? q.data : null;
}

/** Camada Veículo (só leitura). Mesmo cuidado da camada Pet; respeita a permissão de ver veículos. */
export function useCamadaVeiculo(ativo: boolean): VeiculoDatas[] | null {
  const modulos = useModulosGlobais();
  const { can } = usePermissoes();
  const liberado = ativo && !modulos.isLoading && modulos.habilitado("veiculo") && can("veiculos");
  const q = useQuery({
    queryKey: ["datas-familia-camada-veiculo"],
    enabled: liberado,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("veiculos")
        .select("id,nome,data_proxima_troca_oleo,data_vencimento_ipva,data_vencimento_seguro");
      if (error) throw error;
      return (data ?? []) as VeiculoDatas[];
    },
  });
  return liberado && q.isSuccess ? (q.data ?? null) : null;
}
