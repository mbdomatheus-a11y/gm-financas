import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CelularPrevisao } from "@/components/landing/VitrineDispositivos";
import { lerUrlRetorno, limparUrlRetorno, urlRetornoSegura } from "@/lib/return-url";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  UserPlus,
  LogIn as LogInIcon,
  Loader2,
  Check,
  CreditCard,
  ClipboardList,
  PiggyBank,
  TrendingUp,
  Eye,
  EyeOff,
  HelpCircle,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { isValidCpf, maskCpf, onlyDigits } from "@/lib/cpf";
import { aceitarConvite } from "@/lib/convites.functions";
import { solicitarCodigoRecuperacao } from "@/lib/conta-exclusao.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { TURNSTILE_ATIVO } from "@/lib/turnstile-config";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BrandMark } from "@/components/BrandMark";
import { SiteHeader } from "@/components/SiteHeader";
import { EMAIL_PARA_CRIAR, EntrarForm } from "@/components/EntrarForm";
import { SocialAuthButtons } from "@/components/SocialAuthButtons";
import { obterConfiguracaoAcesso } from "@/lib/configuracoes-site.functions";
import { rotaDaTelaInicial } from "@/lib/tela-inicial-padrao";
import { criarContaSemConvite } from "@/lib/convites-livres.functions";
import { MSG_MENOR_DE_IDADE, MSG_NASCIMENTO_INVALIDA, situacaoNascimento } from "@/lib/termos-aceite";
import { enviarCodigoCadastro } from "@/lib/verificacao-email.functions";
import { DialogoCodigoEmail } from "@/components/DialogoCodigoEmail";
import { garantirPerfilUsuarioOAuth } from "@/lib/seguranca-conta.functions";

