-- 05/12/2026: Control Tudo, tudo em ordem (bases, veículo, pet, saúde, calendário da família, vaquinha).
-- Junta os seis arquivos 2026-12-05-*.sql desta pasta. Pode rodar mais de uma vez.

-- ===================== control-tudo-bases =====================
-- 05/12/2026: bases dos módulos Control Tudo (plano: claude/plano-control-tudo-modulos-2026-12-04.md).
-- Só cria coisas novas; pode rodar mais de uma vez. Os módulos novos nascem desligados (só o admin do site vê).

-- Pessoas da casa: quem mora ou faz parte da família, com ou sem conta (filhos, pais, cônjuge).
create table if not exists public.pessoas_casa (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  nome text not null,
  parentesco text,
  nascimento date,
  user_id uuid references auth.users(id) on delete set null,
  foto_path text,
  observacao text,
  ativo boolean not null default true,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pessoas_casa_grupo_id_idx on public.pessoas_casa (grupo_id);
create index if not exists pessoas_casa_user_id_idx on public.pessoas_casa (user_id);
drop trigger if exists set_grupo_id_trigger on public.pessoas_casa;
create trigger set_grupo_id_trigger before insert on public.pessoas_casa
  for each row execute function private.set_grupo_id();
alter table public.pessoas_casa enable row level security;
drop policy if exists pessoas_casa_do_grupo on public.pessoas_casa;
create policy pessoas_casa_do_grupo on public.pessoas_casa for all to authenticated
  using (grupo_id = (select private.meu_grupo_id()))
  with check (grupo_id = (select private.meu_grupo_id()));
drop policy if exists pessoas_casa_bloqueio_total on public.pessoas_casa;
create policy pessoas_casa_bloqueio_total on public.pessoas_casa as restrictive for delete to authenticated
  using (not private.bloqueio_exclusao_total());
grant select, insert, update, delete on public.pessoas_casa to authenticated;
grant all on public.pessoas_casa to service_role;

-- Módulos novos, desligados para todos.
insert into public.modulos_globais (modulo, nome, habilitado)
values ('calendario_familia', 'Calendário da família', false), ('vaquinha', 'Vaquinha', false)
on conflict (modulo) do nothing;


-- ===================== veiculo =====================
-- 05/12/2026: evolução do módulo Veículo (Control Tudo).
-- Pode rodar mais de uma vez. Só mexe nas tabelas do módulo Veículo e cria duas tabelas novas.
-- Não toca em nenhuma tabela de Finanças.

-- 1) Dados completos do veículo.
alter table public.veiculos
  add column if not exists cor text,
  add column if not exists combustivel text,
  add column if not exists tipo text not null default 'carro',
  add column if not exists data_vencimento_licenciamento date;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'veiculos_tipo_check') then
    alter table public.veiculos add constraint veiculos_tipo_check check (tipo in ('carro', 'moto'));
  end if;
end $$;

-- 2) Eventos: campos de abastecimento e de multa.
alter table public.veiculo_eventos
  add column if not exists litros numeric,
  add column if not exists preco_litro numeric,
  add column if not exists posto text,
  add column if not exists tanque_cheio boolean,
  add column if not exists pontos integer,
  add column if not exists data_prazo date;

-- A lista de tipos de evento cresce (abastecimento, filtros, correia, rodízio, seguro, IPVA, licenciamento,
-- estacionamento e pedágio). A regra antiga só aceitava 9 tipos; a nova aceita os antigos e os novos.
alter table public.veiculo_eventos drop constraint if exists veiculo_eventos_tipo_check;
alter table public.veiculo_eventos add constraint veiculo_eventos_tipo_check check (tipo in (
  'troca_oleo', 'filtros', 'revisao_preventiva', 'troca_pneus', 'rodizio_pneus', 'freios', 'bateria',
  'alinhamento_balanceamento', 'correia', 'abastecimento', 'lavagem', 'seguro', 'ipva', 'licenciamento',
  'multa', 'estacionamento_pedagio', 'outro'
));

create index if not exists veiculo_eventos_despesa_id_idx on public.veiculo_eventos (despesa_id);

