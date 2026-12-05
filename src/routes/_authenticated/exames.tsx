import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { BellRing, Info, Plus } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/AppLayout";
import { CompartilharExames } from "@/components/CompartilharModulos";
import { PessoasCasaBotao } from "@/components/pessoas/PessoasCasa";
import { EvolucaoIndicadores } from "@/components/saude/EvolucaoIndicadores";
import { ExameNovo } from "@/components/saude/ExameNovo";
import { FichaSaude } from "@/components/saude/FichaSaude";
import { GastosSaude } from "@/components/saude/GastosSaude";
import { LinhaDoTempoSaude } from "@/components/saude/LinhaDoTempoSaude";
import { RegistroSaudeDialog, type AlvoRegistro } from "@/components/saude/RegistroSaudeDialog";
import { SeletorPessoa } from "@/components/saude/SeletorPessoa";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePessoasCasa } from "@/hooks/usePessoasCasa";
import {
  useExcluirConsulta,
  useExcluirEvento,
  useExcluirExame,
  useSaude,
  type Consulta,
  type EventoSaude,
  type Exame,
} from "@/hooks/useSaude";
import {
  agruparIndicadores,
  AVISO_PRIVACIDADE_SAUDE,
  AVISO_SAUDE,
  chavePessoa,
  filtrarLinhaDoTempo,
  lembretesDeRetorno,
  montarLinhaDoTempo,
  nomePessoa,
  PESSOA_COMPARTILHADO,
  PESSOA_EU,
  type ItemLinhaTempo,
  type TipoLinhaTempo,
} from "@/lib/saude-regras";

// 05/12/2026 (Control Tudo): o módulo Exames virou Saúde. A rota continua /exames para não quebrar menu e links.
// Componentes em src/components/saude, dados em src/hooks/useSaude.ts, regras em src/lib/saude-regras.ts.
// Espelho no app: controlall/src/app/mais/exames.tsx.
export const Route = createFileRoute("/_authenticated/exames")({
  head: () => ({ meta: [{ title: "Saúde | Control ALL" }] }),
  component: Saude,
});

const hojeISO = () => new Date().toLocaleDateString("sv-SE");
// Listas vazias fixas, para os cálculos memorizados não refazerem a cada desenho da tela.
const SEM_EXAMES: Exame[] = [];
const SEM_CONSULTAS: Consulta[] = [];
const SEM_EVENTOS: EventoSaude[] = [];

