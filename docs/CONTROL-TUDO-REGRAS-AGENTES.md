# Regras para quem desenvolve os módulos Control Tudo (05/12/2026)

Projetos: site em `gm-financas` (TanStack Start, React, shadcn/ui, react-query, Supabase) e app em `controlall` (Expo Router, React Native, iPhone e Android). Leia antes: `CLAUDE.md` e `AGENTS.md` de cada pasta e `controlall/docs/PROJECT_MAP.md`.

## Regras fixas
1. Texto de tela em português do Brasil, simples. Nunca usar travessão.
2. Espelhamento: tudo que entra no site entra no app na mesma entrega, com as mesmas regras.
3. Módulo de referência para copiar padrões (dados, upload de anexo, evento que vira despesa, avisos): site `src/routes/_authenticated/veiculos.tsx`, `src/lib/veiculo-eventos.ts`, `src/lib/veiculo-alertas.ts`; app `src/app/mais/veiculos.tsx`, `src/lib/veiculos.ts`.
4. Mexa só nos arquivos do seu módulo e em arquivos novos. Vários agentes trabalham ao mesmo tempo nas mesmas pastas.
5. Arquivos compartilhados PROIBIDOS de editar: site `src/components/AppLayout.tsx`, `src/routes/_authenticated/route.tsx`, `src/hooks/useAuthData.ts`, `src/hooks/useFinance.ts`, `src/lib/avisos.server.ts`, `src/lib/liberacao-modulos.ts`, `docs/PENDENCIAS.md`, `package.json`; app `src/components/app-tabs.tsx`, `src/lib/modulos.ts`, `src/lib/liberacao-modulos.ts`, `app.json`, `package.json`. Se precisar de mudança neles, descreva no relatório final ("Integração necessária").
6. Nada de dependência nova (npm), principalmente nativa no app.
7. Banco: NÃO rode SQL. Escreva `gm-financas/docs/sql/2026-12-05-<modulo>.sql`, que pode rodar mais de uma vez e só cria coisa nova (tabelas novas, colunas novas nas tabelas do seu módulo). Nunca altere tabelas de Finanças.
8. Padrão de tabela nova: coluna `grupo_id uuid not null references public.grupos(id) on delete cascade`, índice em `grupo_id` e em cada chave estrangeira, gatilho `create trigger set_grupo_id_trigger before insert on public.<t> for each row execute function private.set_grupo_id();`, RLS ligado, política `for all to authenticated using (grupo_id = (select private.meu_grupo_id())) with check (grupo_id = (select private.meu_grupo_id()))`, política `as restrictive for delete to authenticated using (not private.bloqueio_exclusao_total())`, `grant select, insert, update, delete ... to authenticated` e `grant all ... to service_role`. Modelo: `docs/sql/2026-12-05-control-tudo-bases.sql`.
9. O cliente tipado do Supabase não conhece tabelas novas: use `(supabase as any).from("tabela")`.
10. Pessoas da casa já existem como base: tabela `pessoas_casa` (id, nome, parentesco, nascimento, user_id, foto_path, observacao, ativo), site `src/hooks/usePessoasCasa.ts`, app `src/lib/pessoas-casa.ts`.
11. Regras de cálculo ficam em um arquivo de funções puras, com cópia idêntica no site (`src/lib/`) e no app (`src/lib/`).
12. Lembretes: não edite a rotina de avisos. Calcule "o que vence e quando" em funções puras do seu módulo e mostre na tela; descreva no relatório os tipos de aviso para integração.
13. Preserve o fim de linha dos arquivos existentes (alguns são CRLF). Ao terminar, `git diff --stat` dos seus arquivos deve ser proporcional ao que mudou.
14. Conferência: `npx tsc --noEmit` em cada pasta. Olhe só erros dos seus arquivos; erro em arquivo de outro agente não é seu e não deve ser corrigido.
15. Não faça commit, push, deploy nem publicação.
16. O módulo fica oculto: só o admin do site enxerga. Não ligue nada em `modulos_globais`.
