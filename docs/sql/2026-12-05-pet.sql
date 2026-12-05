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
