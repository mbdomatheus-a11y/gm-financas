import {
  createFileRoute,
  Outlet,
  redirect,
  useNavigate,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { InactivityGuard } from "@/components/InactivityGuard";
import { ComunicadosModal } from "@/components/ComunicadosModal";
import { ConviteAposTresDias } from "@/components/ConviteAmigosBanner";
import { AvisoBetaApp } from "@/components/BetaTestFlight";
import { AtualizacaoSite } from "@/components/AtualizacaoSite";
import { TourGuiado } from "@/components/TourGuiado";
import { IdiomaProvider } from "@/hooks/useIdioma";
import { ExclusaoAgendadaModal } from "@/components/ExclusaoAgendadaModal";
import { BoasVindasExemplos } from "@/components/BoasVindasExemplos";
import { BoasVindas } from "@/components/boas-vindas/BoasVindas";
import { ConfirmarIdade } from "@/components/ConfirmarIdade";
import { ConfigurarCicloGate } from "@/components/ciclo/ConfigurarCiclo";
import { useUltimaTela } from "@/lib/ultima-tela";
import { useModulosGlobais, useSession, type ModuloGlobal } from "@/hooks/useAuthData";
import { useAplicarRedefinicaoAvisos } from "@/lib/redefinir-avisos";
import { useVersaoDados } from "@/hooks/useVersaoDados";

// 04/12/2026: a checagem da conta (servidor de login + perfil) vale por 60 segundos em vez de ser refeita a
// cada troca de tela. Só guarda o estado "tudo certo"; senha provisória e idade pendente conferem sempre.
let portaoLiberado: { uid: string; em: number } | null = null;

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    if (portaoLiberado && Date.now() - portaoLiberado.em < 60_000) {
      const { data: local } = await supabase.auth.getSession();
      if (local.session?.user.id === portaoLiberado.uid) return { user: local.session.user, precisaIdade: false };
    }
    portaoLiberado = null;
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/entrar", search: { next: `${location.pathname}${location.searchStr ?? ""}` } });

    const { data: profile } = await supabase
      .from("profiles")
      .select("senha_temporaria,ativo,data_nascimento")
      .eq("id", data.user.id)
      .maybeSingle();

    if (!profile?.ativo) {
      await supabase.auth.signOut();
      throw redirect({ to: "/entrar" });
    }
    if (profile.senha_temporaria && location.pathname !== "/nova-senha") {
      throw redirect({ to: "/nova-senha" });
    }
    // 29/11/2026: login social não passa pelo cadastro; a data de nascimento é pedida uma vez (Termos, item 4.2).
    // 04/12/2026: vale para toda conta sem data de nascimento (login social e contas antigas por e-mail),
    // para que a idade de todos fique registrada no perfil.
    const precisaIdade = !profile.data_nascimento;
    if (!precisaIdade && !profile.senha_temporaria) portaoLiberado = { uid: data.user.id, em: Date.now() };
    return { user: data.user, precisaIdade };
  },
  component: Protegido,
});

const MODULO_POR_ROTA: Record<string, ModuloGlobal> = {
  "/dashboard": "financas",
  "/receitas": "financas",
  "/despesas": "financas",
  "/caixinhas": "financas",
  "/importar": "financas",
  "/categorias": "financas",
  "/de-para": "financas",
  "/cartoes": "financas",
  "/investimentos": "financas",
  "/lista-compras": "lista",
  "/notas": "notas",
  "/ferramentas": "calculadora",
  "/pets": "pet",
  "/onde-esta": "onde_esta",
  "/veiculos": "veiculo",
  "/exames": "exames",
  "/links": "links",
  "/vaquinha": "vaquinha",
};
function Protegido() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const router = useRouter();
  const { precisaIdade } = Route.useRouteContext();
  const { habilitado, isLoading } = useModulosGlobais();
  // Enquanto o aviso de boas-vindas estiver na tela (modal bloqueante), o
  // tour guiado espera — evita os dois disputando a tela ao mesmo tempo.
  // Começa travado (true) por padrão: só libera quando o ComunicadosModal
  // confirmar que já sabe se há ou não aviso pendente (ver comentário em
  // ComunicadosModal.tsx sobre a condição de corrida que isso evita).
  const [avisoAberto, setAvisoAberto] = useState(true);
  // Plano de retenção (2026-10-17): conta nova faz o 1º lançamento antes do tour.
  const [exemplosAberto, setExemplosAberto] = useState(false);
  const [betaAberto, setBetaAberto] = useState(false);
  // 07/11/2026: boas-vindas em tela cheia (conta nova, uma vez) vem antes dos outros avisos.
  const [boasVindas, setBoasVindas] = useState(false);
  const { user } = useSession();
  // Admin pode redefinir os avisos (para gravar vídeos): limpa o "já vi" guardado neste navegador.
  useAplicarRedefinicaoAvisos(user?.id);
  // 31/10/2026: reabre na última tela em que a pessoa estava (igual ao app).
  useUltimaTela(user?.id);
  useVersaoDados(pathname);
  useEffect(() => {
    const modulo = MODULO_POR_ROTA[pathname];
    if (!isLoading && modulo && !habilitado(modulo))
      void navigate({ to: "/inicio", replace: true });
  }, [pathname, isLoading, habilitado, navigate]);
  if (precisaIdade) return <ConfirmarIdade onConfirmado={() => void router.invalidate()} />;
  return (
    <InactivityGuard>
      <IdiomaProvider>
      <AtualizacaoSite />
      <ExclusaoAgendadaModal />
      <ComunicadosModal onVisibilityChange={setAvisoAberto} />
      <BoasVindas bloqueado={avisoAberto} onVisibilityChange={setBoasVindas} />
      <BoasVindasExemplos bloqueado={avisoAberto || boasVindas} onVisibilityChange={setExemplosAberto} />
      {/* 08/11/2026: ciclo do mês do grupo (obrigatório quando o grupo ainda não tem regra). */}
      <ConfigurarCicloGate bloqueado={avisoAberto || boasVindas} />
      <TourGuiado bloqueado={avisoAberto || boasVindas || exemplosAberto} />
      <AvisoBetaApp bloqueado={avisoAberto || boasVindas || exemplosAberto} onVisibilityChange={setBetaAberto} />
      <ConviteAposTresDias bloqueado={avisoAberto || boasVindas || betaAberto} />
      <Outlet />
      </IdiomaProvider>
    </InactivityGuard>
  );
}
