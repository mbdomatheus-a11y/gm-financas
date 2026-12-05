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
