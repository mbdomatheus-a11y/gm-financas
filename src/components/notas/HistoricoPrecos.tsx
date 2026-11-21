import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowDownRight, ArrowUpRight, ChevronDown, ExternalLink, Pencil, Search, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useHistoricoPrecos } from "@/hooks/useHistoricoPrecos";
import { formatBRL, formatDate } from "@/lib/format";
import { calcularFimGarantia } from "@/lib/nfe";
import { ROTULO_TIPO, normalizarProduto, vereditoPreco, type ItemComprado, type ProdutoAgrupado, type TipoItem } from "@/lib/historico-precos";

type Filtro = "todos" | TipoItem;
const FILTROS: { id: Filtro; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "alimentacao", label: "Alimentação" },
  { id: "duravel", label: "Bens duráveis" },
  { id: "outro", label: "Outros" },
];
const COR_VEREDITO = { abaixo: "bg-success/10 text-success", "na-media": "bg-muted text-foreground", acima: "bg-destructive/10 text-destructive", "sem-base": "bg-muted text-muted-foreground" } as const;

function Linha({ compras }: { compras: ItemComprado[] }) {
  const ord = [...compras].sort((a, b) => a.data_compra.localeCompare(b.data_compra)).slice(-12);
  const v = ord.map((c) => c.valor_unitario);
  if (v.length < 2) return null;
  const min = Math.min(...v);
  const max = Math.max(...v);
  const pts = v.map((p, i) => `${(i / (v.length - 1)) * 100},${max === min ? 12 : 22 - ((p - min) / (max - min)) * 20}`).join(" ");
  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="h-8 w-24 shrink-0" aria-hidden>
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" className="text-primary" />
    </svg>
  );
}

