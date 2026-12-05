import { cn } from "@/lib/utils";
import { nomePessoa, PESSOA_EU } from "@/lib/saude-regras";

/** Seletor de pessoa no topo do módulo Saúde. "Eu" vem sempre primeiro. */
export function SeletorPessoa({
  pessoas,
  chavesExtras,
  valor,
  onChange,
}: {
  pessoas: { id: string; nome: string }[];
  /** Chaves que aparecem nos registros mas não estão na lista (pessoa desativada, itens compartilhados comigo). */
  chavesExtras: string[];
  valor: string;
  onChange: (chave: string) => void;
}) {
  const chaves = [
    PESSOA_EU,
    ...pessoas.map((p) => p.id),
    ...chavesExtras.filter((c) => c !== PESSOA_EU && !pessoas.some((p) => p.id === c)),
  ];
  return (
    <div role="tablist" aria-label="Pessoa" className="flex flex-wrap gap-2">
      {chaves.map((c) => (
        <button
          key={c}
          role="tab"
          type="button"
          aria-selected={valor === c}
          onClick={() => onChange(c)}
          className={cn(
            "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
            valor === c
              ? "border-primary bg-primary text-primary-foreground"
              : "bg-background text-foreground hover:bg-muted",
          )}
        >
          {nomePessoa(c, pessoas)}
        </button>
      ))}
    </div>
  );
}