-- 3) Plano de manutenção: intervalo em km e em meses por item, por veículo.
create table if not exists public.veiculo_plano_manutencao (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  veiculo_id uuid not null references public.veiculos(id) on delete cascade,
  item text not null,
  intervalo_km integer check (intervalo_km is null or intervalo_km > 0),
  intervalo_meses integer check (intervalo_meses is null or intervalo_meses > 0),
  ativo boolean not null default true,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (veiculo_id, item)
);
create index if not exists veiculo_plano_manutencao_grupo_id_idx on public.veiculo_plano_manutencao (grupo_id);
create index if not exists veiculo_plano_manutencao_veiculo_id_idx on public.veiculo_plano_manutencao (veiculo_id);
drop trigger if exists set_grupo_id_trigger on public.veiculo_plano_manutencao;
create trigger set_grupo_id_trigger before insert on public.veiculo_plano_manutencao
  for each row execute function private.set_grupo_id();
alter table public.veiculo_plano_manutencao enable row level security;
drop policy if exists veiculo_plano_manutencao_do_grupo on public.veiculo_plano_manutencao;
create policy veiculo_plano_manutencao_do_grupo on public.veiculo_plano_manutencao for all to authenticated
  using (grupo_id = (select private.meu_grupo_id()))
  with check (grupo_id = (select private.meu_grupo_id()));
drop policy if exists veiculo_plano_manutencao_bloqueio_total on public.veiculo_plano_manutencao;
create policy veiculo_plano_manutencao_bloqueio_total on public.veiculo_plano_manutencao as restrictive for delete to authenticated
  using (not private.bloqueio_exclusao_total());
grant select, insert, update, delete on public.veiculo_plano_manutencao to authenticated;
grant all on public.veiculo_plano_manutencao to service_role;

-- 4) Orçamentos: comparar lado a lado e aprovar. O aprovado aponta para o evento que ele gerou.
create table if not exists public.veiculo_orcamentos (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  veiculo_id uuid not null references public.veiculos(id) on delete cascade,
  tipo text not null,
  fornecedor text not null,
  valor numeric not null check (valor >= 0),
  data date not null default current_date,
  validade date,
  descricao text,
  status text not null default 'pendente' check (status in ('pendente', 'aprovado', 'recusado')),
  evento_id uuid references public.veiculo_eventos(id) on delete set null,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists veiculo_orcamentos_grupo_id_idx on public.veiculo_orcamentos (grupo_id);
create index if not exists veiculo_orcamentos_veiculo_id_idx on public.veiculo_orcamentos (veiculo_id);
create index if not exists veiculo_orcamentos_evento_id_idx on public.veiculo_orcamentos (evento_id);
drop trigger if exists set_grupo_id_trigger on public.veiculo_orcamentos;
create trigger set_grupo_id_trigger before insert on public.veiculo_orcamentos
  for each row execute function private.set_grupo_id();
alter table public.veiculo_orcamentos enable row level security;
drop policy if exists veiculo_orcamentos_do_grupo on public.veiculo_orcamentos;
create policy veiculo_orcamentos_do_grupo on public.veiculo_orcamentos for all to authenticated
  using (grupo_id = (select private.meu_grupo_id()))
  with check (grupo_id = (select private.meu_grupo_id()));
drop policy if exists veiculo_orcamentos_bloqueio_total on public.veiculo_orcamentos;
create policy veiculo_orcamentos_bloqueio_total on public.veiculo_orcamentos as restrictive for delete to authenticated
  using (not private.bloqueio_exclusao_total());
grant select, insert, update, delete on public.veiculo_orcamentos to authenticated;
grant all on public.veiculo_orcamentos to service_role;

-- 5) Anexo do orçamento: o documento passa a poder apontar para um orçamento.
alter table public.veiculo_documentos
  add column if not exists orcamento_id uuid references public.veiculo_orcamentos(id) on delete set null;
create index if not exists veiculo_documentos_orcamento_id_idx on public.veiculo_documentos (orcamento_id);

notify pgrst, 'reload schema';


-- ===================== pet =====================
-- 05/12/2026: módulo Pet completo (perfil, cuidados recorrentes, ração, peso, consultas).
-- Só cria coisas novas e pode rodar mais de uma vez. NÃO foi rodado: revisar e aplicar manualmente.
-- Regras de cálculo: src/lib/pet-regras.ts (site) e controlall/src/lib/pet-regras.ts (app).

-- Perfil: campos novos em pet_animais (foto_path, sexo, pelagem e restricoes já existiam).
alter table public.pet_animais add column if not exists castrado boolean;
alter table public.pet_animais add column if not exists microchip text;
alter table public.pet_animais add column if not exists peso_atual_kg numeric(6,2);

-- Vacinas: valor pago e vínculo com a despesa (para o custo por pet).
alter table public.pet_vacinas add column if not exists valor numeric(12,2);
alter table public.pet_vacinas add column if not exists despesa_id uuid references public.despesas(id) on delete set null;
create index if not exists pet_vacinas_pet_id_idx on public.pet_vacinas (pet_id);
create index if not exists pet_vacinas_despesa_id_idx on public.pet_vacinas (despesa_id);

