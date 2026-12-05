import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";

import { Field } from "@/routes/_authenticated/receitas";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDate } from "@/lib/format";
import { mensagemErroVeiculo, salvarItemPlano } from "@/lib/veiculo-dados";
import type { ItemPlano, SituacaoItemPlano } from "@/lib/veiculo-regras";
import { SeloSituacao, kmBR } from "@/components/veiculos/comum";

export function PlanoManutencao({
  veiculoId,
  plano,
  situacoes,
  kmAtual,
  podeEditar,
  onRegistrar,
}: {
  veiculoId: string;
  plano: ItemPlano[];
  situacoes: SituacaoItemPlano[];
  kmAtual: number | null;
  podeEditar: boolean;
  onRegistrar: (tipo: string) => void;
}) {
  const qc = useQueryClient();
  const [editando, setEditando] = useState<ItemPlano | null>(null);
  const [form, setForm] = useState({ km: "", meses: "", ativo: true });
  const desligados = plano.filter((i) => !i.ativo);

  function abrir(item: ItemPlano) {
    setEditando(item);
    setForm({
      km: item.intervaloKm != null ? String(item.intervaloKm) : "",
      meses: item.intervaloMeses != null ? String(item.intervaloMeses) : "",
      ativo: item.ativo,
    });
  }

  const salvar = useMutation({
    mutationFn: async () => {
      if (!editando) return;
      const km = form.km.trim() ? Math.trunc(Number(form.km.replace(/\./g, ""))) : null;
      const meses = form.meses.trim() ? Math.trunc(Number(form.meses)) : null;
      if ((km !== null && !(km > 0)) || (meses !== null && !(meses > 0))) {
        throw new Error("Use números maiores que zero ou deixe em branco.");
      }
      if (form.ativo && km === null && meses === null) {
        throw new Error("Informe o intervalo em km, em meses ou os dois.");
      }
      await salvarItemPlano(veiculoId, editando.chave, {
        intervalo_km: km,
        intervalo_meses: meses,
        ativo: form.ativo,
      });
    },
    onSuccess: () => {
      toast.success("Plano atualizado");
      setEditando(null);
      qc.invalidateQueries({ queryKey: ["veiculos"] });
    },
    onError: (e: any) => toast.error(mensagemErroVeiculo(e)),
  });

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Cada item vence por km ou por tempo, o que vier primeiro, contando da última vez registrada.
        {kmAtual != null ? ` Km atual: ${kmBR(kmAtual)}.` : " Informe o km atual do veículo para a conta por km."}{" "}
        Os intervalos são um ponto de partida: confira o manual e ajuste.
      </p>
      <div className="space-y-2">
        {situacoes.map((s) => (
          <div key={s.item.chave} className="flex items-start gap-2 rounded-xl border px-3 py-2 text-xs">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                {s.item.label} <SeloSituacao situacao={s.situacao} />
              </p>
              <p className="text-muted-foreground">{s.texto}</p>
              <p className="text-muted-foreground tabular-nums">
                A cada{" "}
                {[
                  s.item.intervaloKm != null ? kmBR(s.item.intervaloKm) : null,
                  s.item.intervaloMeses != null
                    ? `${s.item.intervaloMeses} ${s.item.intervaloMeses === 1 ? "mês" : "meses"}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" ou ")}
                {s.ultimaData
                  ? ` · última em ${formatDate(s.ultimaData)}${s.ultimoKm != null ? ` com ${kmBR(s.ultimoKm)}` : ""}`
                  : ""}
              </p>
            </div>
            {podeEditar && (
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-xs"
                  onClick={() => onRegistrar(s.item.tipoRegistro)}
                >
                  <Plus className="size-3" /> Registrar
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7 text-muted-foreground"
                  onClick={() => abrir(s.item)}
                  aria-label={`Ajustar intervalo de ${s.item.label}`}
                >
                  <Pencil className="size-3.5" />
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>
      {desligados.length > 0 && podeEditar && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          Fora do plano:
          {desligados.map((i) => (
            <Button key={i.chave} size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => abrir(i)}>
              <Plus className="size-3" /> {i.label}
            </Button>
          ))}
        </div>
      )}

      <Dialog open={!!editando} onOpenChange={(o) => !o && setEditando(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{editando?.label}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="A cada quantos km">
              <Input
                inputMode="numeric"
                placeholder="Ex.: 10000"
                value={form.km}
                onChange={(e) => setForm({ ...form, km: e.target.value })}
              />
            </Field>
            <Field label="A cada quantos meses">
              <Input
                inputMode="numeric"
                placeholder="Ex.: 12"
                value={form.meses}
                onChange={(e) => setForm({ ...form, meses: e.target.value })}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <Checkbox checked={form.ativo} onCheckedChange={(v) => setForm({ ...form, ativo: !!v })} />
              Acompanhar este item
            </label>
          </div>
          <DialogFooter>
            <Button onClick={() => salvar.mutate()} disabled={salvar.isPending}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
