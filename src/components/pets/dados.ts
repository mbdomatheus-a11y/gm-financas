import { supabase } from "@/integrations/supabase/client";
import {
  AVISO_RACAO_PADRAO_DIAS,
  calcularRacao,
  dataBR,
  formatarKg,
  hojeISO,
  labelConsulta,
  labelCuidado,
  proximaData,
  type TipoConsulta,
  type TipoCuidado,
  type UnidadeRepeticao,
} from "@/lib/pet-regras";

// Dados do módulo Pet. Mesmas tabelas do app (pet_animais, pet_vacinas, pet_cuidados, pet_racoes,
// pet_pesos, pet_consultas) e mesmo corpo de controlall/src/lib/pets.ts: ao mudar um, mude o outro.
// Regras de cálculo: @/lib/pet-regras (cópia idêntica do app).
// O cliente tipado não conhece as tabelas e colunas novas, por isso o `any`.

const db: any = supabase;

export type ArquivoPet = File;

async function contexto(): Promise<{ userId: string; grupoId: string }> {
  const { data: sessao } = await supabase.auth.getSession();
  const userId = sessao.session?.user.id;
  if (!userId) throw new Error("Sessão expirada. Entre de novo.");
  const { data, error } = await db.from("profiles").select("grupo_id").eq("id", userId).single();
  if (error) throw error;
  if (!data?.grupo_id) throw new Error("Seu usuário ainda não está em um grupo.");
  return { userId, grupoId: data.grupo_id as string };
}

async function lerArquivo(a: ArquivoPet) {
  return { mime: a.type, nome: a.name, corpo: a, tamanho: a.size };
}

export const SUGESTOES_VACINA: Record<string, string[]> = {
  Cão: ["Múltipla canina", "Antirrábica", "Gripe canina", "Giárdia", "Bordetella"],
  Gato: ["Múltipla felina", "Antirrábica", "FeLV"],
};

export type Pet = {
  id: string;
  grupo_id: string;
  nome: string;
  especie: string;
  raca: string | null;
  nascimento: string | null;
  sexo: string | null;
  pelagem: string | null;
  restricoes: string | null;
  observacao: string | null;
  foto_path: string | null;
  castrado: boolean | null;
  microchip: string | null;
  peso_atual_kg: number | null;
};

export type Vacina = {
  id: string;
  pet_id: string;
  grupo_id: string;
  nome: string;
  aplicada_em: string | null;
  proxima_dose_em: string | null;
  fabricante: string | null;
  lote: string | null;
  validade_em: string | null;
  veterinario: string | null;
  crmv: string | null;
  observacao: string | null;
  origem: string;
  valor: number | null;
  despesa_id: string | null;
};

export type Cuidado = {
  id: string;
  pet_id: string;
  tipo: TipoCuidado;
  produto: string | null;
  feito_em: string;
  repete_cada: number | null;
  repete_unidade: UnidadeRepeticao | null;
  proxima_em: string | null;
  valor: number | null;
  despesa_id: string | null;
  observacao: string | null;
};

export type Racao = {
  id: string;
  pet_id: string;
  marca: string;
  peso_pacote_kg: number | null;
  consumo_dia_g: number | null;
  aberta_em: string;
  encerrada_em: string | null;
  termino_previsto: string | null;
  aviso_dias: number;
  valor: number | null;
  despesa_id: string | null;
  observacao: string | null;
};

export type Peso = {
  id: string;
  pet_id: string;
  data: string;
  peso_kg: number;
  observacao: string | null;
};

export type Consulta = {
  id: string;
  pet_id: string;
  tipo: TipoConsulta;
  data: string;
  veterinario: string | null;
  motivo: string | null;
  valor: number | null;
  anexo_path: string | null;
  anexo_nome: string | null;
  despesa_id: string | null;
  observacao: string | null;
};

export type DadosPets = {
  pets: Pet[];
  vacinas: Vacina[];
  cuidados: Cuidado[];
  racoes: Racao[];
  pesos: Peso[];
  consultas: Consulta[];
  /** Verdadeiro quando as tabelas novas (docs/sql/2026-12-05-pet.sql) ainda não existem no banco. */
  faltaBanco: boolean;
};

const num = (v: unknown): number | null =>
  v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v);
