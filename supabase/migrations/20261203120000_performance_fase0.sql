-- 03/12/2026: Fase 0 do plano de performance (claude/plano-performance-escala-2026-12-03.md).
-- Só banco, sem mudar regra de acesso: as políticas continuam com a MESMA condição, apenas resolvida
-- uma vez por consulta em vez de uma vez por linha. Pode rodar mais de uma vez sem efeito colateral.
set lock_timeout = '5s';

-- 1) Políticas (RLS): private.meu_grupo_id(), auth.uid(), auth.role() e auth.jwt() passam a ficar
--    dentro de (select ...). Medido no maior grupo: 343 ms -> 68 ms na consulta de despesas.
do $$
declare
  r record;
  nq text;
  nc text;
  n int := 0;
  function_re constant text[] := array['private\.meu_grupo_id\(\)', 'auth\.uid\(\)', 'auth\.role\(\)', 'auth\.jwt\(\)'];
  f text;
begin
  for r in select schemaname, tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' loop
    nq := r.qual;
    nc := r.with_check;
    foreach f in array function_re loop
      nq := regexp_replace(nq, '(?<!SELECT )(' || f || ')', '(select \1)', 'g');
      nc := regexp_replace(nc, '(?<!SELECT )(' || f || ')', '(select \1)', 'g');
    end loop;
    if nq is distinct from r.qual or nc is distinct from r.with_check then
      execute format('alter policy %I on %I.%I%s%s', r.policyname, r.schemaname, r.tablename,
        case when nq is not null then ' using (' || nq || ')' else '' end,
        case when nc is not null then ' with check (' || nc || ')' else '' end);
      n := n + 1;
    end if;
  end loop;
  raise notice 'políticas ajustadas: %', n;
end $$;

-- 2) Índices nas chaves estrangeiras sem índice (fora colunas de auditoria "quem criou/alterou")
--    e em grupo_id onde ainda não há índice começando por ele. Tabelas de backup ficam de fora.
do $$
declare
  r record;
  n int := 0;
begin
  for r in
    select cl.relname::text rel,
      (select string_agg(quote_ident(a.attname), ', ' order by k.ord) from unnest(c.conkey) with ordinality k(attnum, ord)
         join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum) cols,
      (select string_agg(a.attname, '_' order by k.ord) from unnest(c.conkey) with ordinality k(attnum, ord)
         join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum) nome
    from pg_constraint c
    join pg_class cl on cl.oid = c.conrelid
    join pg_namespace ns on ns.oid = cl.relnamespace
    where c.contype = 'f' and ns.nspname = 'public' and cl.relname !~ '^(bkp|backup|_backup)'
      and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indpred is null
                        and (i.indkey::int2[])[0:cardinality(c.conkey) - 1] = c.conkey)
    group by 1, 2, 3
    union
    select c.relname::text, 'grupo_id', 'grupo_id'
    from pg_class c
    join pg_namespace ns on ns.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'grupo_id' and not a.attisdropped
    where ns.nspname = 'public' and c.relkind = 'r' and c.relname !~ '^(bkp|backup|_backup)'
      and not exists (select 1 from pg_index i where i.indrelid = c.oid and i.indpred is null and i.indkey[0] = a.attnum)
  loop
    continue when r.nome ~ '(_por|created_by)$';
    execute format('create index if not exists %I on public.%I (%s)', left(r.rel || '_' || r.nome || '_idx', 63), r.rel, r.cols);
    n := n + 1;
  end loop;
  raise notice 'índices criados: %', n;
end $$;

-- 3) Índices duplicados (o gêmeo de cada um continua existindo).
drop index if exists public.parcelas_despesa_idx;                      -- fica parcelas_despesa_id_idx
drop index if exists public.acessos_site_log_criado_idx;               -- fica acessos_site_log_criado_em_idx
drop index if exists public.receitas_pluggy_transaction_id_uidx;       -- fica receitas_pluggy_transaction_id_key
alter table public.preferencias_usuario drop constraint if exists preferencias_usuario_user_id_key; -- a chave primária já é user_id

analyze;
