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
