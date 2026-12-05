import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Chaves do react-query que mudam quando algo do módulo Pet é salvo. */
const CHAVES = [
  "pets-dados",
  "pets",
  "pet-vacinas",
  "pets-compartilhar",
  "pet-vacinas-compartilhar",
  "despesas",
  "lista-compras",
];

/** Roda uma gravação do módulo, avisa o resultado e recarrega os dados. */
export function useAcaoPet() {
  const qc = useQueryClient();
  const [ocupado, setOcupado] = useState(false);
  async function executar<T>(
    fn: () => Promise<T>,
    sucesso: string | ((r: T) => string | null),
    aoTerminar?: () => void,
  ): Promise<boolean> {
    setOcupado(true);
    try {
      const r = await fn();
      const msg = typeof sucesso === "function" ? sucesso(r) : sucesso;
      if (msg) toast.success(msg);
      for (const chave of CHAVES) qc.invalidateQueries({ queryKey: [chave] });
      aoTerminar?.();
      return true;
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível salvar. Tente de novo.");
      return false;
    } finally {
      setOcupado(false);
    }
  }
  return { ocupado, executar };
}

export type Tom = "ok" | "atencao" | "critico" | "neutro";

const CLASSE_TOM: Record<Tom, string> = {
  ok: "bg-success/15 text-success",
  atencao: "bg-warning/15 text-warning-foreground dark:text-warning",
  critico: "bg-destructive/10 text-destructive",
  neutro: "bg-muted text-muted-foreground",
};

export function Selo({ tom, children }: { tom: Tom; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        CLASSE_TOM[tom],
      )}
    >
      {children}
    </span>
  );
}

/** Em dia, vence em breve, atrasado: mesma cor nas vacinas e nos cuidados. */
export function tomDaSituacao(situacao: string): Tom {
  if (situacao === "em_dia" || situacao === "tranquilo") return "ok";
  if (situacao === "vence_em_breve" || situacao === "comprar_em_breve") return "atencao";
  if (
    situacao === "atrasada" ||
    situacao === "atrasado" ||
    situacao === "acabando" ||
    situacao === "acabou"
  )
    return "critico";
  return "neutro";
}

export function Campo({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

export function LancarDespesa({
  marcado,
  onChange,
  id,
}: {
  marcado: boolean;
  onChange: (v: boolean) => void;
  id: string;
}) {
  return (
    <div className="flex items-start gap-2 rounded-xl bg-muted/50 p-3">
      <Checkbox
        id={id}
        checked={marcado}
        onCheckedChange={(v) => onChange(!!v)}
        className="mt-0.5"
      />
      <label htmlFor={id} className="text-sm leading-snug">
        Lançar como despesa
        <span className="block text-xs text-muted-foreground">
          Cria uma despesa paga na categoria Pet, com a data e o valor informados.
        </span>
      </label>
    </div>
  );
}

export function Vazio({
  icone,
  texto,
  children,
}: {
  icone: ReactNode;
  texto: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed p-6 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        {icone}
      </div>
      <p className="text-sm text-muted-foreground">{texto}</p>
      {children}
    </div>
  );
}

export const CLASSE_SELECT =
  "h-11 w-full rounded-xl border border-input bg-background px-3 text-sm";
