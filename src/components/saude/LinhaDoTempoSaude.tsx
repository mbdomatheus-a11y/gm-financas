import { CalendarHeart, ExternalLink, Lock, Pencil, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatBRL } from "@/lib/format";
import { linkArquivoSaude, useCompartilharItem } from "@/hooks/useSaude";
import {
  dataBR,
  labelTipoSaude,
  TIPOS_LINHA_TEMPO,
  type ItemLinhaTempo,
  type TipoLinhaTempo,
} from "@/lib/saude-regras";

/** Linha do tempo única da pessoa: exames, consultas e outros eventos, com filtro por tipo. */
export function LinhaDoTempoSaude({
  itens,
  tipos,
  onTipos,
  resumoDoItem,
  onEditar,
  onExcluir,
}: {
  /** Já filtrados por pessoa e por tipo. */
  itens: ItemLinhaTempo[];
  tipos: TipoLinhaTempo[];
  onTipos: (t: TipoLinhaTempo[]) => void;
  /** Texto extra do item (resultados do exame, anotações). */
  resumoDoItem: (i: ItemLinhaTempo) => string;
  onEditar: (i: ItemLinhaTempo) => void;
  onExcluir: (i: ItemLinhaTempo) => void;
}) {
  const compartilhar = useCompartilharItem();

  async function abrir(path: string) {
    // Abre a aba antes de pedir o link, para o navegador não bloquear como pop-up.
    const aba = window.open("", "_blank");
    try {
      const url = await linkArquivoSaude(path);
      if (aba) aba.location.href = url;
      else window.location.href = url;
    } catch (e: any) {
      aba?.close();
      toast.error(e?.message ?? "Não foi possível abrir o arquivo.");
    }
  }

  function alternar(i: ItemLinhaTempo) {
    const novo = !i.compartilhado;
    if (
      novo &&
      !window.confirm(
        "Compartilhar este registro com as pessoas do seu grupo? Elas vão poder ver, mas não alterar.",
      )
    )
      return;
    compartilhar.mutate(
      { origem: i.origem, id: i.id, valor: novo },
      {
        onSuccess: () =>
          toast.success(
            novo ? "Registro compartilhado com a família." : "Registro voltou a ser privado.",
          ),
        onError: (e: any) => toast.error(e?.message ?? "Não foi possível alterar."),
      },
    );
  }

  const alternarTipo = (t: TipoLinhaTempo) =>
    onTipos(tipos.includes(t) ? tipos.filter((x) => x !== t) : [...tipos, t]);
  const chip = (ativo: boolean) =>
    cn(
      "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
      ativo ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted",
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" aria-label="Filtrar por tipo">
        <button
          type="button"
          aria-pressed={tipos.length === 0}
          className={chip(tipos.length === 0)}
          onClick={() => onTipos([])}
        >
          Tudo
        </button>
        {TIPOS_LINHA_TEMPO.map((t) => (
          <button
            key={t.value}
            type="button"
            aria-pressed={tipos.includes(t.value)}
            className={chip(tipos.includes(t.value))}
            onClick={() => alternarTipo(t.value)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {itens.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed p-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-muted">
            <CalendarHeart className="size-5 text-muted-foreground" />
          </div>
          <p className="text-sm text-muted-foreground">
            {tipos.length
              ? "Nada desse tipo por aqui."
              : "Nenhum registro ainda. Comece por um exame, uma consulta ou uma vacina."}
          </p>
        </div>
      ) : (
        <ol className="space-y-3">
          {itens.map((i) => {
            const resumo = resumoDoItem(i);
            return (
              <li key={i.chave} className="rounded-2xl border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">{labelTipoSaude(i.tipo)}</Badge>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {i.data ? dataBR(i.data) : "Sem data"}
                      </span>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        {i.compartilhado ? (
                          <>
                            <Share2 className="size-3" />{" "}
                            {i.meu ? "Compartilhado" : "Compartilhado com você"}
                          </>
                        ) : (
                          <>
                            <Lock className="size-3" /> Privado
                          </>
                        )}
                      </span>
                    </div>
                    <b className="mt-1 block font-semibold">{i.titulo}</b>
                    {i.detalhe && <p className="text-xs text-muted-foreground">{i.detalhe}</p>}
                  </div>
                  {i.valor != null && (
                    <span className="text-sm font-semibold tabular-nums">{formatBRL(i.valor)}</span>
                  )}
                </div>
                {resumo && (
                  <p className="mt-2 line-clamp-3 text-xs text-muted-foreground tabular-nums">
                    {resumo}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-1">
                  {i.arquivoPath && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => abrir(i.arquivoPath as string)}
                    >
                      <ExternalLink className="size-4" /> Abrir anexo
                    </Button>
                  )}
                  {i.meu && (
                    <Button size="sm" variant="ghost" onClick={() => onEditar(i)}>
                      <Pencil className="size-4" /> Editar
                    </Button>
                  )}
                  {i.meu && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={compartilhar.isPending}
                      onClick={() => alternar(i)}
                    >
                      {i.compartilhado ? (
                        <>
                          <Lock className="size-4" /> Tornar privado
                        </>
                      ) : (
                        <>
                          <Share2 className="size-4" /> Compartilhar
                        </>
                      )}
                    </Button>
                  )}
                  {i.meu && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => onExcluir(i)}
                    >
                      <Trash2 className="size-4" /> Excluir
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