const txt = (v: string | null | undefined): string | null => (v ?? "").trim() || null;

export async function carregarPets(): Promise<DadosPets> {
  const [pets, vacinas] = await Promise.all([
    db.from("pet_animais").select("*").order("nome"),
    db.from("pet_vacinas").select("*").order("proxima_dose_em"),
  ]);
  if (pets.error) throw pets.error;
  if (vacinas.error) throw vacinas.error;
  let faltaBanco = false;
  const tolerante = async (
    consulta: PromiseLike<{ data: any[] | null; error: any }>,
  ): Promise<any[]> => {
    const { data, error } = await consulta;
    if (error) {
      faltaBanco = true;
      return [];
    }
    return data ?? [];
  };
  const [cuidados, racoes, pesos, consultas] = await Promise.all([
    tolerante(db.from("pet_cuidados").select("*").order("feito_em", { ascending: false })),
    tolerante(db.from("pet_racoes").select("*").order("aberta_em", { ascending: false })),
    tolerante(db.from("pet_pesos").select("*").order("data", { ascending: true })),
    tolerante(db.from("pet_consultas").select("*").order("data", { ascending: false })),
  ]);
  return {
    pets: (pets.data ?? []).map((p: any) => ({
      ...p,
      peso_atual_kg: num(p.peso_atual_kg),
      castrado: p.castrado ?? null,
      microchip: p.microchip ?? null,
      foto_path: p.foto_path ?? null,
    })),
    vacinas: (vacinas.data ?? []).map((v: any) => ({
      ...v,
      valor: num(v.valor),
      despesa_id: v.despesa_id ?? null,
    })),
    cuidados: cuidados.map((c: any) => ({ ...c, valor: num(c.valor) })),
    racoes: racoes.map((r: any) => ({
      ...r,
      peso_pacote_kg: num(r.peso_pacote_kg),
      consumo_dia_g: num(r.consumo_dia_g),
      valor: num(r.valor),
      aviso_dias: num(r.aviso_dias) ?? 7,
    })),
    pesos: pesos.map((p: any) => ({ ...p, peso_kg: Number(p.peso_kg) })),
    consultas: consultas.map((c: any) => ({ ...c, valor: num(c.valor) })),
    faltaBanco,
  };
}

// ---------- Despesa espelhada (mesmo padrão do módulo Veículo) ----------

async function criarDespesaPet(descricao: string, data: string, valor: number): Promise<string> {
  const { userId, grupoId } = await contexto();
  const { data: despesa, error } = await db
    .from("despesas")
    .insert({
      categoria: "Pet",
      descricao,
      data_compra: data,
      data_primeira_parcela: data,
      valor_total: valor,
      total_parcelas: 1,
      moeda: "BRL",
      direcao: "debito",
      tipo: "variavel",
      origem: "manual",
      grupo_id: grupoId,
      created_by: userId,
    })
    .select("id")
    .single();
  if (error) throw error;
  const { error: erroParcela } = await db.from("parcelas").insert({
    despesa_id: despesa.id,
    numero: 1,
    total: 1,
    valor,
    moeda: "BRL",
    vencimento: data,
    paga: true,
    data_pagamento: data,
  });
  if (erroParcela) throw erroParcela;
  return despesa.id as string;
}

/** Lança a despesa (se pedido e houver valor) e grava o vínculo no registro do pet. */
async function espelharDespesa(
  tabela: string,
  registroId: string,
  lancar: boolean,
  descricao: string,
  data: string | null,
  valor: number | null,
) {
  if (!lancar || !data || valor == null || !(valor > 0)) return;
  const despesaId = await criarDespesaPet(descricao, data, valor);
  const { error } = await db.from(tabela).update({ despesa_id: despesaId }).eq("id", registroId);
  if (error) throw error;
}

async function excluirComDespesa(
  tabela: string,
  registro: { id: string; despesa_id?: string | null },
) {
  if (registro.despesa_id) {
    const { error } = await db.from("despesas").delete().eq("id", registro.despesa_id);
    if (error) throw error;
  }
  const { error } = await db.from(tabela).delete().eq("id", registro.id);
  if (error) throw error;
}

// ---------- Arquivos (bucket "anexos", pasta pets/<pet_id>/) ----------

