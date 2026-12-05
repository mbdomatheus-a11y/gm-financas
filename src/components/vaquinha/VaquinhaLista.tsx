import { useState } from "react";
import { ChevronRight, HandCoins, Plus } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useProfile, useSession } from "@/hooks/useAuthData";
import { useAcoesVaquinha, useVaquinhas } from "@/hooks/useVaquinha";
import { formatDate } from "@/lib/format";
import { FormVaquinhaDialog } from "./FormVaquinhaDialog";

/** Lista das vaquinhas do grupo, com o botão de criar. */
export function VaquinhaLista({ onAbrir }: { onAbrir: (id: string) => void }) {
  const { user } = useSession();
  const { data: profile } = useProfile();
  const { data: lista = [], isLoading, error } = useVaquinhas();
  const acoes = useAcoesVaquinha();
  const [criando, setCriando] = useState(false);
  const meuNome =
    String((profile as any)?.nome ?? "")
      .trim()
      .split(/\s+/)[0] || "Eu";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-muted-foreground">
          Divida os gastos de um churrasco, viagem ou presente. Você lança quem pagou o quê e o
          Control ALL mostra quem paga quem, com o menor número de transferências.
        </p>
        <Button onClick={() => setCriando(true)}>
          <Plus className="size-4" /> Nova vaquinha
        </Button>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Carregando...</p>}
      {error && (
        <p className="text-sm text-destructive">
          {error instanceof Error ? error.message : "Não foi possível carregar."}
        </p>
      )}
      {!isLoading && !error && lista.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed p-10 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-muted">
            <HandCoins className="size-5 text-muted-foreground" />
          </div>
          <p className="text-sm text-muted-foreground">
            Nenhuma vaquinha ainda. Crie a primeira, por exemplo "Churrasco de sábado".
          </p>
        </div>
      )}

      <ul className="grid gap-3 md:grid-cols-2">
        {lista.map((v) => (
          <li key={v.id}>
            <button
              type="button"
              onClick={() => onAbrir(v.id)}
              className="flex w-full items-center gap-3 rounded-2xl border bg-card p-4 text-left transition-colors hover:border-primary/40 hover:bg-accent"
            >
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  <span className="break-words">{v.titulo}</span>
                  {v.encerrada && <Badge variant="secondary">Encerrada</Badge>}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">{formatDate(v.data)}</p>
              </div>
              <ChevronRight className="size-4 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>

      <FormVaquinhaDialog
        aberto={criando}
        salvando={acoes.criar.isPending}
        onFechar={() => setCriando(false)}
        onSalvar={(f) =>
          acoes.criar
            .mutateAsync({ ...f, meuNome, userId: user?.id ?? null })
            .then((id) => {
              setCriando(false);
              onAbrir(id);
            })
            .catch((e) => toast.error(e instanceof Error ? e.message : "Não foi possível criar."))
        }
      />
    </div>
  );
}
