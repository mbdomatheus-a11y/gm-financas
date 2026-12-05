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