export const Route = createFileRoute("/entrar")({
  validateSearch: (s: Record<string, unknown>): { convite?: string; next?: string; criar?: boolean } => ({
    ...(typeof s["convite"] === "string" && s["convite"] ? { convite: s["convite"] } : {}),
    ...(typeof s["next"] === "string" && urlRetornoSegura(s["next"])
      ? { next: s["next"] }
      : {}),
    ...(s["criar"] === true || s["criar"] === "true" ? { criar: true } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Entrar — Control ALL" },
      {
        name: "description",
        content:
          "Acesse o painel de finanças pessoais: receitas, despesas, parcelas, cartões e investimentos em um só lugar.",
      },
      { property: "og:title", content: "Entrar — Control ALL" },
      {
        property: "og:description",
        content: "Controle compartilhado de receitas, despesas, parcelamentos e investimentos.",
      },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  // Aba controlada: o botão "Criar conta grátis" depois de um erro de login troca para "Criar conta".
  const [aba, setAba] = useState(search.criar || search.convite ? "criar" : "entrar");
  useEffect(() => {
    if (search.criar) setAba("criar");
    const trocar = () => setAba("criar");
    window.addEventListener(EMAIL_PARA_CRIAR, trocar);
    return () => window.removeEventListener(EMAIL_PARA_CRIAR, trocar);
  }, [search.criar]);
  const garantirPerfilOAuth = useServerFn(garantirPerfilUsuarioOAuth);
  const obterConfigInicial = useServerFn(obterConfiguracaoAcesso);
  const { data: configInicial } = useQuery({
    queryKey: ["configuracao-acesso-publica-entrar"],
    queryFn: () => obterConfigInicial(),
  });

  // Falha devolvida pelo provedor social (ex.: "Unable to exchange external code").
  useEffect(() => {
    const bruto = window.location.hash.replace(/^#/, "") || window.location.search.replace(/^\?/, "");
    const p = new URLSearchParams(bruto);
    if (p.get("error")) {
      const detalhe = (p.get("error_description") ?? p.get("error") ?? "").replace(/\+/g, " ");
      console.error("[login social]", detalhe);
      // Conta excluída pelo fluxo antigo (bloqueio imediato no provedor de
      // acesso). Hoje a exclusão só marca a conta e mantém o acesso por 90
      // dias, mas quem foi excluído antes ainda recebe esse erro.
      const banida = /banned/i.test(detalhe);
      toast.error(
        banida
          ? "Essa conta foi excluída e o acesso está bloqueado. Fale com a administração do site para recuperá-la ou para liberar o e-mail para uma conta nova."
          : `Não foi possível entrar com essa conta social. Tente com Google ou use e-mail e senha.${
              detalhe ? ` Detalhe técnico: ${detalhe.slice(0, 220)}` : ""
            }`,
        { duration: 20000 },
      );
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        let novoUsuario = false;
        try {
          const r = await garantirPerfilOAuth();
          novoUsuario = r.jaExistia === false;
        } catch {
          // Continua caso o perfil já esteja inicializado
        }
        // Usuário recém-criado SEMPRE cai na tela de abertura padrão definida
        // pelo admin (nunca numa rota lembrada de outra sessão).
        const retorno = novoUsuario ? null : lerUrlRetorno();
        const target =
          urlRetornoSegura(search.next) ??
          retorno ??
          rotaDaTelaInicial(configInicial?.tela_inicial_padrao);
        limparUrlRetorno();
        window.location.assign(target);
      }
    });
  }, [search.next, configInicial?.tela_inicial_padrao, garantirPerfilOAuth]);

  return (
    <main className="min-h-screen bg-background text-foreground flex flex-col native:min-h-dvh">
      {/* No app: só a tela de acesso, sem o cabeçalho do site. */}
      <div className="contents native:hidden">
        <SiteHeader />
      </div>
      <div className="flex-1 px-4 py-10 sm:px-8 lg:py-16">
        <div className="entrar-surge mx-auto grid w-full max-w-6xl items-center gap-10 lg:grid-cols-[1.1fr_minmax(0,26rem)] lg:gap-20">
          <div className="native:hidden">
            <Link
              to="/"
              className="mb-8 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-4" /> Voltar pra página inicial
            </Link>
            <p className="text-base font-semibold text-primary">
              {aba === "criar" ? "Bem-vindo ao Control ALL" : "Control ALL"}
            </p>
            <h1 className="mt-3 text-balance text-[2.6rem] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-6xl lg:text-7xl">
              {aba === "criar" ? "Saiba quanto sobra no fim do mês." : "Bom te ver de novo."}
            </h1>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-muted-foreground">
              {aba === "criar"
                ? "Crie sua conta em menos de um minuto. Sem cartão, sem planilha."
                : "Entre para ver sua previsão do mês, suas contas e suas notas."}
            </p>
            {/* Celular com a Previsão real do app (dados de exemplo) e avisos flutuando */}
            <div className="relative mt-12 hidden h-[420px] max-w-lg lg:block" aria-hidden="true">
              <CelularPrevisao className="absolute left-[18%] top-0 w-[200px] -rotate-[4deg]" />
              <div className="entrar-flutua absolute left-[52%] top-[8%] w-60 rounded-2xl border border-white/60 bg-white/70 p-3.5 shadow-[0_20px_40px_-20px_rgba(14,26,43,0.35)] backdrop-blur-xl dark:border-white/10 dark:bg-white/10">
                <p className="text-xs text-muted-foreground">Fatura do cartão</p>
                <p className="text-sm font-semibold">Fecha em 3 dias: R$ 1.284,50</p>
              </div>
              <div className="entrar-flutua absolute left-[58%] top-[40%] w-56 rounded-2xl border border-white/60 bg-white/70 p-3.5 shadow-[0_20px_40px_-20px_rgba(14,26,43,0.35)] backdrop-blur-xl [animation-delay:1.2s] dark:border-white/10 dark:bg-white/10">
                <p className="text-xs text-muted-foreground">Nota fiscal</p>
                <p className="text-sm font-semibold">Garantia da TV termina em 30 dias</p>
              </div>
              <div className="entrar-flutua absolute left-0 top-[66%] w-52 rounded-2xl border border-white/60 bg-white/70 p-3.5 shadow-[0_20px_40px_-20px_rgba(14,26,43,0.35)] backdrop-blur-xl [animation-delay:2.4s] dark:border-white/10 dark:bg-white/10">
                <p className="text-xs text-muted-foreground">Previsão do mês</p>
                <p className="text-sm font-semibold text-success">Sobram R$ 3.100 no fim do ciclo</p>
              </div>
            </div>
          </div>
          <div className="w-full">
          <div className="mb-6 hidden flex-col items-center text-center native:flex">
            <BrandMark className="mb-4 size-14 rounded-2xl shadow-soft" />
            <h1 className="text-2xl font-bold tracking-tight">Control ALL</h1>
          </div>
          <Tabs value={aba} onValueChange={setAba} className="w-full">
            <TabsList className="mb-6 grid h-12 w-full grid-cols-2 rounded-full p-1">
              <TabsTrigger value="entrar" className="h-10 gap-1.5 rounded-full text-sm font-semibold">
                <LogInIcon className="size-3.5" /> Entrar
              </TabsTrigger>
              <TabsTrigger value="criar" className="h-10 gap-1.5 rounded-full text-sm font-semibold">
                <UserPlus className="size-3.5" /> Criar conta
              </TabsTrigger>
            </TabsList>

            <TabsContent value="entrar">
              <EntrarForm {...(search.next ? { next: search.next } : {})} />
            </TabsContent>
            <TabsContent value="criar">
              <CriarContaForm token={search.convite} />
            </TabsContent>
          </Tabs>
          </div>
        </div>
      </div>
    </main>
  );
}

const emptyCadastro = {
  nome: "",
  cpf: "",
  email: "",
  telefone: "",
  dataNascimento: "",
  senha: "",
  confirmarSenha: "",
};

function CriarContaForm({ token }: { token: string | undefined }) {
  const navigate = useNavigate();
  const aceitar = useServerFn(aceitarConvite);
  const criarSemConvite = useServerFn(criarContaSemConvite);
  const solicitarCodigo = useServerFn(solicitarCodigoRecuperacao);
  const obterConfig = useServerFn(obterConfiguracaoAcesso);
  const { data: config } = useQuery({
    queryKey: ["configuracao-acesso-publica"],
    queryFn: () => obterConfig(),
    staleTime: 10_000,
  });
  // Por padrão na fase atual, o cadastro é livre a menos que explicitamente desligado (false)
  const cadastroLivre = config ? config.cadastro_livre_habilitado !== false : true;

  const [form, setForm] = useState(emptyCadastro);
  // E-mail digitado no login que falhou (31/10/2026): preenche o cadastro.
  useEffect(() => {
    const preencher = () => {
      try {
        const e = sessionStorage.getItem(EMAIL_PARA_CRIAR);
        if (e) {
          sessionStorage.removeItem(EMAIL_PARA_CRIAR);
          setForm((f) => ({ ...f, email: e }));
        }
      } catch {
        /* indisponível */
      }
    };
    preencher();
    window.addEventListener(EMAIL_PARA_CRIAR, preencher);
    return () => window.removeEventListener(EMAIL_PARA_CRIAR, preencher);
  }, []);
  const [tokenInput, setTokenInput] = useState(token ?? "");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [aceitouDocumentos, setAceitouDocumentos] = useState(false);
  const enviarCodigo = useServerFn(enviarCodigoCadastro);
  // Revisão de segurança 24/10: a conta só é criada com o código enviado ao e-mail.
  const [codigoAberto, setCodigoAberto] = useState(false);
  const [emailMascarado, setEmailMascarado] = useState("");
  const [turnstileChave, setTurnstileChave] = useState(0);

  async function pedirCodigo() {
    if (TURNSTILE_ATIVO && !turnstileToken) {
      toast.error("Aguarde a verificação de segurança e tente de novo.");
      return;
    }
    setLoading(true);
    try {
      const r = await enviarCodigo({
        data: { email: form.email.trim(), turnstileToken: turnstileToken ?? undefined },
      });
      setEmailMascarado(r.emailMascarado);
      setCodigoAberto(true);
      toast.success("Código enviado para o seu e-mail.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Não foi possível enviar o código.");
    } finally {
      // O token do Turnstile vale uma vez: gera outro para um possível reenvio.
      setTurnstileToken(null);
      setTurnstileChave((k) => k + 1);
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cpfLimpo = onlyDigits(form.cpf);
    if (cpfLimpo.length > 0 && !isValidCpf(cpfLimpo)) {
      toast.error("CPF informado é inválido");
      return;
    }
    if (form.nome.trim().length < 2) {
      toast.error("Informe o nome completo");
      return;
    }
    if (!form.email.includes("@")) {
      toast.error("E-mail inválido");
      return;
    }
    const situacaoIdade = situacaoNascimento(form.dataNascimento);
    if (situacaoIdade !== "ok") {
      toast.error(
        situacaoIdade === "menor"
          ? MSG_MENOR_DE_IDADE
          : form.dataNascimento
            ? MSG_NASCIMENTO_INVALIDA
            : "Informe sua data de nascimento",
      );
      return;
    }
    if (form.senha.length < 8) {
      toast.error("A senha deve ter ao menos 8 caracteres");
      return;
    }
    if (form.senha !== form.confirmarSenha) {
      toast.error("As senhas não conferem");
      return;
    }
    if (TURNSTILE_ATIVO && !turnstileToken) {
      toast.error("Confirme a verificação de segurança");
      return;
    }
    if (!aceitouDocumentos) {
      toast.error(
        "Você precisa aceitar os Termos de Uso e o Aviso de Privacidade para criar a conta.",
      );
      return;
    }

    await pedirCodigo();
  }

  async function criarConta(codigoEmail: string) {
    const cpfLimpo = onlyDigits(form.cpf);
    setLoading(true);
    try {
      const usaCadastroLivre = !tokenInput.trim() || cadastroLivre;
      let res: { ok: boolean; email: string };
      if (usaCadastroLivre) {
        res = await criarSemConvite({
          data: {
            nome: form.nome.trim(),
            cpf: cpfLimpo || undefined,
            email: form.email.trim(),
            telefone: form.telefone.trim() || undefined,
            dataNascimento: form.dataNascimento,
            senha: form.senha,
            codigoEmail,
            aceitouDocumentos: true as const,
          },
        });
      } else {
        const dadosCadastro = {
          token: tokenInput.trim(),
          nome: form.nome.trim(),
          cpf: cpfLimpo || undefined,
          email: form.email.trim(),
          telefone: form.telefone.trim() || undefined,
          dataNascimento: form.dataNascimento,
          senha: form.senha,
          codigoEmail,
          aceitouDocumentos: true as const,
        };
        try {
          res = await aceitar({ data: dadosCadastro });
        } catch (err: unknown) {
          if (err instanceof Error && err.message.includes("RECUPERACAO_DISPONIVEL")) {
            const recuperar = window.confirm(
              "Encontramos uma conta excluída há menos de 90 dias. Deseja recuperar os dados anteriores? Você precisará confirmar o e-mail usado antes da exclusão. Clique em Cancelar para criar uma conta nova.",
            );
            if (recuperar) {
              await solicitarCodigo({ data: { cpf: cpfLimpo, email: dadosCadastro.email } });
              const codigoRecuperacao = window
                .prompt(
                  "Enviamos um código ao e-mail anterior, se ele corresponder à conta. Cole o código recebido. Ele vale por 15 minutos.",
                )
                ?.trim();
              if (!codigoRecuperacao) return;
              res = await aceitar({
                data: { ...dadosCadastro, recuperarDados: true, codigoRecuperacao },
              });
            } else {
              res = await aceitar({ data: { ...dadosCadastro, recuperarDados: false } });
            }
          } else {
            throw err;
          }
        }
      }

      setCodigoAberto(false);
      toast.success("Conta criada! Entrando…");
      const { error } = await supabase.auth.signInWithPassword({
        email: res.email,
        password: form.senha,
      });
      if (error) {
        toast.info("Conta criada — faça login na aba Entrar.");
        return;
      }
      window.location.assign("/inicio");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Não foi possível criar a conta");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
    <DialogoCodigoEmail
      aberto={codigoAberto}
      emailMascarado={emailMascarado}
      carregando={loading}
      onConfirmar={criarConta}
      onReenviar={pedirCodigo}
      onFechar={() => setCodigoAberto(false)}
    />
    <OnboardingWizard
      turnstileChave={turnstileChave}
      form={form}
      setForm={setForm}
      tokenInput={tokenInput}
      setTokenInput={setTokenInput}
      turnstileToken={turnstileToken}
      setTurnstileToken={setTurnstileToken}
      loading={loading}
      aceitouDocumentos={aceitouDocumentos}
      setAceitouDocumentos={setAceitouDocumentos}
      cadastroLivre={cadastroLivre}
      onSubmit={handleSubmit}
    />
    </>
  );
}

// ─── Tipos do wizard ──────────────────────────────────────────────────────────

type FormState = typeof emptyCadastro;

type StepId = "boas-vindas" | "convite" | "objetivo" | "dados" | "senha" | "termos";

const OBJETIVOS = [
  {
    id: "dividas",
    titulo: "Sair das dívidas",
    subtitulo: "Preciso de ajuda para economizar",
    icone: CreditCard,
    cor: "text-amber-500 bg-amber-500/10",
  },
  {
    id: "controle",
    titulo: "Assumir o controle",
    subtitulo: "Não tenho visibilidade dos meus gastos",
    icone: ClipboardList,
    cor: "text-blue-500 bg-blue-500/10",
  },
  {
    id: "economizar",
    titulo: "Quero dicas para economizar",
    subtitulo: "Encontrar coisas mais em conta no dia a dia",
    icone: PiggyBank,
    cor: "text-emerald-500 bg-emerald-500/10",
  },
  {
    id: "investir",
    titulo: "Começar a investir",
    subtitulo: "Estou me organizando e quero ajuda para investir",
    icone: TrendingUp,
    cor: "text-purple-500 bg-purple-500/10",
  },
] as const;

interface WizardProps {
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  tokenInput: string;
  setTokenInput: (v: string) => void;
  turnstileToken: string | null;
  setTurnstileToken: (v: string | null) => void;
  loading: boolean;
  aceitouDocumentos: boolean;
  setAceitouDocumentos: (v: boolean) => void;
  cadastroLivre: boolean;
  onSubmit: (e: React.FormEvent) => void;
  turnstileChave: number;
}

// ─── Wizard de onboarding ─────────────────────────────────────────────────────

function OnboardingWizard({
  form,
  setForm,
  tokenInput,
  setTokenInput,
  turnstileToken,
  setTurnstileToken,
  loading,
  aceitouDocumentos,
  setAceitouDocumentos,
  cadastroLivre,
  onSubmit,
  turnstileChave,
}: WizardProps) {
  const stepsVisiveis: StepId[] = cadastroLivre
    ? ["boas-vindas", "dados", "senha", "termos"]
    : ["boas-vindas", "convite", "dados", "senha", "termos"];
  // 15/11/2026: o passo "objetivo" saiu (não era salvo); só o obrigatório no cadastro, igual ao app.

  const [stepIdx, setStepIdx] = useState(0);
  const [objetivoSelecionado, setObjetivoSelecionado] = useState<string>("controle");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [mostrarConfirma, setMostrarConfirma] = useState(false);

  const currentStepId: StepId = stepsVisiveis[stepIdx] ?? "boas-vindas";
  const isLast = stepIdx === stepsVisiveis.length - 1;
  const progresso = Math.round(((stepIdx + 1) / stepsVisiveis.length) * 100);

  // Validações de senha em tempo real
  const temMaiuscula = /[A-Z]/.test(form.senha);
  const temMinuscula = /[a-z]/.test(form.senha);
  const temNumero = /[0-9]/.test(form.senha);
  const temEspecial = /[^A-Za-z0-9]/.test(form.senha);
  const temTamanhoMinimo = form.senha.length >= 8;
  const senhasBatem = form.senha.length > 0 && form.senha === form.confirmarSenha;

  function avancar() {
    if (currentStepId === "dados") {
      if (form.nome.trim().length < 2) {
        toast.error("Informe seu nome completo");
        return;
      }
      if (!form.email.includes("@")) {
        toast.error("Informe um e-mail válido");
        return;
      }
      const situacaoIdade = situacaoNascimento(form.dataNascimento);
      if (situacaoIdade !== "ok") {
        toast.error(
          situacaoIdade === "menor"
            ? MSG_MENOR_DE_IDADE
            : form.dataNascimento
              ? MSG_NASCIMENTO_INVALIDA
              : "Informe sua data de nascimento",
        );
        return;
      }
    }
    if (currentStepId === "senha") {
      if (!temTamanhoMinimo) {
        toast.error("A senha precisa ter ao menos 8 caracteres");
        return;
      }
      if (form.senha !== form.confirmarSenha) {
        toast.error("As senhas não são iguais");
        return;
      }
    }
    setStepIdx((i) => Math.min(i + 1, stepsVisiveis.length - 1));
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !isLast) {
      e.preventDefault();
      avancar();
    }
  }

  return (
    <form id="form-cadastro" method="post" action="/entrar" onSubmit={onSubmit} onKeyDown={handleKeyDown}>
      <div className="rounded-2xl border bg-card shadow-card overflow-hidden">
        {/* Barra de progresso vibrante verde */}
        <div className="h-1.5 bg-muted">
          <div
            className="h-full bg-emerald-500 transition-all duration-500"
            style={{ width: `${progresso}%` }}
          />
        </div>

        <div className="p-6 space-y-5">
          {/* PASSO 1: Boas-vindas */}
          {currentStepId === "boas-vindas" && (
            <div className="space-y-4">
              <div className="text-center space-y-1">
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  Boas-vindas ao Control ALL
                </span>
                <h2 className="text-xl font-bold tracking-tight">Organize seu dinheiro com clareza</h2>
                <p className="text-xs text-muted-foreground">
                  Suas finanças pessoais e notas fiscais em um só lugar.
                </p>
              </div>

              <div className="rounded-xl bg-muted/50 p-4 space-y-2.5 text-xs text-muted-foreground border">
                <p className="flex items-center gap-2">
                  <Check className="size-3.5 text-emerald-600 shrink-0" />
                  <span><strong>Fluxo de caixa</strong> e parcelamentos automáticos</span>
                </p>
                <p className="flex items-center gap-2">
                  <Check className="size-3.5 text-emerald-600 shrink-0" />
                  <span><strong>Notas fiscais</strong> pelo QR Code ou chave de acesso</span>
                </p>
                <p className="flex items-center gap-2">
                  <Check className="size-3.5 text-emerald-600 shrink-0" />
                  <span><strong>Sem taxas de adesão</strong> e privacidade total</span>
                </p>
              </div>

              {/* Apenas Google e Microsoft */}
              <SocialAuthButtons labelPrefix="Cadastrar com" />

              <div className="relative my-2">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-border" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-card px-2 text-muted-foreground">ou cadastre com e-mail</span>
                </div>
              </div>
            </div>
          )}

          {/* PASSO 2: Convite (se informado ou restrito) */}
          {currentStepId === "convite" && (
            <div className="space-y-3">
              <div className="text-center space-y-1">
                <h2 className="text-lg font-bold">Código de Convite</h2>
                <p className="text-xs text-muted-foreground">
                  Cole o código se alguém te convidou (opcional).
                </p>
              </div>
              <Input
                autoFocus
                autoComplete="off"
                placeholder="XXXX-XXXX (ou deixe em branco)"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                className="font-mono text-center text-base tracking-widest h-12"
              />
              <button
                type="button"
                onClick={() => {
                  setTokenInput("");
                  setStepIdx((i) => i + 1);
                }}
                className="text-xs text-muted-foreground hover:text-emerald-600 dark:hover:text-emerald-400 underline mx-auto block pt-1"
              >
                Continuar sem código de convite →
              </button>
            </div>
          )}

          {/* PASSO 3: Objetivos Principais (Inspirado na Imagem 2) */}
          {currentStepId === "objetivo" && (
            <div className="space-y-4">
              {/* Balão de fala de assistente */}
              <div className="flex items-start gap-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3.5 text-xs text-foreground">
                <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                  <Sparkles className="size-4" />
                </div>
                <p className="leading-relaxed">
                  Para ajudarmos da melhor maneira possível, nos diga seu{" "}
                  <strong>objetivo principal</strong> com o Control ALL:
                </p>
              </div>

              {/* Cards Selecionáveis */}
              <div className="space-y-2.5">
                {OBJETIVOS.map(({ id, titulo, subtitulo, icone: Icon, cor }) => {
                  const selecionado = objetivoSelecionado === id;
                  return (
                    <div
                      key={id}
                      onClick={() => setObjetivoSelecionado(id)}
                      className={`flex items-center gap-3.5 rounded-xl border p-3.5 cursor-pointer transition-all ${
                        selecionado
                          ? "border-emerald-500 bg-emerald-500/10 shadow-sm ring-1 ring-emerald-500"
                          : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <div className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${cor}`}>
                        <Icon className="size-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-foreground">{titulo}</p>
                        <p className="text-xs text-muted-foreground">{subtitulo}</p>
                      </div>
                      <div
                        className={`size-4 rounded-full border flex items-center justify-center ${
                          selecionado ? "border-emerald-500 bg-emerald-500 text-white" : "border-muted-foreground/40"
                        }`}
                      >
                        {selecionado && <Check className="size-2.5 stroke-[3]" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* PASSO 4: Dados Básicos (Inspirado na Imagem 1) */}
          {currentStepId === "dados" && (
            <div className="space-y-3.5">
              <div className="text-center space-y-1">
                <h2 className="text-xl font-bold">Crie sua conta :)</h2>
                <p className="text-xs text-muted-foreground">Só o básico. O celular é opcional.</p>
              </div>

              <div className="space-y-1">
                <Label htmlFor="c-nome" className="text-xs font-semibold">
                  Nome completo
                </Label>
                <Input
                  autoFocus
                  id="c-nome"
                  placeholder="Seu nome completo"
                  autoComplete="name"
                  value={form.nome}
                  onChange={(e) => setForm({ ...form, nome: e.target.value })}
                  className="h-11 text-sm"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="c-email" className="text-xs font-semibold">
                  E-mail
                </Label>
                <Input
                  id="c-email"
                  name="email"
                  type="email"
                  placeholder="voce@email.com"
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="h-11 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="c-telefone" className="text-xs font-semibold">
                  Celular <span className="text-[10px] text-muted-foreground font-normal">(opcional)</span>
                </Label>
                <div className="flex items-center rounded-md border bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
                  <span className="text-xs font-medium text-muted-foreground flex items-center gap-1 shrink-0 border-r pr-2 mr-2">
                    🇧🇷 +55
                  </span>
                  <Input
                    id="c-telefone"
                    inputMode="tel"
                    placeholder="(00) 00000-0000"
                    value={form.telefone}
                    onChange={(e) => setForm({ ...form, telefone: e.target.value })}
                    className="border-0 p-0 h-11 focus-visible:ring-0 text-sm"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="c-nascimento" className="text-xs font-semibold">
                  Data de nascimento
                </Label>
                <Input
                  id="c-nascimento"
                  type="date"
                  autoComplete="bday"
                  min="1900-01-01"
                  max={new Date().toISOString().slice(0, 10)}
                  value={form.dataNascimento}
                  onChange={(e) => setForm({ ...form, dataNascimento: e.target.value })}
                  className="h-11 text-sm"
                />
                {form.dataNascimento && situacaoNascimento(form.dataNascimento) === "menor" ? (
                  <p className="text-xs text-destructive">{MSG_MENOR_DE_IDADE}</p>
                ) : null}
              </div>
            </div>
          )}

          {/* PASSO 5: Senha com Checklist Visual (Inspirado na Imagem 1) */}
          {currentStepId === "senha" && (
            <div className="space-y-4">
              <div className="text-center space-y-1">
                <h2 className="text-lg font-bold">Defina sua senha</h2>
                <p className="text-xs text-muted-foreground">Crie uma senha forte e segura</p>
              </div>

              {/* Campo Senha */}
              <div className="space-y-1">
                {/* Campo de usuário oculto: o navegador associa a senha nova ao e-mail digitado no passo anterior. */}
                <input
                  type="email"
                  name="email"
                  id="c-email-oculto"
                  autoComplete="username"
                  value={form.email}
                  readOnly
                  tabIndex={-1}
                  aria-hidden="true"
                  className="sr-only"
                />
                <Label htmlFor="c-senha" className="text-xs font-semibold">
                  Senha
                </Label>
                <div className="relative">
                  <Input
                    autoFocus
                    id="c-senha"
                    name="password"
                    type={mostrarSenha ? "text" : "password"}
                    placeholder="Sua senha secreta"
                    autoComplete="new-password"
                    value={form.senha}
                    onChange={(e) => setForm({ ...form, senha: e.target.value })}
                    className="h-11 pr-10 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarSenha(!mostrarSenha)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {mostrarSenha ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              {/* Checklist Visual dos Requisitos da Senha */}
              <div className="rounded-xl border bg-muted/40 p-3 space-y-1.5 text-xs text-muted-foreground">
                <p className="font-semibold text-foreground text-[11px] mb-1">A senha deve ter no mínimo:</p>
                <p className={`flex items-center gap-1.5 ${temMaiuscula ? "text-emerald-600 font-medium" : ""}`}>
                  <Check className={`size-3.5 ${temMaiuscula ? "text-emerald-600" : "text-muted-foreground/40"}`} />
                  1 letra maiúscula
                </p>
                <p className={`flex items-center gap-1.5 ${temMinuscula ? "text-emerald-600 font-medium" : ""}`}>
                  <Check className={`size-3.5 ${temMinuscula ? "text-emerald-600" : "text-muted-foreground/40"}`} />
                  1 letra minúscula
                </p>
                <p className={`flex items-center gap-1.5 ${temNumero ? "text-emerald-600 font-medium" : ""}`}>
                  <Check className={`size-3.5 ${temNumero ? "text-emerald-600" : "text-muted-foreground/40"}`} />
                  1 número
                </p>
                <p className={`flex items-center gap-1.5 ${temEspecial ? "text-emerald-600 font-medium" : ""}`}>
                  <Check className={`size-3.5 ${temEspecial ? "text-emerald-600" : "text-muted-foreground/40"}`} />
                  1 caractere especial (!@#$...)
                </p>
                <p className={`flex items-center gap-1.5 ${temTamanhoMinimo ? "text-emerald-600 font-medium" : ""}`}>
                  <Check className={`size-3.5 ${temTamanhoMinimo ? "text-emerald-600" : "text-muted-foreground/40"}`} />
                  Mínimo 8 caracteres
                </p>
              </div>

              {/* Confirmar Senha */}
              <div className="space-y-1">
                <Label htmlFor="c-confirma" className="text-xs font-semibold">
                  Confirme sua senha
                </Label>
                <div className="relative">
                  <Input
                    id="c-confirma"
                    name="confirm-password"
                    type={mostrarConfirma ? "text" : "password"}
                    placeholder="Repita a senha"
                    autoComplete="new-password"
                    value={form.confirmarSenha}
                    onChange={(e) => setForm({ ...form, confirmarSenha: e.target.value })}
                    className={`h-11 pr-10 text-sm ${
                      form.confirmarSenha
                        ? senhasBatem
                          ? "border-emerald-500 focus-visible:ring-emerald-500"
                          : "border-rose-500 focus-visible:ring-rose-500"
                        : ""
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarConfirma(!mostrarConfirma)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {mostrarConfirma ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                {form.confirmarSenha && !senhasBatem && (
                  <p className="text-xs text-rose-500 font-medium pt-1">
                    As senhas não são iguais, revise antes de continuar
                  </p>
                )}
                {senhasBatem && (
                  <p className="text-xs text-emerald-600 font-medium pt-1 flex items-center gap-1">
                    <Check className="size-3" /> Senhas conferem!
                  </p>
                )}
              </div>
            </div>
          )}

          {/* PASSO 6: Termos & Finalização */}
          {currentStepId === "termos" && (
            <div className="space-y-4">
              <div className="text-center space-y-1">
                <h2 className="text-lg font-bold">Quase pronto! 🚀</h2>
                <p className="text-xs text-muted-foreground">
                  Para finalizar seu cadastro, confirme a aceitação dos termos.
                </p>
              </div>

              {TURNSTILE_ATIVO && <TurnstileWidget key={turnstileChave} onVerify={setTurnstileToken} />}

              <label className="flex items-start gap-3 rounded-xl border p-4 cursor-pointer hover:bg-muted/40 transition-colors">
                <Checkbox
                  checked={aceitouDocumentos}
                  onCheckedChange={(v) => setAceitouDocumentos(v === true)}
                  className="mt-0.5"
                />
                <span className="text-xs text-muted-foreground leading-relaxed">
                  Declaro ter 18 anos ou mais e concordo com os{" "}
                  <Link to="/termos-de-uso" target="_blank" className="underline underline-offset-4">Termos de Uso</Link> e a{" "}
                  <Link to="/privacidade" target="_blank" className="underline underline-offset-4">Política de Privacidade</Link>
                  . Entendo que sou responsável pela guarda da minha senha.
                </span>
              </label>

              {aceitouDocumentos && (
                <p className="text-xs text-emerald-600 font-medium text-center">
                  ✅ Tudo pronto para criar sua conta!
                </p>
              )}
            </div>
          )}

          {/* Botões de Ação */}
          <div className={`flex gap-2 pt-2 ${stepIdx > 0 ? "justify-between" : "justify-end"}`}>
            {stepIdx > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setStepIdx((i) => Math.max(i - 1, 0))}
                disabled={loading}
              >
                ← Voltar
              </Button>
            )}

            {isLast ? (
              <Button
                type="submit"
                className="flex-1 h-11 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-md"
                disabled={loading || !aceitouDocumentos || (TURNSTILE_ATIVO && !turnstileToken)}
              >
                {loading && <Loader2 className="mr-2 size-4 animate-spin" />}
                {loading ? "Criando conta…" : "Criar minha conta"}
              </Button>
            ) : (
              <Button
                type="button"
                className={`h-11 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold ${
                  currentStepId === "boas-vindas" ? "w-full" : "flex-1"
                }`}
                onClick={avancar}
              >
                {currentStepId === "boas-vindas" ? "Cadastrar com e-mail →" : "Continuar"}
              </Button>
            )}
          </div>

          {/* Indicador de passos */}
          <p className="text-center text-[11px] text-muted-foreground">
            Passo {stepIdx + 1} de {stepsVisiveis.length}
          </p>
        </div>
      </div>
    </form>
  );
}