function CartaoProduto({ p, aberto, onToggle, onEditar, onAbrirNota }: { p: ProdutoAgrupado; aberto: boolean; onToggle: () => void; onEditar: (i: ItemComprado) => void; onAbrirNota: (i: ItemComprado) => void }) {
  const [teste, setTeste] = useState("");
  const precoTeste = Number(teste.replace(",", "."));
  const vered = precoTeste > 0 ? vereditoPreco(precoTeste, p.compras, formatBRL) : null;
  const vAtual = vereditoPreco(p.stats.ultimo, p.compras, formatBRL);
  const subiu = (p.stats.variacaoUltima ?? 0) > 0;
  return (
    <Card>
      <button type="button" onClick={onToggle} className="flex w-full items-center gap-3 p-4 text-left" aria-expanded={aberto}>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{p.nome}</p>
          <p className="text-xs text-muted-foreground">
            {p.stats.compras} {p.stats.compras === 1 ? "compra" : "compras"} · última {formatDate(p.stats.ultimaData)}
            {p.stats.ultimoLocal ? ` · ${p.stats.ultimoLocal}` : ""}
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
            <Badge variant="secondary" className="font-normal">{ROTULO_TIPO[p.tipo]}</Badge>
            <span className={`rounded-md px-2 py-0.5 ${COR_VEREDITO[vAtual.faixa]}`}>
              {vAtual.faixa === "abaixo" ? "Abaixo da média" : vAtual.faixa === "acima" ? "Acima da média" : vAtual.faixa === "na-media" ? "Na média" : "Poucas compras"}
            </span>
          </div>
        </div>
        <Linha compras={p.compras} />
        <div className="shrink-0 text-right">
          <p className="text-sm font-bold tabular-nums">{formatBRL(p.stats.ultimo)}</p>
          {p.stats.variacaoUltima !== null && (
            <p className={`flex items-center justify-end gap-0.5 text-xs tabular-nums ${subiu ? "text-destructive" : "text-success"}`}>
              {subiu ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
              {Math.abs(p.stats.variacaoUltima).toFixed(0)}%
            </p>
          )}
          <p className="text-xs text-muted-foreground tabular-nums">média {formatBRL(p.stats.media)}</p>
        </div>
        <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${aberto ? "rotate-180" : ""}`} />
      </button>
      {aberto && (
        <CardContent className="space-y-3 border-t pt-4">
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-lg bg-muted p-2"><p className="text-muted-foreground">Menor</p><p className="font-semibold tabular-nums">{formatBRL(p.stats.minimo)}</p></div>
            <div className="rounded-lg bg-muted p-2"><p className="text-muted-foreground">Média</p><p className="font-semibold tabular-nums">{formatBRL(p.stats.media)}</p></div>
            <div className="rounded-lg bg-muted p-2"><p className="text-muted-foreground">Maior</p><p className="font-semibold tabular-nums">{formatBRL(p.stats.maximo)}</p></div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Quanto está custando agora? Compare com seu histórico</Label>
            <Input value={teste} onChange={(e) => setTeste(e.target.value)} inputMode="decimal" placeholder="Ex.: 4,99" className="h-9 max-w-40" />
            {vered && <p className={`rounded-md px-3 py-2 text-xs ${COR_VEREDITO[vered.faixa]}`}>{vered.texto}</p>}
          </div>
          <ul className="divide-y rounded-lg border text-sm">
            {p.compras.map((c) => (
              <li key={c.id} className="flex items-center gap-2 px-3 py-2">
                <button type="button" onClick={() => onAbrirNota(c)} className="min-w-0 flex-1 text-left" title="Abrir a nota para validar">
                  <p className="truncate text-xs">
                    <span className="font-medium">{formatDate(c.data_compra)}</span> · {c.estabelecimento || "Local não informado"}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {c.quantidade}x {c.descricao}
                    {c.editado && c.valor_unitario_original !== c.valor_unitario ? ` · editado (lido: ${formatBRL(c.valor_unitario_original)})` : ""}
                  </p>
                </button>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{formatBRL(c.valor_unitario)}</span>
                <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => onAbrirNota(c)} aria-label="Abrir a nota" title="Abrir a nota"><ExternalLink className="size-4" /></Button>
                <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => onEditar(c)} aria-label="Editar item"><Pencil className="size-4" /></Button>
              </li>
            ))}
          </ul>
        </CardContent>
      )}
    </Card>
  );
}

export function HistoricoPrecos({ onAbrirNota }: { onAbrirNota: (notaId: string) => void }) {
  const qc = useQueryClient();
  const { itens, produtos, carregando } = useHistoricoPrecos();
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const [edit, setEdit] = useState<ItemComprado | null>(null);
  const [f, setF] = useState({ produto: "", preco: "", tipo: "alimentacao" as TipoItem, garantia: "12" });

  const lista = useMemo(() => {
    const q = normalizarProduto(busca);
    return produtos.filter((p) => (filtro === "todos" || p.tipo === filtro) && (!q || p.chave.includes(q) || p.nome.toLowerCase().includes(busca.trim().toLowerCase())));
  }, [produtos, filtro, busca]);

  function abrirEdicao(i: ItemComprado) {
    setEdit(i);
    setF({ produto: i.produto || "", preco: String(i.valor_unitario).replace(".", ","), tipo: i.tipo, garantia: "12" });
  }
  function abrirNota(i: ItemComprado) {
    if (i.nota_id) return onAbrirNota(i.nota_id);
    if (i.url_consulta) return void window.open(i.url_consulta, "_blank", "noopener,noreferrer");
    toast.info("Esta compra não guardou o link da nota.");
  }

  const salvar = useMutation({
    mutationFn: async () => {
      if (!edit) return;
      const preco = Number(f.preco.replace(",", "."));
      if (!(preco >= 0)) throw new Error("Preço inválido.");
      const mudouPreco = Math.abs(preco - edit.valor_unitario) > 0.004;
      const patch: any = {
        produto: f.produto.trim() || null,
        tipo: f.tipo,
        valor_unitario: preco,
        valor_total: Math.round(preco * edit.quantidade * 100) / 100,
      };
      if (mudouPreco) {
        patch["editado"] = true;
        patch["editado_em"] = new Date().toISOString();
      }
      // Marcou como bem durável: guarda os dados da nota no módulo de garantia (avisos 30, 7 e 3 dias).
      const meses = Number(f.garantia) || 0;
      if (f.tipo === "duravel" && !edit.nota_id && meses > 0) {
        const { data: user } = await supabase.auth.getUser();
        const { data: nota, error: e1 } = await supabase
          .from("notas_fiscais")
          .insert({
            estabelecimento: edit.estabelecimento,
            descricao: edit.descricao,
            data_compra: edit.data_compra,
            valor_total: Math.round(preco * edit.quantidade * 100) / 100,
            categoria: "outros",
            garantia_meses: meses,
            garantia_fim: calcularFimGarantia(edit.data_compra, meses),
            url_consulta: edit.url_consulta,
            status_captura: "auto",
            created_by: user.user?.id ?? null,
          } as any)
          .select("id")
          .single();
        if (e1) throw e1;
        await (supabase.from("nota_itens") as any).insert({
          nota_id: nota.id,
          descricao: edit.descricao,
          quantidade: edit.quantidade,
          valor_unitario: preco,
          valor_total: Math.round(preco * edit.quantidade * 100) / 100,
          categoria: edit.categoria,
          subcategoria: edit.subcategoria,
        });
        patch["nota_id"] = nota.id;
      }
      const { error } = await (supabase as any).from("itens_comprados").update(patch).eq("id", edit.id);
      if (error) throw error;
      return f.tipo === "duravel" && !edit.nota_id && meses > 0;
    },
    onSuccess: (criouNota) => {
      toast.success(criouNota ? "Salvo. A nota entrou em Notas fiscais com a garantia." : "Item atualizado.");
      setEdit(null);
      void qc.invalidateQueries({ queryKey: ["itens-comprados"] });
      if (criouNota) void qc.invalidateQueries({ queryKey: ["notas-fiscais"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from("itens_comprados").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Item removido do histórico.");
      setEdit(null);
      void qc.invalidateQueries({ queryKey: ["itens-comprados"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar produto (ex.: banana)" className="pl-9" aria-label="Buscar produto" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FILTROS.map((x) => (
            <Button key={x.id} type="button" size="sm" variant={filtro === x.id ? "default" : "outline"} onClick={() => setFiltro(x.id)}>{x.label}</Button>
          ))}
        </div>
      </div>

      {carregando ? (
        <p className="text-sm text-muted-foreground">Carregando histórico…</p>
      ) : !itens.length ? (
        <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">Nenhum item ainda. Leia o QR Code de uma nota fiscal e os preços dos itens ficam aqui, com data e local.</CardContent></Card>
      ) : !lista.length ? (
        <p className="text-sm text-muted-foreground">Nada encontrado para esse filtro.</p>
      ) : (
        <div className="space-y-2">
          {lista.map((p) => (
            <CartaoProduto key={p.chave} p={p} aberto={aberto === p.chave} onToggle={() => setAberto(aberto === p.chave ? null : p.chave)} onEditar={abrirEdicao} onAbrirNota={abrirNota} />
          ))}
        </div>
      )}

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar item</DialogTitle></DialogHeader>
          {edit && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">{edit.descricao} · {formatDate(edit.data_compra)} · {edit.estabelecimento || "local não informado"}</p>
              <div className="space-y-1.5">
                <Label>Produto (agrupa compras do mesmo item)</Label>
                <Input value={f.produto} onChange={(e) => setF({ ...f, produto: e.target.value })} placeholder="Ex.: Banana prata" />
              </div>
              <div className="space-y-1.5">
                <Label>Preço unitário (R$)</Label>
                <Input value={f.preco} onChange={(e) => setF({ ...f, preco: e.target.value })} inputMode="decimal" />
                {edit.editado && <p className="text-xs text-muted-foreground">Preço lido na nota: {formatBRL(edit.valor_unitario_original)}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <Select value={f.tipo} onValueChange={(v) => setF({ ...f, tipo: v as TipoItem })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="alimentacao">Alimentação</SelectItem>
                    <SelectItem value="duravel">Bem durável / com garantia</SelectItem>
                    <SelectItem value="outro">Outros</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {f.tipo === "duravel" && !edit.nota_id && (
                <div className="space-y-1.5 rounded-lg border p-3">
                  <Label className="flex items-center gap-1.5"><ShieldCheck className="size-4 text-primary" /> Garantia (meses)</Label>
                  <Input value={f.garantia} onChange={(e) => setF({ ...f, garantia: e.target.value.replace(/\D/g, "") })} inputMode="numeric" className="max-w-28" />
                  <p className="text-xs text-muted-foreground">Os dados da nota vão para Notas fiscais, com aviso 30, 7 e 3 dias antes de a garantia acabar.</p>
                </div>
              )}
              {edit.nota_id && <p className="text-xs text-muted-foreground">Este item já está em Notas fiscais.</p>}
            </div>
          )}
          <DialogFooter className="gap-2 sm:justify-between">
            <Button type="button" variant="ghost" className="text-destructive" onClick={() => edit && excluir.mutate(edit.id)} disabled={excluir.isPending}><Trash2 className="size-4" /> Remover</Button>
            <Button type="button" onClick={() => salvar.mutate()} disabled={salvar.isPending}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
