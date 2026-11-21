-- 21/11/2026: histórico de preços. Tudo que o usuário bipa (QR da nota) fica aqui, separado das
-- notas com garantia. Só vira nota fiscal (módulo de garantia) o item marcado como durável.
-- Tudo aditivo; não cria despesa, receita ou fatura.

create table if not exists public.itens_comprados (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid references public.grupos(id) on delete cascade,
  created_by uuid,
  descricao text not null,
  descricao_normalizada text not null,
  -- nome do produto como o usuário detalha (junta "banana nanica" e "banana prata" se ele quiser)
  produto text,
  quantidade numeric not null default 1,
  valor_unitario numeric not null default 0,
  valor_unitario_original numeric not null default 0,
  valor_total numeric not null default 0,
  categoria text,
  subcategoria text,
  tipo text not null default 'outro' check (tipo in ('alimentacao', 'duravel', 'outro')),
  estabelecimento text,
  data_compra date not null default current_date,
  chave_acesso text,
  url_consulta text,
  nota_id uuid references public.notas_fiscais(id) on delete set null,
  editado boolean not null default false,
  editado_em timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists itens_comprados_grupo_produto_idx
  on public.itens_comprados (grupo_id, descricao_normalizada, data_compra desc);
create index if not exists itens_comprados_grupo_data_idx
  on public.itens_comprados (grupo_id, data_compra desc);

create trigger set_grupo_id_trigger before insert on public.itens_comprados
  for each row execute function private.set_grupo_id();

alter table public.itens_comprados enable row level security;

create policy itens_comprados_do_grupo on public.itens_comprados
  for all to authenticated
  using (grupo_id = private.meu_grupo_id())
  with check (grupo_id = private.meu_grupo_id());

create policy itens_comprados_bloqueio_total on public.itens_comprados
  as restrictive for delete to authenticated
  using (not private.bloqueio_exclusao_total());

grant select, insert, update, delete on public.itens_comprados to authenticated;
grant all on public.itens_comprados to service_role;
