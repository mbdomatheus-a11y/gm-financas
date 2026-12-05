import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toISODate } from "@/lib/format";

export type FormVaquinha = { titulo: string; data: string; observacao: string; chavePix: string };

/** Criar ou editar a vaquinha: título, data, observação e chave Pix de quem recebe (opcional). */
export function FormVaquinhaDialog({
  aberto,
  inicial,
  salvando,
  onFechar,
  onSalvar,
}: {
  aberto: boolean;
  inicial?: FormVaquinha | null;
  salvando: boolean;
  onFechar: () => void;
  onSalvar: (f: FormVaquinha) => void;
}) {
  const [f, setF] = useState<FormVaquinha>({
    titulo: "",
    data: toISODate(new Date()),
    observacao: "",
    chavePix: "",
  });
  useEffect(() => {
    if (aberto)
      setF(inicial ?? { titulo: "", data: toISODate(new Date()), observacao: "", chavePix: "" });
    // Só ao abrir, para não apagar o que a pessoa já digitou.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);
  const pronto = f.titulo.trim().length > 0 && f.data.length === 10;

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{inicial ? "Editar vaquinha" : "Nova vaquinha"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (pronto && !salvando) onSalvar(f);
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="vq-titulo">Nome</Label>
            <Input
              id="vq-titulo"
              autoFocus
              maxLength={80}
              placeholder="Churrasco de sábado"
              value={f.titulo}
              onChange={(e) => setF({ ...f, titulo: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="vq-data">Data</Label>
            <Input
              id="vq-data"
              type="date"
              value={f.data}
              onChange={(e) => setF({ ...f, data: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="vq-pix">Chave Pix de quem recebe (opcional)</Label>
            <Input
              id="vq-pix"
              maxLength={140}
              placeholder="Celular, e-mail, CPF ou chave aleatória"
              value={f.chavePix}
              onChange={(e) => setF({ ...f, chavePix: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              Aparece no texto de compartilhar e no link público, para o pessoal pagar mais rápido.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="vq-obs">Observação (opcional)</Label>
            <Textarea
              id="vq-obs"
              maxLength={500}
              rows={2}
              value={f.observacao}
              onChange={(e) => setF({ ...f, observacao: e.target.value })}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onFechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!pronto || salvando}>
              {salvando ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