-- Cuidados recorrentes: antipulgas, vermífugo, banho e tosa. Cada linha é uma aplicação; a mais recente define a próxima data.
create table if not exists public.pet_cuidados (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  pet_id uuid not null references public.pet_animais(id) on delete cascade,
  tipo text not null default 'outro' check (tipo in ('antipulgas','vermifugo','banho_tosa','outro')),
  produto text,
  feito_em date not null,
  repete_cada integer check (repete_cada is null or repete_cada > 0),
  repete_unidade text check (repete_unidade is null or repete_unidade in ('dias','semanas','meses')),
  proxima_em date,
  valor numeric(12,2),
  despesa_id uuid references public.despesas(id) on delete set null,
  observacao text,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pet_cuidados_grupo_id_idx on public.pet_cuidados (grupo_id);
create index if not exists pet_cuidados_pet_id_idx on public.pet_cuidados (pet_id);
create index if not exists pet_cuidados_created_by_idx on public.pet_cuidados (created_by);
create index if not exists pet_cuidados_despesa_id_idx on public.pet_cuidados (despesa_id);
create index if not exists pet_cuidados_proxima_em_idx on public.pet_cuidados (grupo_id, proxima_em);
drop trigger if exists set_grupo_id_trigger on public.pet_cuidados;
create trigger set_grupo_id_trigger before insert on public.pet_cuidados
  for each row execute function private.set_grupo_id();
alter table public.pet_cuidados enable row level security;
drop policy if exists pet_cuidados_do_grupo on public.pet_cuidados;
create policy pet_cuidados_do_grupo on public.pet_cuidados for all to authenticated
  using (grupo_id = (select private.meu_grupo_id()))
  with check (grupo_id = (select private.meu_grupo_id()));
drop policy if exists pet_cuidados_bloqueio_total on public.pet_cuidados;
create policy pet_cuidados_bloqueio_total on public.pet_cuidados as restrictive for delete to authenticated
  using (not private.bloqueio_exclusao_total());
grant select, insert, update, delete on public.pet_cuidados to authenticated;
grant all on public.pet_cuidados to service_role;

-- Ração: um pacote por linha. Pacote em uso tem encerrada_em nulo; ao abrir outro, o anterior é encerrado e vira histórico.
create table if not exists public.pet_racoes (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  pet_id uuid not null references public.pet_animais(id) on delete cascade,
  marca text not null,
  peso_pacote_kg numeric(7,3) check (peso_pacote_kg is null or peso_pacote_kg > 0),
  consumo_dia_g numeric(8,2) check (consumo_dia_g is null or consumo_dia_g > 0),
  aberta_em date not null,
  encerrada_em date,
  termino_previsto date,
  aviso_dias integer not null default 7 check (aviso_dias >= 0),
  valor numeric(12,2),
  despesa_id uuid references public.despesas(id) on delete set null,
  observacao text,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pet_racoes_grupo_id_idx on public.pet_racoes (grupo_id);
create index if not exists pet_racoes_pet_id_idx on public.pet_racoes (pet_id);
create index if not exists pet_racoes_created_by_idx on public.pet_racoes (created_by);
create index if not exists pet_racoes_despesa_id_idx on public.pet_racoes (despesa_id);
create index if not exists pet_racoes_termino_previsto_idx on public.pet_racoes (grupo_id, termino_previsto);
drop trigger if exists set_grupo_id_trigger on public.pet_racoes;
create trigger set_grupo_id_trigger before insert on public.pet_racoes
  for each row execute function private.set_grupo_id();
alter table public.pet_racoes enable row level security;
drop policy if exists pet_racoes_do_grupo on public.pet_racoes;
create policy pet_racoes_do_grupo on public.pet_racoes for all to authenticated
  using (grupo_id = (select private.meu_grupo_id()))
  with check (grupo_id = (select private.meu_grupo_id()));
drop policy if exists pet_racoes_bloqueio_total on public.pet_racoes;
create policy pet_racoes_bloqueio_total on public.pet_racoes as restrictive for delete to authenticated
  using (not private.bloqueio_exclusao_total());
grant select, insert, update, delete on public.pet_racoes to authenticated;
grant all on public.pet_racoes to service_role;

-- Histórico de peso.
create table if not exists public.pet_pesos (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  pet_id uuid not null references public.pet_animais(id) on delete cascade,
  data date not null,
  peso_kg numeric(6,2) not null check (peso_kg > 0),
  observacao text,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pet_pesos_grupo_id_idx on public.pet_pesos (grupo_id);
create index if not exists pet_pesos_pet_id_idx on public.pet_pesos (pet_id);
create index if not exists pet_pesos_created_by_idx on public.pet_pesos (created_by);
drop trigger if exists set_grupo_id_trigger on public.pet_pesos;
create trigger set_grupo_id_trigger before insert on public.pet_pesos
  for each row execute function private.set_grupo_id();
alter table public.pet_pesos enable row level security;
drop policy if exists pet_pesos_do_grupo on public.pet_pesos;
create policy pet_pesos_do_grupo on public.pet_pesos for all to authenticated
  using (grupo_id = (select private.meu_grupo_id()))
  with check (grupo_id = (select private.meu_grupo_id()));
drop policy if exists pet_pesos_bloqueio_total on public.pet_pesos;
create policy pet_pesos_bloqueio_total on public.pet_pesos as restrictive for delete to authenticated
  using (not private.bloqueio_exclusao_total());
grant select, insert, update, delete on public.pet_pesos to authenticated;
grant all on public.pet_pesos to service_role;

-- Consultas e procedimentos, com anexo no bucket "anexos" (caminho pets/<pet_id>/...).
create table if not exists public.pet_consultas (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  pet_id uuid not null references public.pet_animais(id) on delete cascade,
  tipo text not null default 'consulta' check (tipo in ('consulta','procedimento','exame','cirurgia','outro')),
  data date not null,
  veterinario text,
  motivo text,
  valor numeric(12,2),
  anexo_path text,
  anexo_nome text,
  despesa_id uuid references public.despesas(id) on delete set null,
  observacao text,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pet_consultas_grupo_id_idx on public.pet_consultas (grupo_id);
create index if not exists pet_consultas_pet_id_idx on public.pet_consultas (pet_id);
create index if not exists pet_consultas_created_by_idx on public.pet_consultas (created_by);
create index if not exists pet_consultas_despesa_id_idx on public.pet_consultas (despesa_id);
drop trigger if exists set_grupo_id_trigger on public.pet_consultas;
create trigger set_grupo_id_trigger before insert on public.pet_consultas
  for each row execute function private.set_grupo_id();
alter table public.pet_consultas enable row level security;
drop policy if exists pet_consultas_do_grupo on public.pet_consultas;
create policy pet_consultas_do_grupo on public.pet_consultas for all to authenticated
  using (grupo_id = (select private.meu_grupo_id()))
  with check (grupo_id = (select private.meu_grupo_id()));
drop policy if exists pet_consultas_bloqueio_total on public.pet_consultas;
create policy pet_consultas_bloqueio_total on public.pet_consultas as restrictive for delete to authenticated
  using (not private.bloqueio_exclusao_total());
grant select, insert, update, delete on public.pet_consultas to authenticated;
grant all on public.pet_consultas to service_role;

-- Arquivos do pet (foto do perfil e anexos de consulta) no bucket "anexos", pasta pets/<pet_id>/...
-- Hoje o bucket só aceita a pasta veiculos/; esta política libera a pasta pets/ para o grupo dono do pet.
drop policy if exists anexos_pets_por_grupo on storage.objects;
create policy anexos_pets_por_grupo on storage.objects
for all to authenticated
using (
  bucket_id = 'anexos'
  and split_part(name, '/', 1) = 'pets'
  and exists (
    select 1 from public.pet_animais as pet
    where pet.id::text = split_part(name, '/', 2)
      and pet.grupo_id = (select private.meu_grupo_id())
  )
)
with check (
  bucket_id = 'anexos'
  and split_part(name, '/', 1) = 'pets'
  and exists (
    select 1 from public.pet_animais as pet
    where pet.id::text = split_part(name, '/', 2)
      and pet.grupo_id = (select private.meu_grupo_id())
  )
);


-- ===================== saude =====================
-- 05/12/2026: módulo Saúde (evolução do módulo Exames). Plano: claude/plano-control-tudo-modulos-2026-12-04.md.
-- Só cria coisas novas e pode rodar mais de uma vez. Depende de docs/sql/2026-12-05-control-tudo-bases.sql
-- (tabela pessoas_casa), que precisa rodar ANTES deste arquivo.
--
-- PRIVACIDADE (LGPD, dado sensível de saúde): as tabelas novas NÃO usam a política aberta ao grupo todo
-- do padrão Control Tudo. Elas repetem a lógica que já vale para exames_registros:
--   * o dono do registro (user_id = auth.uid()) vê e altera o que é dele;
--   * as outras pessoas do grupo só LEEM o que o dono marcou como compartilhado (compartilhado_grupo = true);
--   * só o dono cria, altera e apaga (políticas separadas por operação, ver item 5).
-- compartilhado_grupo nasce false em tudo: nada é compartilhado por padrão.
-- Em exames_registros, pessoa_id nulo significa "Eu" (o próprio dono do registro), o que mantém os
-- registros antigos funcionando sem migração de dados.

-- 1) Exames: pessoa, médico solicitante, valor pago e nome do arquivo anexado.
alter table public.exames_registros
  add column if not exists pessoa_id uuid references public.pessoas_casa(id) on delete set null,
  add column if not exists medico_solicitante text,
  add column if not exists valor numeric(12,2),
  add column if not exists arquivo_nome text;
create index if not exists exames_registros_pessoa_id_idx on public.exames_registros (pessoa_id);

-- 2) Ficha de saúde: uma por pessoa e por dono (pessoa_id nulo = ficha do próprio dono).
create table if not exists public.saude_fichas (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pessoa_id uuid references public.pessoas_casa(id) on delete cascade,
  tipo_sanguineo text,
  alergias text,
  condicoes text,
  medicamentos text,
  plano_operadora text,
  plano_carteirinha text,
  -- lista de { nome, telefone, parentesco }
  contatos_emergencia jsonb not null default '[]'::jsonb,
  observacao text,
  compartilhado_grupo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists saude_fichas_grupo_id_idx on public.saude_fichas (grupo_id);
create index if not exists saude_fichas_user_id_idx on public.saude_fichas (user_id);
create index if not exists saude_fichas_pessoa_id_idx on public.saude_fichas (pessoa_id);
create unique index if not exists saude_fichas_uma_por_pessoa_idx
  on public.saude_fichas (user_id, coalesce(pessoa_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- 3) Consultas.
create table if not exists public.saude_consultas (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pessoa_id uuid references public.pessoas_casa(id) on delete set null,
  data date not null,
  especialidade text,
  profissional text,
  motivo text,
  anotacoes text,
  valor numeric(12,2),
  retorno_previsto date,
  arquivo_path text,
  arquivo_nome text,
  -- quando o usuário escolhe lançar como despesa, guarda o vínculo (mesmo padrão de veiculo_eventos)
  despesa_id uuid references public.despesas(id) on delete set null,
  compartilhado_grupo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists saude_consultas_grupo_id_idx on public.saude_consultas (grupo_id);
create index if not exists saude_consultas_user_id_idx on public.saude_consultas (user_id);
create index if not exists saude_consultas_pessoa_id_idx on public.saude_consultas (pessoa_id);
create index if not exists saude_consultas_despesa_id_idx on public.saude_consultas (despesa_id);

-- 4) Outros eventos de saúde: cirurgia, internação, vacina, outro.
create table if not exists public.saude_eventos (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pessoa_id uuid references public.pessoas_casa(id) on delete set null,
  tipo text not null default 'outro' check (tipo in ('cirurgia','internacao','vacina','outro')),
  data date not null,
  titulo text not null,
  local text,
  anotacoes text,
  valor numeric(12,2),
  arquivo_path text,
  arquivo_nome text,
  despesa_id uuid references public.despesas(id) on delete set null,
  compartilhado_grupo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists saude_eventos_grupo_id_idx on public.saude_eventos (grupo_id);
create index if not exists saude_eventos_user_id_idx on public.saude_eventos (user_id);
create index if not exists saude_eventos_pessoa_id_idx on public.saude_eventos (pessoa_id);
create index if not exists saude_eventos_despesa_id_idx on public.saude_eventos (despesa_id);

-- 5) Gatilho de grupo, RLS e permissões das três tabelas novas (mesma lógica de privacidade dos exames).
do $$
declare t text;
begin
  foreach t in array array['saude_fichas','saude_consultas','saude_eventos'] loop
    execute format('drop trigger if exists set_grupo_id_trigger on public.%I', t);
    execute format('create trigger set_grupo_id_trigger before insert on public.%I for each row execute function private.set_grupo_id()', t);
    execute format('alter table public.%I enable row level security', t);

    -- Leitura: o dono vê tudo o que é dele; o grupo só vê o que o dono compartilhou.
    execute format('drop policy if exists %I on public.%I', t || '_leitura', t);
    execute format(
      'create policy %I on public.%I for select to authenticated
         using (user_id = (select auth.uid()) or (compartilhado_grupo and grupo_id = (select private.meu_grupo_id())))',
      t || '_leitura', t);
    -- Escrita: só o dono cria, altera e apaga. Quem recebeu o compartilhamento apenas lê.
    -- (Separado de propósito: uma política única "for all" deixaria quem enxerga um item compartilhado apagar ou assumir o registro.)
    execute format('drop policy if exists %I on public.%I', t || '_dono_cria', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated
         with check (user_id = (select auth.uid()) and grupo_id = (select private.meu_grupo_id()))',
      t || '_dono_cria', t);
    execute format('drop policy if exists %I on public.%I', t || '_dono_altera', t);
    execute format(
      'create policy %I on public.%I for update to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()) and grupo_id = (select private.meu_grupo_id()))',
      t || '_dono_altera', t);
    execute format('drop policy if exists %I on public.%I', t || '_dono_apaga', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated
         using (user_id = (select auth.uid()))',
      t || '_dono_apaga', t);

    -- Conta desativada não lê nem grava (mesma trava de exames_registros).
    execute format('drop policy if exists %I on public.%I', t || '_conta_ativa', t);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated
         using (private.conta_ativa()) with check (private.conta_ativa())',
      t || '_conta_ativa', t);

    execute format('drop policy if exists %I on public.%I', t || '_bloqueio_total', t);
    execute format(
      'create policy %I on public.%I as restrictive for delete to authenticated
         using (not private.bloqueio_exclusao_total())',
      t || '_bloqueio_total', t);

    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- 5b) Reforço nos exames que já existiam (REVISAR ANTES DE RODAR: muda regra de tabela antiga, só para mais restrito).
-- A política antiga "exames_privados_ou_compartilhados" é "for all": quem enxerga um exame compartilhado também
-- consegue apagar o exame ou trocar o dono. As políticas restritivas abaixo somam uma condição (não removem nada):
-- alterar e apagar passa a ser só do dono. A leitura do que foi compartilhado continua igual.
drop policy if exists exames_so_dono_altera on public.exames_registros;
create policy exames_so_dono_altera on public.exames_registros as restrictive for update to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists exames_so_dono_apaga on public.exames_registros;
create policy exames_so_dono_apaga on public.exames_registros as restrictive for delete to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists medicoes_so_dono_altera on public.exame_medicoes;
create policy medicoes_so_dono_altera on public.exame_medicoes as restrictive for update to authenticated
  using (exists (select 1 from public.exames_registros e where e.id = exame_id and e.user_id = (select auth.uid())));
drop policy if exists medicoes_so_dono_apaga on public.exame_medicoes;
create policy medicoes_so_dono_apaga on public.exame_medicoes as restrictive for delete to authenticated
  using (exists (select 1 from public.exames_registros e where e.id = exame_id and e.user_id = (select auth.uid())));

-- 6) Arquivos (laudos, receitas, recibos) no bucket privado "exames", que já existe.
-- Caminho: <id do dono>/<pasta>/<arquivo>. O dono faz tudo na própria pasta; o grupo só consegue LER
-- um arquivo quando ele está anexado a um registro que o dono marcou como compartilhado.
drop policy if exists saude_arquivos_do_dono on storage.objects;
create policy saude_arquivos_do_dono on storage.objects for all to authenticated
  using (bucket_id = 'exames' and split_part(name, '/', 1) = (select auth.uid())::text)
  with check (bucket_id = 'exames' and split_part(name, '/', 1) = (select auth.uid())::text);

drop policy if exists saude_arquivos_compartilhados on storage.objects;
create policy saude_arquivos_compartilhados on storage.objects for select to authenticated
  using (
    bucket_id = 'exames'
    and (
      exists (select 1 from public.exames_registros r
              where r.arquivo_path = name and r.compartilhado_grupo and r.grupo_id = (select private.meu_grupo_id()))
      or exists (select 1 from public.saude_consultas r
              where r.arquivo_path = name and r.compartilhado_grupo and r.grupo_id = (select private.meu_grupo_id()))
      or exists (select 1 from public.saude_eventos r
              where r.arquivo_path = name and r.compartilhado_grupo and r.grupo_id = (select private.meu_grupo_id()))
    )
  );
create index if not exists exames_registros_arquivo_path_idx on public.exames_registros (arquivo_path) where arquivo_path is not null;
create index if not exists saude_consultas_arquivo_path_idx on public.saude_consultas (arquivo_path) where arquivo_path is not null;
create index if not exists saude_eventos_arquivo_path_idx on public.saude_eventos (arquivo_path) where arquivo_path is not null;

notify pgrst, 'reload schema';


-- ===================== calendario-familia =====================
-- 05/12/2026: Calendário da família (Control Tudo). Só cria coisas novas; pode rodar mais de uma vez.
-- Depende de docs/sql/2026-12-05-control-tudo-bases.sql (tabela pessoas_casa e a chave calendario_familia).
-- O módulo continua desligado: só o admin do site enxerga.

create table if not exists public.datas_familia (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 120),
  tipo text not null default 'outro'
    check (tipo in ('aniversario', 'comemorativa', 'compromisso', 'escola', 'saude', 'viagem', 'outro')),
  data date not null,
  hora time,
  repete_anualmente boolean not null default false,
  -- Ids de pessoas_casa ligadas à data. Lista simples: pessoa desativada continua no registro.
  pessoas_ids uuid[] not null default '{}',
  local text,
  observacao text,
  -- Quantos dias antes avisar (0 = no dia). Padrão: uma semana antes, na véspera e no dia.
  lembretes_dias smallint[] not null default '{7,1,0}',
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists datas_familia_grupo_id_idx on public.datas_familia (grupo_id);
create index if not exists datas_familia_grupo_data_idx on public.datas_familia (grupo_id, data);
create index if not exists datas_familia_created_by_idx on public.datas_familia (created_by);
create index if not exists datas_familia_pessoas_ids_idx on public.datas_familia using gin (pessoas_ids);
drop trigger if exists set_grupo_id_trigger on public.datas_familia;
create trigger set_grupo_id_trigger before insert on public.datas_familia
  for each row execute function private.set_grupo_id();
alter table public.datas_familia enable row level security;
drop policy if exists datas_familia_do_grupo on public.datas_familia;
create policy datas_familia_do_grupo on public.datas_familia for all to authenticated
  using (grupo_id = (select private.meu_grupo_id()))
  with check (grupo_id = (select private.meu_grupo_id()));
drop policy if exists datas_familia_bloqueio_total on public.datas_familia;
create policy datas_familia_bloqueio_total on public.datas_familia as restrictive for delete to authenticated
  using (not private.bloqueio_exclusao_total());
grant select, insert, update, delete on public.datas_familia to authenticated;
grant all on public.datas_familia to service_role;

-- Garante a chave do módulo, desligada (o arquivo de bases já cria; aqui só não deixa faltar).
insert into public.modulos_globais (modulo, nome, habilitado)
values ('calendario_familia', 'Calendário da família', false)
on conflict (modulo) do nothing;


-- ===================== vaquinha =====================
-- 05/12/2026: módulo Vaquinha (rateio de despesas entre amigos). Plano: claude/plano-control-tudo-modulos-2026-12-04.md.
-- Só cria coisas novas; pode rodar mais de uma vez. Não mexe em tabelas de Finanças.
-- Valores sempre em centavos inteiros. O app só calcula e registra: não movimenta dinheiro.
-- A página pública /vaquinha/<token> lê pelo servidor (service role) e devolve só os dados daquela vaquinha.

-- Vaquinha: um evento ("Churrasco de sábado").
create table if not exists public.vaquinhas (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  titulo text not null check (char_length(titulo) between 1 and 80),
  data date not null default current_date,
  observacao text check (observacao is null or char_length(observacao) <= 500),
  -- Chave Pix de quem recebe (opcional). Aparece no texto de compartilhar e na página pública.
  chave_pix text check (chave_pix is null or char_length(chave_pix) <= 140),
  -- Token do link público: 64 caracteres hexadecimais aleatórios (dois UUIDs v4, cerca de 244 bits).
  token text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  encerrada boolean not null default false,
  encerrada_em timestamptz,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists vaquinhas_grupo_id_idx on public.vaquinhas (grupo_id);
create index if not exists vaquinhas_created_by_idx on public.vaquinhas (created_by);

-- Participantes: só o nome. user_id é opcional (quem tem conta e quer lançar a própria parte em Finanças).
create table if not exists public.vaquinha_participantes (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  vaquinha_id uuid not null references public.vaquinhas(id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 60),
  user_id uuid references auth.users(id) on delete set null,
  ordem integer not null default 0,
  -- Vínculo com Finanças ("lançar minha parte como despesa"): id da despesa criada e o valor lançado.
  -- Sem chave estrangeira de propósito, para não criar nada nas tabelas de Finanças.
  despesa_id uuid,
  despesa_valor_centavos bigint,
  created_at timestamptz not null default now()
);
create index if not exists vaquinha_participantes_grupo_id_idx on public.vaquinha_participantes (grupo_id);
create index if not exists vaquinha_participantes_vaquinha_id_idx on public.vaquinha_participantes (vaquinha_id);
create index if not exists vaquinha_participantes_user_id_idx on public.vaquinha_participantes (user_id);

-- Gastos: quem pagou, quanto e como divide.
create table if not exists public.vaquinha_gastos (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  vaquinha_id uuid not null references public.vaquinhas(id) on delete cascade,
  descricao text not null check (char_length(descricao) between 1 and 120),
  valor_centavos bigint not null check (valor_centavos > 0),
  -- Sem "on delete": não deixa apagar um participante que pagou algum gasto (apagar a vaquinha inteira funciona).
  pago_por uuid not null references public.vaquinha_participantes(id),
  -- todos: igual entre todos | escolhidos: igual entre os marcados | valor: valor exato por pessoa | partes: por partes (pesos)
  modo text not null default 'todos' check (modo in ('todos', 'escolhidos', 'valor', 'partes')),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists vaquinha_gastos_grupo_id_idx on public.vaquinha_gastos (grupo_id);
create index if not exists vaquinha_gastos_vaquinha_id_idx on public.vaquinha_gastos (vaquinha_id);
create index if not exists vaquinha_gastos_pago_por_idx on public.vaquinha_gastos (pago_por);
create index if not exists vaquinha_gastos_created_by_idx on public.vaquinha_gastos (created_by);

-- Quem entra em cada gasto (modos escolhidos, valor e partes). No modo "todos" não há linhas.
create table if not exists public.vaquinha_gasto_partes (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  gasto_id uuid not null references public.vaquinha_gastos(id) on delete cascade,
  participante_id uuid not null references public.vaquinha_participantes(id),
  partes numeric(9, 3) check (partes is null or partes >= 0),
  valor_centavos bigint check (valor_centavos is null or valor_centavos >= 0),
  unique (gasto_id, participante_id)
);
create index if not exists vaquinha_gasto_partes_grupo_id_idx on public.vaquinha_gasto_partes (grupo_id);
create index if not exists vaquinha_gasto_partes_gasto_id_idx on public.vaquinha_gasto_partes (gasto_id);
create index if not exists vaquinha_gasto_partes_participante_id_idx on public.vaquinha_gasto_partes (participante_id);

-- Pagamentos de acerto marcados como feitos ("Ana pagou R$ 40,00 para João"). Só registro.
create table if not exists public.vaquinha_pagamentos (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  vaquinha_id uuid not null references public.vaquinhas(id) on delete cascade,
  de_id uuid not null references public.vaquinha_participantes(id),
  para_id uuid not null references public.vaquinha_participantes(id),
  valor_centavos bigint not null check (valor_centavos > 0),
  feito_em timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  check (de_id <> para_id)
);
create index if not exists vaquinha_pagamentos_grupo_id_idx on public.vaquinha_pagamentos (grupo_id);
create index if not exists vaquinha_pagamentos_vaquinha_id_idx on public.vaquinha_pagamentos (vaquinha_id);
create index if not exists vaquinha_pagamentos_de_id_idx on public.vaquinha_pagamentos (de_id);
create index if not exists vaquinha_pagamentos_para_id_idx on public.vaquinha_pagamentos (para_id);
create index if not exists vaquinha_pagamentos_created_by_idx on public.vaquinha_pagamentos (created_by);

-- Padrão do projeto em todas: gatilho do grupo, RLS por grupo, trava de exclusão total e permissões.
do $$
declare
  t text;
begin
  foreach t in array array['vaquinhas', 'vaquinha_participantes', 'vaquinha_gastos', 'vaquinha_gasto_partes', 'vaquinha_pagamentos']
  loop
    execute format('drop trigger if exists set_grupo_id_trigger on public.%I', t);
    execute format('create trigger set_grupo_id_trigger before insert on public.%I for each row execute function private.set_grupo_id()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_do_grupo', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (grupo_id = (select private.meu_grupo_id())) with check (grupo_id = (select private.meu_grupo_id()))',
      t || '_do_grupo', t);
    execute format('drop policy if exists %I on public.%I', t || '_bloqueio_total', t);
    execute format(
      'create policy %I on public.%I as restrictive for delete to authenticated using (not private.bloqueio_exclusao_total())',
      t || '_bloqueio_total', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Módulo desligado para todos (só o admin do site vê). Já vem do 2026-12-05-control-tudo-bases.sql; repetido aqui
-- para este arquivo funcionar sozinho. Não liga nada: se a linha já existe, fica como está.
insert into public.modulos_globais (modulo, nome, habilitado)
values ('vaquinha', 'Vaquinha', false)
on conflict (modulo) do nothing;

