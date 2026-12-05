import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Link2,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  Trash2,
  Undo2,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useSession } from "@/hooks/useAuthData";
import { useAcoesVaquinha, useVaquinha, type GastoEntrada } from "@/hooks/useVaquinha";
import { copiarTextoCompleto } from "@/lib/copiar-texto";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  entreQuem,
  formatarCentavos,
  fraseDoSaldo,
  resumoDaVaquinha,
  textoParaCompartilhar,
  type GastoVaquinha,
} from "@/lib/vaquinha";
import { FormVaquinhaDialog } from "./FormVaquinhaDialog";
import { GastoDialog } from "./GastoDialog";

const erroDe = (e: unknown) => (e instanceof Error ? e.message : "Não foi possível concluir.");

/** Uma vaquinha aberta: participantes, gastos, resumo com acertos, compartilhar e encerrar. */
export function VaquinhaDetalhe({ id, onVoltar }: { id: string; onVoltar: () => void }) {
  const { user } = useSession();
  const { data, isLoading, error } = useVaquinha(id);
  const acoes = useAcoesVaquinha();
  const [novoNome, setNovoNome] = useState("");
  const [editando, setEditando] = useState(false);
  const [gastoAberto, setGastoAberto] = useState<{ gasto: GastoVaquinha | null } | null>(null);

  const participantes = useMemo(() => data?.participantes ?? [], [data]);
  const gastos = useMemo(() => data?.gastos ?? [], [data]);
  const pagamentos = useMemo(() => data?.pagamentos ?? [], [data]);
  const resumo = useMemo(
    () => resumoDaVaquinha(participantes, gastos, pagamentos),
    [participantes, gastos, pagamentos],
  );

  if (isLoading) return <p className="text-sm text-muted-foreground">Carregando...</p>;
  if (error || !data) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-destructive">
          {error ? erroDe(error) : "Vaquinha não encontrada."}
        </p>
        <Button variant="outline" onClick={onVoltar}>
          <ArrowLeft className="size-4" /> Voltar
        </Button>
      </div>
    );
  }

  const v = data.vaquinha;
  const travada = v.encerrada;
  const nome = (pid: string) => participantes.find((p) => p.id === pid)?.nome ?? "Alguém";
  const eu = participantes.find((p) => p.user_id && p.user_id === user?.id) ?? null;
  const minhaParte = eu ? (resumo.saldos.find((s) => s.participanteId === eu.id)?.deveu ?? 0) : 0;
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/vaquinha/${v.token}`;
  const emUso = new Set<string>([
    ...gastos.flatMap((g) => [g.pagoPor, ...g.partes.map((p) => p.participanteId)]),
    ...pagamentos.flatMap((p) => [p.de, p.para]),
  ]);

  const rodar = (promessa: Promise<unknown>, ok?: string) =>
    promessa.then(() => ok && toast.success(ok)).catch((e) => toast.error(erroDe(e)));

  async function copiar(texto: string, ok: string) {
    if (await copiarTextoCompleto(texto)) toast.success(ok);
    else toast.error("Não foi possível copiar. Selecione o texto e copie manualmente.");
  }

  function adicionarParticipante() {
    const n = novoNome.trim();
    if (!n) return;
    if (participantes.some((p) => p.nome.trim().toLowerCase() === n.toLowerCase())) {
      toast.error("Já existe alguém com esse nome. Use um apelido para diferenciar.");
      return;
    }
    setNovoNome("");
    void rodar(
      acoes.adicionarParticipante.mutateAsync({
        vaquinhaId: id,
        nome: n,
        ordem: participantes.length,
      }),
    );
  }

  function salvarGasto(g: GastoEntrada) {
    void rodar(
      acoes.salvarGasto.mutateAsync({ vaquinhaId: id, gasto: g }).then(() => setGastoAberto(null)),
      "Gasto salvo.",
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start gap-3">
        <Button variant="ghost" size="sm" onClick={onVoltar}>
          <ArrowLeft className="size-4" /> Vaquinhas
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold">
            <span className="break-words">{v.titulo}</span>
            {travada && <Badge variant="secondary">Encerrada</Badge>}
          </h2>
          <p className="text-sm text-muted-foreground tabular-nums">
            {formatDate(v.data)} · {formatarCentavos(resumo.totalCentavos)} no total
          </p>
          {v.observacao && <p className="mt-1 text-sm text-muted-foreground">{v.observacao}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setEditando(true)}>
            <Pencil className="size-4" /> Editar
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (
                !travada &&
                !window.confirm(
                  "Encerrar a vaquinha? Ela fica só para consulta. Você pode reabrir depois.",
                )
              )
                return;
              void rodar(
                acoes.encerrar.mutateAsync({ id, encerrada: !travada }),
                travada ? "Vaquinha reaberta." : "Vaquinha encerrada.",
              );
            }}
          >
            {travada ? <LockOpen className="size-4" /> : <Lock className="size-4" />}{" "}
            {travada ? "Reabrir" : "Encerrar"}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive"
            onClick={() => {
              if (
                !window.confirm(
                  `Excluir a vaquinha "${v.titulo}" com todos os gastos? O link público para de funcionar.`,
                )
              )
                return;
              void rodar(acoes.excluir.mutateAsync(id).then(onVoltar), "Vaquinha excluída.");
            }}
          >
            <Trash2 className="size-4" /> Excluir
          </Button>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <Card>
            <CardContent className="space-y-4 p-6">
              <h3 className="text-lg font-semibold">Participantes</h3>
              <p className="text-sm text-muted-foreground">
                Basta o nome. Ninguém precisa ter conta: quem não tem vê o resultado pelo link.
              </p>
              {!travada && (
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    adicionarParticipante();
                  }}
                >
                  <Input
                    aria-label="Nome do participante"
                    maxLength={60}
                    placeholder="Nome e Enter"
                    value={novoNome}
                    onChange={(e) => setNovoNome(e.target.value)}
                  />
                  <Button type="submit" variant="secondary" disabled={!novoNome.trim()}>
                    <Plus className="size-4" /> Adicionar
                  </Button>
                </form>
              )}
              <ul className="divide-y">
                {participantes.map((p) => (
                  <li key={p.id} className="flex min-h-11 items-center gap-2 py-1.5 text-sm">
                    <span className="flex-1 break-words font-medium">{p.nome}</span>
                    {eu?.id === p.id ? (
                      <Badge variant="outline">Você</Badge>
                    ) : (
                      !travada &&
                      user?.id && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            void rodar(
                              acoes.marcarSouEu.mutateAsync({
                                vaquinhaId: id,
                                participanteId: p.id,
                                userId: user.id,
                              }),
                            )
                          }
                        >
                          Sou eu
                        </Button>
                      )
                    )}
                    {!travada && (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Renomear ${p.nome}`}
                          onClick={() => {
                            const n = window.prompt("Novo nome", p.nome)?.trim();
                            if (n && n !== p.nome)
                              void rodar(
                                acoes.renomearParticipante.mutateAsync({
                                  id: p.id,
                                  nome: n.slice(0, 60),
                                }),
                              );
                          }}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remover ${p.nome}`}
                          disabled={emUso.has(p.id)}
                          title={emUso.has(p.id) ? "Aparece em gastos ou pagamentos" : undefined}
                          onClick={() => void rodar(acoes.removerParticipante.mutateAsync(p.id))}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-4 p-6">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold">Gastos</h3>
                {!travada && (
                  <Button
                    disabled={participantes.length < 2}
                    onClick={() => setGastoAberto({ gasto: null })}
                  >
                    <Plus className="size-4" /> Novo gasto
                  </Button>
                )}
              </div>
              {participantes.length < 2 && (
                <p className="text-sm text-muted-foreground">
                  Adicione pelo menos duas pessoas para lançar gastos.
                </p>
              )}
              {participantes.length >= 2 && gastos.length === 0 && (
                <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Nenhum gasto ainda. Lance o primeiro: quem pagou e quanto.
                </p>
              )}
              <ul className="divide-y">
                {gastos.map((g) => (
                  <li key={g.id} className="flex items-start gap-2 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-medium">{g.descricao}</p>
                      <p className="text-xs text-muted-foreground">
                        {nome(g.pagoPor)} pagou · divide: {entreQuem(g, participantes)}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums">
                      {formatarCentavos(g.valorCentavos)}
                    </span>
                    {!travada && (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Editar ${g.descricao}`}
                          onClick={() => setGastoAberto({ gasto: g })}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Excluir ${g.descricao}`}
                          onClick={() => {
                            if (window.confirm(`Excluir o gasto "${g.descricao}"?`))
                              void rodar(acoes.excluirGasto.mutateAsync(g.id));
                          }}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardContent className="space-y-4 p-6">
              <h3 className="text-lg font-semibold">Quem paga quem</h3>
              {gastos.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  O acerto aparece aqui depois do primeiro gasto.
                </p>
              ) : resumo.acertos.length === 0 ? (
                <p className="flex items-center gap-2 text-sm font-medium text-success">
                  <Check className="size-4" /> Tudo certo, ninguém deve nada.
                </p>
              ) : (
                <ul className="space-y-2">
                  {resumo.acertos.map((a) => (
                    <li
                      key={`${a.de}-${a.para}`}
                      className="flex flex-wrap items-center gap-3 rounded-2xl border p-3"
                    >
                      <p className="min-w-0 flex-1 text-sm">
                        <b className="font-semibold">{nome(a.de)}</b> paga{" "}
                        <b className="font-semibold tabular-nums">
                          {formatarCentavos(a.valorCentavos)}
                        </b>{" "}
                        para <b className="font-semibold">{nome(a.para)}</b>
                      </p>
                      {!travada && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            void rodar(
                              acoes.marcarPago.mutateAsync({
                                vaquinhaId: id,
                                de: a.de,
                                para: a.para,
                                valorCentavos: a.valorCentavos,
                              }),
                              "Pagamento marcado como feito.",
                            )
                          }
                        >
                          <Check className="size-4" /> Marcar como pago
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-muted-foreground">
                O Control ALL só faz a conta e registra. O pagamento é feito por fora (Pix,
                dinheiro).
              </p>

              {pagamentos.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">Pagamentos já feitos</h4>
                  <ul className="divide-y text-sm">
                    {pagamentos.map((p) => (
                      <li key={p.id} className="flex items-center gap-2 py-2">
                        <span className="min-w-0 flex-1">
                          {nome(p.de)} pagou{" "}
                          <span className="tabular-nums">{formatarCentavos(p.valorCentavos)}</span>{" "}
                          para {nome(p.para)}
                        </span>
                        {!travada && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void rodar(acoes.desfazerPagamento.mutateAsync(p.id))}
                          >
                            <Undo2 className="size-4" /> Desfazer
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-6">
              <h3 className="text-lg font-semibold">Saldo de cada um</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="py-1.5 font-medium">Pessoa</th>
                      <th className="py-1.5 text-right font-medium">Pagou</th>
                      <th className="py-1.5 text-right font-medium">Sua parte</th>
                      <th className="py-1.5 text-right font-medium">Situação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {resumo.saldos.map((s) => (
                      <tr key={s.participanteId}>
                        <td className="py-2 font-medium">{s.nome}</td>
                        <td className="py-2 text-right tabular-nums">
                          {formatarCentavos(s.pagou)}
                        </td>
                        <td className="py-2 text-right tabular-nums">
                          {formatarCentavos(s.deveu)}
                        </td>
                        <td
                          className={cn(
                            "py-2 text-right",
                            s.saldo > 0 && "text-success",
                            s.saldo < 0 && "text-destructive",
                          )}
                        >
                          {fraseDoSaldo(s.saldo)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-6">
              <h3 className="text-lg font-semibold">Compartilhar</h3>
              <p className="text-sm text-muted-foreground">
                Quem recebe o link só vê o resultado. Não precisa de conta e não consegue alterar
                nada.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() =>
                    void copiar(
                      textoParaCompartilhar({
                        titulo: v.titulo,
                        data: v.data,
                        chavePix: v.chave_pix,
                        link,
                        participantes,
                        gastos,
                        pagamentos,
                      }),
                      "Texto copiado. É só colar no WhatsApp.",
                    )
                  }
                >
                  <Copy className="size-4" /> Copiar texto para o WhatsApp
                </Button>
                <Button variant="outline" onClick={() => void copiar(link, "Link copiado.")}>
                  <Link2 className="size-4" /> Copiar link público
                </Button>
              </div>
              {v.chave_pix ? (
                <p className="text-sm">
                  Chave Pix: <span className="break-all font-medium">{v.chave_pix}</span>
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Dica: em Editar, informe a chave Pix de quem recebe para ela ir junto no texto.
                </p>
              )}
            </CardContent>
          </Card>

          {eu && gastos.length > 0 && (
            <Card>
              <CardContent className="space-y-3 p-6">
                <h3 className="flex items-center gap-2 text-lg font-semibold">
                  <Wallet className="size-5 text-primary" /> Minha parte em Finanças
                </h3>
                {eu.despesa_id ? (
                  <>
                    <p className="text-sm">
                      Lançada em Despesas:{" "}
                      <b className="tabular-nums">
                        {formatarCentavos(eu.despesa_valor_centavos ?? 0)}
                      </b>{" "}
                      (categoria Lazer).
                    </p>
                    {eu.despesa_valor_centavos !== minhaParte && (
                      <p className="text-sm text-destructive">
                        Sua parte mudou para {formatarCentavos(minhaParte)}. Remova o lançamento e
                        lance de novo para atualizar.
                      </p>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={acoes.removerMinhaParte.isPending}
                      onClick={() => {
                        if (
                          !eu.despesa_id ||
                          !window.confirm("Remover a despesa lançada em Finanças?")
                        )
                          return;
                        void rodar(
                          acoes.removerMinhaParte.mutateAsync({
                            participanteId: eu.id,
                            despesaId: eu.despesa_id,
                          }),
                          "Lançamento removido.",
                        );
                      }}
                    >
                      Remover lançamento
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="text-sm text-muted-foreground">
                      Sua parte nesta vaquinha é{" "}
                      <b className="tabular-nums text-foreground">{formatarCentavos(minhaParte)}</b>
                      . Você pode lançar esse valor como uma despesa sua, na data da vaquinha. Se
                      você já lançou a compra inteira em Finanças (cartão, por exemplo), não lance
                      de novo.
                    </p>
                    <Button
                      variant="secondary"
                      disabled={minhaParte <= 0 || acoes.lancarMinhaParte.isPending}
                      onClick={() =>
                        void rodar(
                          acoes.lancarMinhaParte.mutateAsync({
                            participanteId: eu.id,
                            titulo: v.titulo,
                            data: v.data,
                            valorCentavos: minhaParte,
                            userId: user?.id ?? null,
                          }),
                          "Sua parte foi lançada em Despesas.",
                        )
                      }
                    >
                      Lançar minha parte como despesa
                    </Button>
                  </>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <FormVaquinhaDialog
        aberto={editando}
        inicial={
          editando
            ? {
                titulo: v.titulo,
                data: v.data,
                observacao: v.observacao ?? "",
                chavePix: v.chave_pix ?? "",
              }
            : null
        }
        salvando={acoes.editar.isPending}
        onFechar={() => setEditando(false)}
        onSalvar={(f) =>
          void rodar(
            acoes.editar.mutateAsync({ id, ...f }).then(() => setEditando(false)),
            "Vaquinha atualizada.",
          )
        }
      />
      <GastoDialog
        aberto={!!gastoAberto}
        participantes={participantes}
        gasto={gastoAberto?.gasto ?? null}
        pagadorPadrao={eu?.id ?? null}
        salvando={acoes.salvarGasto.isPending}
        onFechar={() => setGastoAberto(null)}
        onSalvar={salvarGasto}
      />
    </div>
  );
}