function Saude() {
  const { data: pessoas = [] } = usePessoasCasa();
  const { data: saude, isLoading, error } = useSaude();
  const excluirExame = useExcluirExame();
  const excluirConsulta = useExcluirConsulta();
  const excluirEvento = useExcluirEvento();
  const [pessoa, setPessoa] = useState<string>(PESSOA_EU);
  const [aba, setAba] = useState("linha");
  const [tipos, setTipos] = useState<TipoLinhaTempo[]>([]);
  const [alvo, setAlvo] = useState<AlvoRegistro | null>(null);

  const meuId = saude?.meuId ?? null;
  const exames = saude?.exames ?? SEM_EXAMES;
  const consultas = saude?.consultas ?? SEM_CONSULTAS;
  const eventos = saude?.eventos ?? SEM_EVENTOS;
  const fichas = saude?.fichas ?? [];
  const faltaBanco = saude?.faltaBanco ?? false;

  const linha = useMemo(
    () => montarLinhaDoTempo({ exames, consultas, eventos }, meuId),
    [exames, consultas, eventos, meuId],
  );
  const chavesExtras = useMemo(() => [...new Set(linha.map((i) => i.pessoa))], [linha]);
  const itensDaPessoa = useMemo(
    () => filtrarLinhaDoTempo(linha, pessoa, tipos),
    [linha, pessoa, tipos],
  );
  const series = useMemo(
    () =>
      agruparIndicadores(
        exames
          .filter((e) => chavePessoa(e, meuId) === pessoa)
          .flatMap((e) =>
            e.exame_medicoes.map((m) => ({
              indicador: m.indicador,
              valor: m.valor,
              valor_texto: m.valor_texto,
              unidade: m.unidade,
              referencia: m.referencia,
              data: m.data_medicao ?? e.data_exame,
              exameId: e.id,
              exameTitulo: e.titulo,
            })),
          ),
      ),
    [exames, meuId, pessoa],
  );
  const lembretes = useMemo(
    () => lembretesDeRetorno(consultas, hojeISO(), meuId).filter((l) => l.pessoa === pessoa),
    [consultas, meuId, pessoa],
  );

  const nome = nomePessoa(pessoa, pessoas);
  const cadastro = pessoas.find((p) => p.id === pessoa) ?? null;
  const ficha =
    pessoa === PESSOA_EU
      ? fichas.find((f) => !f.pessoa_id && f.user_id === meuId)
      : pessoa === PESSOA_COMPARTILHADO
        ? fichas.find((f) => !f.pessoa_id && f.user_id !== meuId)
        : (fichas.find((f) => f.pessoa_id === pessoa && f.user_id === meuId) ??
          fichas.find((f) => f.pessoa_id === pessoa));
  const podeCriar = pessoa !== PESSOA_COMPARTILHADO;

  function resumoDoItem(i: ItemLinhaTempo): string {
    if (i.origem === "exame")
      return (exames.find((e) => e.id === i.id)?.exame_medicoes ?? [])
        .map((m) => `${m.indicador}: ${m.valor_texto ?? m.valor ?? ""} ${m.unidade ?? ""}`.trim())
        .join(" · ");
    if (i.origem === "consulta") {
      const c = consultas.find((x) => x.id === i.id);
      return [
        c?.anotacoes,
        c?.retorno_previsto
          ? `Retorno previsto: ${c.retorno_previsto.slice(8, 10)}/${c.retorno_previsto.slice(5, 7)}/${c.retorno_previsto.slice(0, 4)}`
          : "",
      ]
        .filter(Boolean)
        .join(" · ");
    }
    return eventos.find((x) => x.id === i.id)?.anotacoes ?? "";
  }

  function editar(i: ItemLinhaTempo) {
    if (i.origem === "exame") {
      const registro = exames.find((e) => e.id === i.id);
      if (registro) setAlvo({ tipo: "exame", registro });
    } else if (i.origem === "consulta") {
      const registro = consultas.find((c) => c.id === i.id);
      if (registro) setAlvo({ tipo: "consulta", registro });
    } else {
      const registro = eventos.find((e) => e.id === i.id);
      if (registro) setAlvo({ tipo: "evento", registro });
    }
  }

  function excluir(i: ItemLinhaTempo) {
    const fim = {
      onSuccess: () => toast.success("Registro excluído."),
      onError: (e: any) => toast.error(e?.message ?? "Não foi possível excluir."),
    };
    if (i.origem === "exame") {
      const registro = exames.find((e) => e.id === i.id);
      if (registro && window.confirm("Excluir este exame, os resultados e o arquivo anexado?"))
        excluirExame.mutate(registro, fim);
    } else if (i.origem === "consulta") {
      const registro = consultas.find((c) => c.id === i.id);
      if (
        registro &&
        window.confirm(
          registro.despesa_id
            ? "Excluir esta consulta? A despesa lançada em Finanças também será excluída."
            : "Excluir esta consulta?",
        )
      )
        excluirConsulta.mutate(registro, fim);
    } else {
      const registro = eventos.find((e) => e.id === i.id);
      if (
        registro &&
        window.confirm(
          registro.despesa_id
            ? "Excluir este evento? A despesa lançada em Finanças também será excluída."
            : "Excluir este evento?",
        )
      )
        excluirEvento.mutate(registro, fim);
    }
  }

  return (
    <AppLayout
      title="Saúde"
      description="Exames, consultas e ficha de cada pessoa da casa, privados por padrão"
      actions={
        <div className="flex flex-wrap gap-2">
          <PessoasCasaBotao />
          <CompartilharExames />
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-2xl border bg-muted/40 p-4 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" />
          <p>
            {AVISO_SAUDE} {AVISO_PRIVACIDADE_SAUDE}
          </p>
        </div>

        {error && (
          <p className="rounded-2xl border border-destructive/40 p-4 text-sm text-destructive">
            Não foi possível carregar os registros de saúde. Atualize a página para tentar de novo.
          </p>
        )}
        {faltaBanco && (
          <p className="rounded-2xl border p-4 text-sm text-muted-foreground">
            Consultas, eventos e ficha ainda não estão disponíveis nesta conta. Os exames continuam
            funcionando.
          </p>
        )}

        <SeletorPessoa
          pessoas={pessoas}
          chavesExtras={chavesExtras}
          valor={pessoa}
          onChange={(c) => {
            setPessoa(c);
            setTipos([]);
          }}
        />

        {lembretes.length > 0 && (
          <ul className="space-y-1 rounded-2xl border p-4">
            {lembretes.map((l) => (
              <li key={l.consultaId} className="flex items-center gap-2 text-sm">
                <BellRing className="size-4 shrink-0 text-primary" /> {l.mensagem}
              </li>
            ))}
          </ul>
        )}

        <Tabs value={aba} onValueChange={setAba}>
          <TabsList className="h-auto flex-wrap justify-start">
            <TabsTrigger value="linha">Linha do tempo</TabsTrigger>
            <TabsTrigger value="exame">Novo exame</TabsTrigger>
            <TabsTrigger value="evolucao">Evolução</TabsTrigger>
            <TabsTrigger value="ficha">Ficha de saúde</TabsTrigger>
            <TabsTrigger value="gastos">Gastos</TabsTrigger>
          </TabsList>

          <TabsContent value="linha" className="space-y-4">
            {podeCriar && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setAba("exame")}>
                  <Plus className="size-4" /> Exame
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={faltaBanco}
                  onClick={() => setAlvo({ tipo: "consulta" })}
                >
                  <Plus className="size-4" /> Consulta
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={faltaBanco}
                  onClick={() => setAlvo({ tipo: "evento" })}
                >
                  <Plus className="size-4" /> Vacina, cirurgia ou outro
                </Button>
              </div>
            )}
            {isLoading ? (
              <p className="text-sm text-muted-foreground">Carregando...</p>
            ) : (
              <LinhaDoTempoSaude
                itens={itensDaPessoa}
                tipos={tipos}
                onTipos={setTipos}
                resumoDoItem={resumoDoItem}
                onEditar={editar}
                onExcluir={excluir}
              />
            )}
          </TabsContent>

          <TabsContent value="exame">
            {podeCriar ? (
              <ExameNovo pessoaChave={pessoa} nome={nome} onSalvo={() => setAba("linha")} />
            ) : (
              <p className="text-sm text-muted-foreground">
                Escolha "Eu" ou uma pessoa da casa para registrar um exame.
              </p>
            )}
          </TabsContent>

          <TabsContent value="evolucao">
            <EvolucaoIndicadores series={series} />
          </TabsContent>

          <TabsContent value="ficha">
            <FichaSaude
              pessoaChave={pessoa}
              nome={nome}
              nascimento={cadastro?.nascimento ?? null}
              ficha={ficha ?? null}
              meuId={meuId}
              bloqueada={faltaBanco}
            />
          </TabsContent>

          <TabsContent value="gastos">
            <GastosSaude itens={linha} pessoas={pessoas} />
          </TabsContent>
        </Tabs>
      </div>

      <RegistroSaudeDialog
        alvo={alvo}
        pessoaPadrao={pessoa}
        pessoas={pessoas}
        meuId={meuId}
        onFechar={() => setAlvo(null)}
      />
    </AppLayout>
  );
}
