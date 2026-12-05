import { createFileRoute, notFound } from "@tanstack/react-router";

import { VaquinhaPublicaView } from "@/components/vaquinha/VaquinhaPublicaView";
import { obterVaquinhaPublica, type VaquinhaPublica } from "@/lib/vaquinha.functions";

/**
 * Página pública da Vaquinha (05/12/2026): só leitura, por link direto com token longo e aleatório.
 * Fora do menu e fora dos buscadores (noindex). Quem não tem conta só vê o resultado; não lança gasto.
 */
const naoEncontrada = () => (
  <main className="grid min-h-dvh place-items-center bg-background p-6 text-center text-foreground">
    <div className="space-y-2">
      <h1 className="text-xl font-semibold">Vaquinha não encontrada</h1>
      <p className="text-sm text-muted-foreground">
        O link pode estar incompleto ou a vaquinha foi apagada. Peça o link de novo para quem
        organizou.
      </p>
    </div>
  </main>
);

export const Route = createFileRoute("/vaquinha/$token")({
  loader: async ({ params }): Promise<VaquinhaPublica> => {
    const token = String(params.token).trim().toLowerCase();
    // Token fora do formato nem vai ao servidor.
    if (!/^[a-f0-9]{32,128}$/.test(token)) throw notFound();
    const v = await obterVaquinhaPublica({ data: { token } });
    if (!v) throw notFound();
    return v;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData?.titulo ? `${loaderData.titulo} | Vaquinha` : "Vaquinha" },
      { name: "robots", content: "noindex, nofollow" },
      {
        name: "description",
        content: "Resultado da divisão de gastos: quem pagou e quem paga quem.",
      },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  notFoundComponent: naoEncontrada,
  component: PaginaVaquinhaPublica,
});

function PaginaVaquinhaPublica() {
  return <VaquinhaPublicaView v={Route.useLoaderData()} />;
}
