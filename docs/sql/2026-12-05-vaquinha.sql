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
