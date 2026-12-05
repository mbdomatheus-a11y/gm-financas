import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { mascararMoeda } from "@/lib/moeda-input";
import { cn } from "@/lib/utils";
import {
  centavosDeTexto,
  centavosParaCampo,
  divisaoDoGasto,
  formatarCentavos,
  MODOS_DIVISAO,
  validarGasto,
  type GastoVaquinha,
  type ModoDivisao,
  type ParticipanteVaquinha,
} from "@/lib/vaquinha";
import type { GastoEntrada } from "@/hooks/useVaquinha";

const botaoOpcao = (ativo: boolean) =>
  cn(
    "min-h-10 rounded-full border px-4 text-sm font-medium transition-colors",
    ativo
      ? "border-primary bg-primary text-primary-foreground"
      : "border-input bg-background hover:bg-accent",
  );

/**
 * Lançar gasto de forma rápida: descrição, valor, quem pagou e entre quem divide.
 * O padrão é dividir igual entre todos; os outros modos só aparecem se a pessoa escolher.
 */
export function GastoDialog({
  aberto,
  participantes,
  gasto,
  pagadorPadrao,
  salvando,
  onFechar,
  onSalvar,
}: {
  aberto: boolean;
  participantes: ParticipanteVaquinha[];
  gasto?: GastoVaquinha | null;
  pagadorPadrao?: string | null;
  salvando: boolean;
  onFechar: () => void;
  onSalvar: (g: GastoEntrada) => void;
}) {
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [pagoPor, setPagoPor] = useState("");
  const [modo, setModo] = useState<ModoDivisao>("todos");
  const [marcados, setMarcados] = useState<Record<string, boolean>>({});
  const [valores, setValores] = useState<Record<string, string>>({});
  const [partes, setPartes] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (!aberto) return;
    setErro("");
    setDescricao(gasto?.descricao ?? "");
    setValor(gasto ? centavosParaCampo(gasto.valorCentavos) : "");
    setPagoPor(gasto?.pagoPor ?? pagadorPadrao ?? participantes[0]?.id ?? "");
    setModo(gasto?.modo ?? "todos");
    const dentro = new Map((gasto?.partes ?? []).map((p) => [p.participanteId, p]));
    const semLista = !gasto || gasto.modo === "todos";
    setMarcados(Object.fromEntries(participantes.map((p) => [p.id, semLista || dentro.has(p.id)])));
    setValores(
      Object.fromEntries(
        participantes.map((p) => [p.id, centavosParaCampo(dentro.get(p.id)?.valorCentavos ?? 0)]),
      ),
    );
    setPartes(
      Object.fromEntries(
        participantes.map((p) => [
          p.id,
          gasto?.modo === "partes" ? String(dentro.get(p.id)?.partes ?? 0).replace(".", ",") : "1",
        ]),
      ),
    );
    // Só ao abrir: se a lista recarregar com a janela aberta, não apaga o que a pessoa já digitou.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);

  const entrada: GastoEntrada = useMemo(() => {
    const lista =
      modo === "escolhidos"
        ? participantes.filter((p) => marcados[p.id]).map((p) => ({ participanteId: p.id }))
        : modo === "valor"
          ? participantes
              .filter((p) => centavosDeTexto(valores[p.id]) > 0)
              .map((p) => ({ participanteId: p.id, valorCentavos: centavosDeTexto(valores[p.id]) }))
          : modo === "partes"
            ? participantes
                .map((p) => ({
                  participanteId: p.id,
                  partes: Number(String(partes[p.id] ?? "").replace(",", ".")) || 0,
                }))
                .filter((p) => p.partes > 0)
            : [];
    return {
      ...(gasto ? { id: gasto.id } : {}),
      descricao,
      valorCentavos: centavosDeTexto(valor),
      pagoPor,
      modo,
      partes: lista,
    };
  }, [descricao, valor, pagoPor, modo, marcados, valores, partes, participantes, gasto]);

  const paraConta: GastoVaquinha = { ...entrada, id: gasto?.id ?? "novo" };
  const previa = entrada.valorCentavos > 0 ? divisaoDoGasto(paraConta, participantes) : null;
  const somaValores = entrada.partes.reduce((a, p) => a + (p.valorCentavos ?? 0), 0);

  function salvar() {
    const problema = validarGasto(paraConta, participantes);
    if (problema) {
      setErro(problema);
      return;
    }
    onSalvar(entrada);
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{gasto ? "Editar gasto" : "Novo gasto"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!salvando) salvar();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
            <div className="space-y-1.5">
              <Label htmlFor="vq-gasto-desc">O que foi</Label>
              <Input
                id="vq-gasto-desc"
                autoFocus
                maxLength={120}
                placeholder="Carne, cerveja, aluguel da chácara..."
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vq-gasto-valor">Valor (R$)</Label>
              <Input
                id="vq-gasto-valor"
                inputMode="decimal"
                placeholder="0,00"
                className="tabular-nums"
                value={valor}
                onChange={(e) => setValor(mascararMoeda(e.target.value))}
              />
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Quem pagou</legend>
            <div className="flex flex-wrap gap-2">
              {participantes.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={pagoPor === p.id}
                  className={botaoOpcao(pagoPor === p.id)}
                  onClick={() => setPagoPor(p.id)}
                >
                  {p.nome}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Divide entre</legend>
            <div className="flex flex-wrap gap-2">
              {MODOS_DIVISAO.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  aria-pressed={modo === m.value}
                  className={botaoOpcao(modo === m.value)}
                  onClick={() => setModo(m.value)}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {MODOS_DIVISAO.find((m) => m.value === modo)?.ajuda}
            </p>

            {modo === "escolhidos" && (
              <div className="grid gap-1 sm:grid-cols-2">
                {participantes.map((p) => (
                  <label
                    key={p.id}
                    className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-sm hover:bg-accent"
                  >
                    <Checkbox
                      checked={!!marcados[p.id]}
                      onCheckedChange={(v) => setMarcados({ ...marcados, [p.id]: !!v })}
                    />
                    <span className="flex-1">{p.nome}</span>
                    {previa && marcados[p.id] && (
                      <span className="tabular-nums text-muted-foreground">
                        {formatarCentavos(previa[p.id] ?? 0)}
                      </span>
                    )}
                  </label>
                ))}
              </div>
            )}

            {modo === "valor" && (
              <div className="space-y-2">
                {participantes.map((p) => (
                  <div key={p.id} className="flex items-center gap-3">
                    <Label htmlFor={`vq-valor-${p.id}`} className="flex-1 font-normal">
                      {p.nome}
                    </Label>
                    <Input
                      id={`vq-valor-${p.id}`}
                      inputMode="decimal"
                      placeholder="0,00"
                      className="w-32 tabular-nums"
                      value={valores[p.id] ?? ""}
                      onChange={(e) =>
                        setValores({ ...valores, [p.id]: mascararMoeda(e.target.value) })
                      }
                    />
                  </div>
                ))}
                {entrada.valorCentavos > 0 && (
                  <p
                    className={cn(
                      "text-xs tabular-nums",
                      somaValores === entrada.valorCentavos
                        ? "text-muted-foreground"
                        : "text-destructive",
                    )}
                  >
                    {somaValores === entrada.valorCentavos
                      ? "Fechou com o valor do gasto."
                      : somaValores < entrada.valorCentavos
                        ? `Faltam ${formatarCentavos(entrada.valorCentavos - somaValores)}`
                        : `Passou ${formatarCentavos(somaValores - entrada.valorCentavos)}`}
                  </p>
                )}
              </div>
            )}

            {modo === "partes" && (
              <div className="space-y-2">
                {participantes.map((p) => (
                  <div key={p.id} className="flex items-center gap-3">
                    <Label htmlFor={`vq-partes-${p.id}`} className="flex-1 font-normal">
                      {p.nome}
                    </Label>
                    {previa && (
                      <span className="text-sm tabular-nums text-muted-foreground">
                        {formatarCentavos(previa[p.id] ?? 0)}
                      </span>
                    )}
                    <Input
                      id={`vq-partes-${p.id}`}
                      inputMode="decimal"
                      className="w-20 text-center tabular-nums"
                      value={partes[p.id] ?? ""}
                      onChange={(e) =>
                        setPartes({
                          ...partes,
                          [p.id]: e.target.value.replace(/[^\d.,]/g, "").slice(0, 6),
                        })
                      }
                    />
                  </div>
                ))}
                <p className="text-xs text-muted-foreground">
                  Quem fica com 0 não entra neste gasto.
                </p>
              </div>
            )}

            {modo === "todos" && previa && participantes[0] && (
              <p className="text-sm tabular-nums text-muted-foreground">
                {formatarCentavos(Math.min(...participantes.map((p) => previa[p.id] ?? 0)))} para
                cada um ({participantes.length} {participantes.length === 1 ? "pessoa" : "pessoas"})
              </p>
            )}
          </fieldset>

          {erro && (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onFechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={salvando}>
              {salvando ? "Salvando..." : "Salvar gasto"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
