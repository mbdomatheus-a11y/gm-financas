import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { MSG_MENOR_DE_IDADE, MSG_NASCIMENTO_INVALIDA, situacaoNascimento } from "@/lib/termos-aceite";

/**
 * 29/11/2026: quem entra por login social (Google, Microsoft, Apple) não passa pelo formulário de cadastro,
 * então a data de nascimento é pedida uma vez, na primeira entrada. Termos, item 4.2: só maiores de 18 anos.
 * Menor de idade: a conta é desativada no servidor (a data não é guardada) e a pessoa sai.
 */
export function ConfirmarIdade({ onConfirmado }: { onConfirmado: () => void }) {
  const [nascimento, setNascimento] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [menor, setMenor] = useState(false);

  async function continuar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    const situacao = situacaoNascimento(nascimento);
    if (situacao === "invalida") {
      setErro(nascimento ? MSG_NASCIMENTO_INVALIDA : "Informe sua data de nascimento.");
      return;
    }
    setEnviando(true);
    try {
      const { data, error } = await (supabase as any).rpc("confirmar_data_nascimento", { p_nascimento: nascimento });
      if (error) throw error;
      if (data === "menor") {
        await supabase.auth.signOut();
        setMenor(true);
        return;
      }
      if (data !== "ok") {
        setErro(MSG_NASCIMENTO_INVALIDA);
        return;
      }
      onConfirmado();
    } catch {
      setErro("Não foi possível salvar agora. Tente de novo em instantes.");
    } finally {
      setEnviando(false);
    }
  }

  if (menor) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="w-full max-w-sm space-y-4 rounded-2xl border bg-card p-6 text-center shadow-sm">
          <h1 className="text-lg font-bold">Ainda não por aqui</h1>
          <p className="text-sm text-muted-foreground">{MSG_MENOR_DE_IDADE}</p>
          <Button className="h-11 w-full" onClick={() => window.location.assign("/entrar")}>
            Voltar ao início
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <form onSubmit={continuar} className="w-full max-w-sm space-y-4 rounded-2xl border bg-card p-6 shadow-sm">
        <div className="space-y-1 text-center">
          <h1 className="text-lg font-bold">Só mais um detalhe</h1>
          <p className="text-sm text-muted-foreground">
            Para finalizar seu acesso, informe sua data de nascimento.
          </p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="ci-nascimento" className="text-xs font-semibold">
            Data de nascimento
          </Label>
          <Input
            id="ci-nascimento"
            type="date"
            autoFocus
            autoComplete="bday"
            min="1900-01-01"
            max={new Date().toISOString().slice(0, 10)}
            value={nascimento}
            onChange={(e) => setNascimento(e.target.value)}
            className="h-11 text-sm"
          />
          {erro ? <p className="text-xs text-destructive">{erro}</p> : null}
        </div>
        <Button type="submit" className="h-11 w-full" disabled={enviando || !nascimento}>
          {enviando ? "Salvando…" : "Continuar"}
        </Button>
      </form>
    </div>
  );
}
