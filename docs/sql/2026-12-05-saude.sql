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
