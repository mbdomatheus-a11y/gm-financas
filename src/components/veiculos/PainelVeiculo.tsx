import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, FileText, Loader2, Paperclip, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { formatBRL, formatDate } from "@/lib/format";
import {
  anexarDocumentoVeiculo,
  mensagemErroVeiculo,
  useOrcamentosVeiculo,
  usePlanoManutencao,
} from "@/lib/veiculo-dados";
import {
  CATEGORIAS_CUSTO,
  FILTROS_LINHA_TEMPO,
  avisosDoVeiculo,
  calcularPlano,
  custosDoVeiculo,
  hojeISO,
  kmAtualDoVeiculo,
  linhaDoTempo,
  planoDoVeiculo,
  pontosUltimos12Meses,
  rotuloMes,
  somarMeses,
  vencimentosDoVeiculo,
  type EventoRegra,
  type FiltroLinhaTempo,
} from "@/lib/veiculo-regras";
import { Abastecimentos } from "@/components/veiculos/Abastecimentos";
import { Orcamentos } from "@/components/veiculos/Orcamentos";
import { PlanoManutencao } from "@/components/veiculos/PlanoManutencao";
import { Numero, SeloSituacao, decimalBR, kmBR } from "@/components/veiculos/comum";

export function PainelVeiculo({
  veiculo,
  podeEditar,
  podeExcluir,
  userId,
  onNovoEvento,
  onExcluirEvento,
  onAbrirDocumento,
  onExcluirDocumento,
}: {
  veiculo: any;
  podeEditar: boolean;
  podeExcluir: boolean;
  userId: string | null;
  /** Abre o formulário de evento da página, já no tipo pedido. */
  onNovoEvento: (tipo?: string) => void;
  onExcluirEvento: (id: string) => void;
  onAbrirDocumento: (storagePath: string) => void;
  onExcluirDocumento: (doc: { id: string; storage_path: string }) => void;
}) {
  const qc = useQueryClient();
  const { data: planoSalvo = [] } = usePlanoManutencao();
  const { data: todosOrcamentos = [] } = useOrcamentosVeiculo();

  const eventos = useMemo(
    () =>
      ((veiculo.veiculo_eventos ?? []) as any[]).map(
        (e): EventoRegra => ({
          ...e,
          custo: e.custo != null ? Number(e.custo) : null,
          litros: e.litros != null ? Number(e.litros) : null,
          preco_litro: e.preco_litro != null ? Number(e.preco_litro) : null,
        }),
      ),
    [veiculo.veiculo_eventos],
  );
  const documentos = (veiculo.veiculo_documentos ?? []) as any[];
  const orcamentos = useMemo(
    () => todosOrcamentos.filter((o) => o.veiculo_id === veiculo.id),
    [todosOrcamentos, veiculo.id],
  );
  const hoje = hojeISO();
  const kmAtual = useMemo(() => kmAtualDoVeiculo(veiculo.km_atual, eventos), [veiculo.km_atual, eventos]);
  const plano = useMemo(
    () => planoDoVeiculo(veiculo.tipo, planoSalvo.filter((p) => p.veiculo_id === veiculo.id)),
    [veiculo.tipo, veiculo.id, planoSalvo],
  );
  const situacoes = useMemo(() => calcularPlano(plano, eventos, kmAtual, hoje), [plano, eventos, kmAtual, hoje]);
  const vencimentos = useMemo(() => vencimentosDoVeiculo(veiculo, hoje), [veiculo, hoje]);
  const avisos = useMemo(
    () =>
      // IPVA, licenciamento e seguro já aparecem no alerta do topo do cartão e nos vencimentos abaixo.
      avisosDoVeiculo(veiculo, situacoes, eventos, orcamentos, hoje).filter(
        (a) => !["veiculo_ipva", "veiculo_licenciamento", "veiculo_seguro"].includes(a.tipo),
      ),
    [veiculo, situacoes, eventos, orcamentos, hoje],
  );

  const [periodo, setPeriodo] = useState<"12m" | "tudo">("12m");
  const custos = useMemo(
    () => custosDoVeiculo(eventos, periodo === "12m" ? somarMeses(hoje, -12) : null),
    [eventos, periodo, hoje],
  );
  const pontos = useMemo(() => pontosUltimos12Meses(eventos, hoje), [eventos, hoje]);

  const [filtro, setFiltro] = useState<FiltroLinhaTempo>("todos");
  const linha = useMemo(
    () => linhaDoTempo(eventos, orcamentos, documentos, filtro),
    [eventos, orcamentos, documentos, filtro],
  );
  const [enviando, setEnviando] = useState<string | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  async function anexarAoEvento(eventoId: string, file: File) {
    setEnviando(eventoId);
    try {
      await anexarDocumentoVeiculo(veiculo.id, file, { eventoId }, userId);
      toast.success("Arquivo anexado");
      qc.invalidateQueries({ queryKey: ["veiculos"] });
    } catch (e: any) {
      toast.error(mensagemErroVeiculo(e, "Não foi possível anexar o arquivo"));
    } finally {
      setEnviando(null);
    }
  }

  const pendencias = situacoes.filter((s) => s.situacao === "vencida" || s.situacao === "perto").length;

  return (
    <Tabs defaultValue="resumo" className="border-t pt-4">
      <TabsList className="h-auto flex-wrap justify-start gap-1 rounded-2xl">
        <TabsTrigger value="resumo" className="px-3 text-xs">Resumo</TabsTrigger>
        <TabsTrigger value="manutencao" className="px-3 text-xs">
          Manutenção{pendencias > 0 ? ` (${pendencias})` : ""}
        </TabsTrigger>
        <TabsTrigger value="abastecimento" className="px-3 text-xs">Abastecimento</TabsTrigger>
        <TabsTrigger value="orcamentos" className="px-3 text-xs">Orçamentos</TabsTrigger>
        <TabsTrigger value="linha" className="px-3 text-xs">Linha do tempo</TabsTrigger>
      </TabsList>

      <TabsContent value="resumo" className="space-y-4">
        {avisos.length > 0 && (
          <div className="space-y-1.5 rounded-2xl bg-warning/10 p-3">
            {avisos.map((a) => (
              <p
                key={a.chave}
                className={cn(
                  "flex items-center gap-1.5 text-xs",
                  a.urgencia === "critica" ? "text-destructive" : "text-warning-foreground dark:text-warning",
                )}
              >
                <AlertTriangle className="size-3.5 shrink-0" /> {a.mensagem}
              </p>
            ))}
          </div>
        )}

        <div className="space-y-2">
          <p className="text-sm font-medium">Vencimentos</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {vencimentos.map((v) => (
              <div key={v.chave} className="rounded-xl border px-3 py-2 text-xs">
                <p className="flex items-center justify-between gap-2 text-sm font-medium">
                  {v.label} <SeloSituacao situacao={v.situacao} rotulo={v.situacao === "sem_dados" ? "Sem data" : undefined} />
                </p>
                <p className="text-muted-foreground tabular-nums">
                  {v.data ? `${formatDate(v.data)} · ${v.texto.toLowerCase()}` : "Cadastre a data no veículo"}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium">Custo do veículo</p>
            <Select value={periodo} onValueChange={(v) => setPeriodo(v as "12m" | "tudo")}>
              <SelectTrigger className="ml-auto h-8 w-auto text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="12m">Últimos 12 meses</SelectItem>
                <SelectItem value="tudo">Desde o início</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Numero rotulo="Total" valor={formatBRL(custos.total)} />
            <Numero
              rotulo="Custo por km"
              valor={custos.custoPorKm != null ? `R$ ${decimalBR(custos.custoPorKm, 2)}` : "Sem dados"}
              apoio={
                custos.kmRodados != null
                  ? `${kmBR(custos.kmRodados)} entre os registros`
                  : "registre o km em pelo menos 2 eventos"
              }
            />
            {CATEGORIAS_CUSTO.map((c) => (
              <Numero
                key={c.value}
                rotulo={c.label}
                valor={formatBRL(custos.porCategoria[c.value])}
                apoio={custos.total > 0 ? `${Math.round((custos.porCategoria[c.value] / custos.total) * 100)}% do total` : undefined}
              />
            ))}
          </div>
          {custos.porMes.length > 0 && (
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-xs tabular-nums">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Mês</th>
                    {CATEGORIAS_CUSTO.map((c) => (
                      <th key={c.value} className="px-3 py-2 text-right font-medium">{c.label}</th>
                    ))}
                    <th className="px-3 py-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {custos.porMes.map((m) => (
                    <tr key={m.mes} className="border-b last:border-0">
                      <td className="px-3 py-1.5">{rotuloMes(m.mes)}</td>
                      {CATEGORIAS_CUSTO.map((c) => (
                        <td key={c.value} className="px-3 py-1.5 text-right">
                          {m[c.value] > 0 ? formatBRL(m[c.value]) : "0"}
                        </td>
                      ))}
                      <td className="px-3 py-1.5 text-right font-semibold">{formatBRL(m.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-[11px] text-muted-foreground">
            Soma só o que foi registrado neste veículo (abastecimentos, manutenções, seguro, impostos e outros eventos com custo).
            {pontos > 0 ? ` Multas registradas nos últimos 12 meses somam ${pontos} ${pontos === 1 ? "ponto" : "pontos"}.` : ""}
          </p>
        </div>
      </TabsContent>

      <TabsContent value="manutencao">
        <PlanoManutencao
          veiculoId={veiculo.id}
          plano={plano}
          situacoes={situacoes}
          kmAtual={kmAtual}
          podeEditar={podeEditar}
          onRegistrar={(tipo) => onNovoEvento(tipo)}
        />
      </TabsContent>

      <TabsContent value="abastecimento">
        <Abastecimentos
          veiculoId={veiculo.id}
          eventos={eventos}
          kmAtual={kmAtual}
          podeEditar={podeEditar}
          podeExcluir={podeExcluir}
          userId={userId}
          onExcluirEvento={onExcluirEvento}
        />
      </TabsContent>

      <TabsContent value="orcamentos">
        <Orcamentos
          veiculoId={veiculo.id}
          orcamentos={orcamentos}
          documentos={documentos}
          kmAtual={kmAtual}
          podeEditar={podeEditar}
          podeExcluir={podeExcluir}
          userId={userId}
          onAbrirDocumento={onAbrirDocumento}
        />
      </TabsContent>

      <TabsContent value="linha" className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <Select value={filtro} onValueChange={(v) => setFiltro(v as FiltroLinhaTempo)}>
            <SelectTrigger className="h-8 w-auto text-xs">
              <SelectValue placeholder="Filtrar" />
            </SelectTrigger>
            <SelectContent>
              {FILTROS_LINHA_TEMPO.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {podeEditar && (
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => onNovoEvento()}>
              <Plus className="size-3.5" /> Novo evento
            </Button>
          )}
        </div>
        {linha.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-4 text-center text-xs text-muted-foreground">
            Nada registrado{filtro !== "todos" ? " neste filtro" : ""}.
          </p>
        ) : (
          <div className="space-y-2">
            {linha.map((item) => {
              const docsDoItem =
                item.origem === "evento"
                  ? documentos.filter((d) => d.evento_id === item.id)
                  : item.origem === "orcamento"
                    ? documentos.filter((d) => d.orcamento_id === item.id && !d.evento_id)
                    : documentos.filter((d) => d.id === item.id);
              const evento = item.origem === "evento" ? eventos.find((e) => e.id === item.id) : null;
              return (
                <div key={item.chave} className="flex items-start gap-2 rounded-xl border px-3 py-2 text-xs">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {item.titulo}{" "}
                      <span className="font-normal text-muted-foreground tabular-nums">
                        {item.data ? `· ${formatDate(item.data)}` : ""}
                        {item.km != null ? ` · ${kmBR(item.km)}` : ""}
                        {item.valor != null ? ` · ${formatBRL(item.valor)}` : ""}
                        {evento?.despesa_id ? " · aparece em despesas" : ""}
                      </span>
                    </p>
                    {item.detalhe && <p className="text-muted-foreground">{item.detalhe}</p>}
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      {docsDoItem.map((doc) => (
                        <Badge
                          key={doc.id}
                          variant="outline"
                          className="cursor-pointer gap-1"
                          onClick={() => onAbrirDocumento(doc.storage_path)}
                        >
                          <FileText className="size-3" /> <span className="max-w-40 truncate">{doc.nome}</span>
                          {podeExcluir && (
                            <Trash2
                              className="size-3 text-muted-foreground hover:text-destructive"
                              onClick={(click) => {
                                click.stopPropagation();
                                onExcluirDocumento(doc);
                              }}
                            />
                          )}
                        </Badge>
                      ))}
                      {podeEditar && item.origem === "evento" && (
                        <>
                          <input
                            ref={(el) => {
                              inputs.current[item.id] = el;
                            }}
                            type="file"
                            accept=".pdf,image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={(change) => {
                              const file = change.target.files?.[0];
                              if (file) void anexarAoEvento(item.id, file);
                              change.target.value = "";
                            }}
                          />
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-2 text-xs"
                            disabled={enviando === item.id}
                            onClick={() => inputs.current[item.id]?.click()}
                          >
                            {enviando === item.id ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : (
                              <Paperclip className="size-3" />
                            )}{" "}
                            Anexar nota ou orçamento
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                  {podeExcluir && item.origem === "evento" && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6 shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() => onExcluirEvento(item.id)}
                      aria-label="Excluir evento"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </TabsContent>
    </Tabs>
  );
}
