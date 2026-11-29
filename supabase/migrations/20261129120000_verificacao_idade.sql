-- 29/11/2026: verificação de idade (Termos, item 4.2: só maiores de 18 anos).
-- Quem entra por login social (Google, Microsoft, Apple) não passa pelo formulário de cadastro,
-- então a data de nascimento é pedida na primeira entrada (site e app).
-- Menor de idade: a conta é desativada e a data NÃO é guardada.
create or replace function public.confirmar_data_nascimento(p_nascimento date)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if v_uid is null then
    raise exception 'não autenticado' using errcode = '28000';
  end if;
  if p_nascimento is null or p_nascimento > v_hoje or p_nascimento < date '1900-01-01' then
    return 'invalida';
  end if;
  if p_nascimento > (v_hoje - interval '18 years')::date then
    update public.profiles set ativo = false where id = v_uid;
    return 'menor';
  end if;
  update public.profiles set data_nascimento = p_nascimento where id = v_uid;
  return 'ok';
end;
$$;

revoke all on function public.confirmar_data_nascimento(date) from public, anon;
grant execute on function public.confirmar_data_nascimento(date) to authenticated;