async function enviarArquivo(
  petId: string,
  pasta: string,
  arquivo: ArquivoPet,
  soImagem: boolean,
): Promise<{ path: string; nome: string }> {
  const { mime, nome, corpo, tamanho } = await lerArquivo(arquivo);
  const aceito = soImagem
    ? /^image\/(jpeg|png|webp)$/
    : /^image\/(jpeg|png|webp)$|^application\/pdf$/;
  if (!aceito.test(mime))
    throw new Error(
      soImagem ? "Envie uma imagem (JPG, PNG ou WEBP)." : "Envie PDF ou imagem (JPG, PNG ou WEBP).",
    );
  if (!tamanho || tamanho > 10 * 1024 * 1024) throw new Error("Arquivo vazio ou maior que 10 MB.");
  const limpo = nome.replace(/[\\/\r\n]/g, "_").slice(0, 120);
  const path = `pets/${petId}/${pasta}/${Date.now()}-${Math.random().toString(36).slice(2)}-${limpo}`;
  const { error } = await db.storage
    .from("anexos")
    .upload(path, corpo, { contentType: mime, upsert: false });
  if (error) throw new Error(`Não foi possível enviar o arquivo: ${error.message}`);
  return { path, nome: limpo };
}

export async function urlArquivoPet(path: string, segundos = 3600): Promise<string> {
  const { data, error } = await db.storage.from("anexos").createSignedUrl(path, segundos);
  if (error || !data?.signedUrl) throw new Error("Não foi possível abrir o arquivo.");
  return data.signedUrl as string;
}

/** Links temporários das fotos dos pets (id do pet para URL). Falha de um pet não derruba os outros. */
export async function urlsFotos(pets: Pet[]): Promise<Record<string, string>> {
  const r: Record<string, string> = {};
  await Promise.all(
    pets
      .filter((p) => p.foto_path)
      .map(async (p) => {
        try {
          r[p.id] = await urlArquivoPet(p.foto_path as string);
        } catch {
          // sem foto: a tela mostra o ícone padrão
        }
      }),
  );
  return r;
}

export async function enviarFotoPet(pet: Pet, arquivo: ArquivoPet) {
  const { path } = await enviarArquivo(pet.id, "foto", arquivo, true);
  const { error } = await db.from("pet_animais").update({ foto_path: path }).eq("id", pet.id);
  if (error) {
    await db.storage.from("anexos").remove([path]);
    throw error;
  }
  if (pet.foto_path) await db.storage.from("anexos").remove([pet.foto_path]);
}

// ---------- Perfil ----------

export type PetEntrada = {
  nome: string;
  especie: string;
  raca: string;
  pelagem: string;
  nascimento: string; // AAAA-MM-DD ou vazio
  sexo: "nao_informado" | "macho" | "femea";
  castrado: "nao_informado" | "sim" | "nao";
  microchip: string;
  peso_atual_kg: number | null;
  restricoes: string;
  observacao: string;
};

/** Salva o perfil e devolve o id do pet. Peso novo no perfil também entra no histórico de peso. */
export async function salvarPet(f: PetEntrada, atual?: Pet | null): Promise<string> {
  if (!f.nome.trim()) throw new Error("Informe o nome do pet.");
  if (f.peso_atual_kg != null && !(f.peso_atual_kg > 0)) throw new Error("Confira o peso.");
  const dados = {
    nome: f.nome.trim(),
    especie: f.especie.trim() || "Cão",
    raca: txt(f.raca),
    pelagem: txt(f.pelagem),
    nascimento: f.nascimento || null,
    sexo: f.sexo === "nao_informado" ? null : f.sexo,
    castrado: f.castrado === "nao_informado" ? null : f.castrado === "sim",
    microchip: txt(f.microchip),
    peso_atual_kg: f.peso_atual_kg,
    restricoes: txt(f.restricoes),
    observacao: txt(f.observacao),
  };
  let id = atual?.id ?? "";
  let grupoId = atual?.grupo_id ?? "";
  if (atual) {
    const { error } = await db.from("pet_animais").update(dados).eq("id", atual.id);
    if (error) throw error;
  } else {
    grupoId = (await contexto()).grupoId;
    const { data, error } = await db
      .from("pet_animais")
      .insert({ ...dados, grupo_id: grupoId })
      .select("id")
      .single();
    if (error) throw error;
    id = data.id as string;
  }
  if (f.peso_atual_kg != null && f.peso_atual_kg !== (atual?.peso_atual_kg ?? null)) {
    // O histórico é um extra: se a tabela ainda não existir, o perfil continua salvo.
    await db
      .from("pet_pesos")
      .insert({ pet_id: id, grupo_id: grupoId, data: hojeISO(), peso_kg: f.peso_atual_kg });
  }
  return id;
}

