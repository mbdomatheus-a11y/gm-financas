import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { HandCoins } from "lucide-react";

import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { VaquinhaDetalhe } from "@/components/vaquinha/VaquinhaDetalhe";
import { VaquinhaLista } from "@/components/vaquinha/VaquinhaLista";
import { useModulosGlobais, usePermissoes } from "@/hooks/useAuthData";

export const Route = createFileRoute("/_authenticated/vaquinha")({
  head: () => ({
    meta: [{ title: "Vaquinha | Control ALL" }, { name: "robots", content: "noindex" }],
  }),
  component: VaquinhaPage,
});

/**
 * 05/12/2026 (Control Tudo): Vaquinha, rateio de despesas entre amigos.
 * Módulo "vaquinha" em modulos_globais, desligado: só o admin do site enxerga. O bloqueio fica aqui
 * (como em pluggy.tsx) e exige a linha do módulo ligada: sem linha no banco, conta como desligado.
 */
function VaquinhaPage() {
  const { data: modulos, isLoading } = useModulosGlobais();
  const { isSiteAdmin } = usePermissoes();
  const [aberta, setAberta] = useState<string | null>(null);
  const liberado =
    isSiteAdmin ||
    !!(modulos as any[] | undefined)?.some((m) => m.modulo === "vaquinha" && m.habilitado);

  if (!liberado) {
    return (
      <AppLayout title="Vaquinha" description="Em breve">
        {!isLoading && (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-muted">
                <HandCoins className="size-5 text-muted-foreground" />
              </div>
              <p className="text-sm text-muted-foreground">
                A Vaquinha ainda não está disponível para a sua conta.
              </p>
              <Button asChild variant="outline">
                <Link to="/inicio">Voltar ao início</Link>
              </Button>
            </CardContent>
          </Card>
        )}
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Vaquinha" description="Divida gastos com amigos e veja quem paga quem">
      {aberta ? (
        <VaquinhaDetalhe id={aberta} onVoltar={() => setAberta(null)} />
      ) : (
        <VaquinhaLista onAbrir={setAberta} />
      )}
    </AppLayout>
  );
}