/** Exclui o pet. Vacinas, cuidados, ração, pesos e consultas saem junto; despesas já lançadas ficam em Finanças. */
export async function excluirPet(pet: Pet) {
  const { data: arquivos } = await db
    .from("pet_consultas")
    .select("anexo_path")
    .eq("pet_id", pet.id);
  const caminhos = [pet.foto_path, ...((arquivos ?? []) as any[]).map((a) => a.anexo_path)].filter(
    Boolean,
  );
  const { error: e1 } = await db.from("pet_vacinas").delete().eq("pet_id", pet.id);
  if (e1) throw e1;
  const { error } = await db.from("pet_animais").delete().eq("id", pet.id);
  if (error) throw error;
  if (caminhos.length) await db.storage.from("anexos").remove(caminhos);
}

// ---------- Vacinas ----------

export type VacinaEntrada = {
  nome: string;
  fabricante: string;
  lote: string;
  validade_em: string;
  aplicada_em: string;
  proxima_dose_em: string;
  veterinario: string;
  crmv: string;
  observacao: string;
  valor: number | null;
  lancarDespesa: boolean;
  origem?: "manual" | "imagem";
};

export async function salvarVacina(pet: Pet, f: VacinaEntrada) {
  if (!f.nome.trim()) throw new Error("Informe a vacina.");
  const base = {
    pet_id: pet.id,
    grupo_id: pet.grupo_id,
    nome: f.nome.trim(),
    fabricante: txt(f.fabricante),
    lote: txt(f.lote),
    validade_em: f.validade_em || null,
    aplicada_em: f.aplicada_em || null,
    proxima_dose_em: f.proxima_dose_em || null,
    veterinario: txt(f.veterinario),
    crmv: txt(f.crmv),
    observacao: txt(f.observacao),
    origem: f.origem ?? "manual",
    revisada_em: new Date().toISOString(),
  };
  // A coluna valor é nova: só vai no insert quando preenchida, para o cadastro simples funcionar antes do SQL.
  const { data, error } = await db
    .from("pet_vacinas")
    .insert(f.valor != null ? { ...base, valor: f.valor } : base)
    .select("id")
    .single();
  if (error) throw error;
  await espelharDespesa(
    "pet_vacinas",
    data.id,
    f.lancarDespesa,
    `Vacina ${base.nome} (${pet.nome})`,
    base.aplicada_em,
    f.valor,
  );
}

export async function excluirVacina(v: Vacina) {
  await excluirComDespesa("pet_vacinas", v);
}

// ---------- Cuidados recorrentes ----------

export type CuidadoEntrada = {
  tipo: TipoCuidado;
  produto: string;
  feito_em: string;
  repete_cada: number | null;
  repete_unidade: UnidadeRepeticao;
  valor: number | null;
  observacao: string;
  lancarDespesa: boolean;
};

export async function salvarCuidado(pet: Pet, f: CuidadoEntrada) {
  if (!f.feito_em) throw new Error("Informe a data.");
  if (f.tipo === "outro" && !f.produto.trim()) throw new Error("Diga qual é o cuidado.");
  const repete = f.repete_cada != null && f.repete_cada > 0 ? Math.round(f.repete_cada) : null;
  const { data, error } = await db
    .from("pet_cuidados")
    .insert({
      pet_id: pet.id,
      grupo_id: pet.grupo_id,
      tipo: f.tipo,
      produto: txt(f.produto),
      feito_em: f.feito_em,
      repete_cada: repete,
      repete_unidade: repete ? f.repete_unidade : null,
      proxima_em: proximaData(f.feito_em, repete, f.repete_unidade),
      valor: f.valor,
      observacao: txt(f.observacao),
    })
    .select("id")
    .single();
  if (error) throw error;
  const rotulo = `${labelCuidado(f.tipo)}${f.produto.trim() ? `: ${f.produto.trim()}` : ""} (${pet.nome})`;
  await espelharDespesa("pet_cuidados", data.id, f.lancarDespesa, rotulo, f.feito_em, f.valor);
}

export async function excluirCuidado(c: Cuidado) {
  await excluirComDespesa("pet_cuidados", c);
}

// ---------- Ração ----------

export type RacaoEntrada = {
  marca: string;
  peso_pacote_kg: number | null;
  consumo_dia_g: number | null;
  aberta_em: string;
  aviso_dias: number | null;
  valor: number | null;
  observacao: string;
  lancarDespesa: boolean;
};

function validarRacao(f: RacaoEntrada) {
  if (!f.marca.trim()) throw new Error("Informe a marca da ração.");
  if (!f.aberta_em) throw new Error("Informe a data em que abriu o pacote.");
  if (!(Number(f.peso_pacote_kg) > 0)) throw new Error("Informe o peso do pacote em kg.");
  if (!(Number(f.consumo_dia_g) > 0)) throw new Error("Informe o consumo por dia em gramas.");
}

function camposRacao(f: RacaoEntrada) {
  const aviso =
    f.aviso_dias != null && f.aviso_dias >= 0 ? Math.round(f.aviso_dias) : AVISO_RACAO_PADRAO_DIAS;
  return {
    marca: f.marca.trim(),
    peso_pacote_kg: f.peso_pacote_kg,
    consumo_dia_g: f.consumo_dia_g,
    aberta_em: f.aberta_em,
    aviso_dias: aviso,
    termino_previsto: calcularRacao({ ...f, aviso_dias: aviso }).terminoPrevisto,
    valor: f.valor,
    observacao: txt(f.observacao),
  };
}

/** Abre um pacote novo. O pacote que estava em uso é encerrado na mesma data e vira histórico de consumo. */
export async function abrirPacoteRacao(pet: Pet, f: RacaoEntrada) {
  validarRacao(f);
  const { data, error } = await db
    .from("pet_racoes")
    .insert({ pet_id: pet.id, grupo_id: pet.grupo_id, ...camposRacao(f) })
    .select("id")
    .single();
  if (error) throw error;
  // Só encerra o anterior depois que o novo foi gravado, para nunca ficar sem pacote em uso.
  const { error: erroFechar } = await db
    .from("pet_racoes")
    .update({ encerrada_em: f.aberta_em })
    .eq("pet_id", pet.id)
    .is("encerrada_em", null)
    .neq("id", data.id);
  if (erroFechar) throw erroFechar;
  await espelharDespesa(
    "pet_racoes",
    data.id,
    f.lancarDespesa,
    `Ração ${f.marca.trim()} ${formatarKg(f.peso_pacote_kg)} (${pet.nome})`,
    f.aberta_em,
    f.valor,
  );
}

/** Corrige o pacote em uso (consumo, antecedência do aviso, marca, peso, data). */
export async function atualizarRacao(racao: Racao, f: RacaoEntrada) {
  validarRacao(f);
  const { error } = await db.from("pet_racoes").update(camposRacao(f)).eq("id", racao.id);
  if (error) throw error;
}

export async function excluirRacao(r: Racao) {
  await excluirComDespesa("pet_racoes", r);
}

/** Texto do item na Lista de compras. */
export function nomeItemRacao(pet: Pet, r: Racao): string {
  return `Ração ${r.marca}${r.peso_pacote_kg ? ` ${formatarKg(r.peso_pacote_kg)}` : ""} (${pet.nome})`;
}

/**
 * Põe a ração na Lista de compras (tabela lista_compras, mesmos campos que a tela da lista grava).
 * Devolve false se já houver item igual ainda não comprado.
 */
export async function racaoNaListaDeCompras(pet: Pet, r: Racao): Promise<boolean> {
  const nome = nomeItemRacao(pet, r);
  const { data: iguais, error: erroBusca } = await db
    .from("lista_compras")
    .select("id")
    .eq("nome", nome)
    .eq("comprado", false)
    .limit(1);
  if (erroBusca) throw erroBusca;
  if ((iguais ?? []).length > 0) return false;
  const { userId } = await contexto();
  const calc = calcularRacao(r);
  const hoje = hojeISO();
  const { error } = await db.from("lista_compras").insert({
    nome,
    categoria: "outros",
    lista: "compras",
    quantidade: 1,
    valor_estimado: r.valor && r.valor > 0 ? r.valor : null,
    horizonte: "imediato",
    alerta_em: calc.comprarAPartirDe && calc.comprarAPartirDe > hoje ? calc.comprarAPartirDe : null,
    aprovacoes_necessarias: 0,
    created_by: userId,
    observacao: calc.terminoPrevisto
      ? `Pacote atual deve acabar em ${dataBR(calc.terminoPrevisto)}.`
      : null,
    links: [],
  });
  if (error) throw error;
  return true;
}

// ---------- Peso ----------

async function sincronizarPesoAtual(petId: string) {
  const { data } = await db
    .from("pet_pesos")
    .select("peso_kg")
    .eq("pet_id", petId)
    .order("data", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1);
  const ultimo = (data ?? [])[0];
  await db
    .from("pet_animais")
    .update({ peso_atual_kg: ultimo ? Number(ultimo.peso_kg) : null })
    .eq("id", petId);
}

export async function registrarPeso(
  pet: Pet,
  f: { data: string; peso_kg: number | null; observacao: string },
) {
  if (!f.data) throw new Error("Informe a data da pesagem.");
  if (f.peso_kg == null || !(f.peso_kg > 0) || f.peso_kg > 999)
    throw new Error("Confira o peso em kg.");
  const { error } = await db
    .from("pet_pesos")
    .insert({
      pet_id: pet.id,
      grupo_id: pet.grupo_id,
      data: f.data,
      peso_kg: f.peso_kg,
      observacao: txt(f.observacao),
    });
  if (error) throw error;
  await sincronizarPesoAtual(pet.id);
}

export async function excluirPeso(p: Peso) {
  const { error } = await db.from("pet_pesos").delete().eq("id", p.id);
  if (error) throw error;
  await sincronizarPesoAtual(p.pet_id);
}

// ---------- Consultas e procedimentos ----------

export type ConsultaEntrada = {
  tipo: TipoConsulta;
  data: string;
  veterinario: string;
  motivo: string;
  valor: number | null;
  observacao: string;
  lancarDespesa: boolean;
};

export async function anexarNaConsulta(
  consulta: { id: string; pet_id: string; anexo_path?: string | null },
  arquivo: ArquivoPet,
) {
  const { path, nome } = await enviarArquivo(consulta.pet_id, "consultas", arquivo, false);
  const { error } = await db
    .from("pet_consultas")
    .update({ anexo_path: path, anexo_nome: nome })
    .eq("id", consulta.id);
  if (error) {
    await db.storage.from("anexos").remove([path]);
    throw error;
  }
  if (consulta.anexo_path) await db.storage.from("anexos").remove([consulta.anexo_path]);
}

/** Salva a consulta. Se o anexo falhar, a consulta fica salva e o erro do anexo é devolvido em `erroAnexo`. */
export async function salvarConsulta(
  pet: Pet,
  f: ConsultaEntrada,
  arquivo?: ArquivoPet | null,
): Promise<{ erroAnexo: string | null }> {
  if (!f.data) throw new Error("Informe a data.");
  const { data, error } = await db
    .from("pet_consultas")
    .insert({
      pet_id: pet.id,
      grupo_id: pet.grupo_id,
      tipo: f.tipo,
      data: f.data,
      veterinario: txt(f.veterinario),
      motivo: txt(f.motivo),
      valor: f.valor,
      observacao: txt(f.observacao),
    })
    .select("id")
    .single();
  if (error) throw error;
  const rotulo = `${labelConsulta(f.tipo)}${f.motivo.trim() ? `: ${f.motivo.trim()}` : ""} (${pet.nome})`;
  await espelharDespesa("pet_consultas", data.id, f.lancarDespesa, rotulo, f.data, f.valor);
  if (!arquivo) return { erroAnexo: null };
  try {
    await anexarNaConsulta({ id: data.id, pet_id: pet.id }, arquivo);
    return { erroAnexo: null };
  } catch (e: any) {
    return { erroAnexo: e?.message ?? "Não foi possível anexar o arquivo." };
  }
}

export async function excluirConsulta(c: Consulta) {
  await excluirComDespesa("pet_consultas", c);
  if (c.anexo_path) await db.storage.from("anexos").remove([c.anexo_path]);
}
