import {
  type LucideIcon,
  Calculator,
  CalendarDays,
  Car,
  FileHeart,
  FolderOpen,
  HeartHandshake,
  Landmark,
  Link2,
  MapPin,
  PawPrint,
  ReceiptText,
  ShoppingCart,
  Wallet,
} from "lucide-react";

import type { ModuloGlobal } from "@/hooks/useAuthData";

/** Cada módulo do site, com o destino principal e o texto curto do cartão. */
export const MODULOS_INFO = {
  financas: {
    to: "/dashboard",
    titulo: "Finanças",
    descricao: "Receitas, despesas, cartões, investimentos e faturas.",
    icon: Wallet,
  },
  lista: {
    to: "/lista-compras",
    titulo: "Lista",
    descricao: "Lista compartilhada e aprovações.",
    icon: ShoppingCart,
  },
  veiculo: {
    to: "/veiculos",
    titulo: "Veículo",
    descricao: "Manutenção, documentos, garantias e alertas.",
    icon: Car,
  },
  pet: {
    to: "/pets",
    titulo: "Pet",
    descricao: "Vacinas e cuidados dos animais.",
    icon: PawPrint,
  },
  exames: {
    to: "/exames",
    titulo: "Saúde",
    descricao: "Exames, consultas e ficha de saúde, privados por padrão.",
    icon: FileHeart,
  },
  onde_esta: {
    to: "/onde-esta",
    titulo: "Onde está?",
    descricao: "Guarde e encontre seus itens.",
    icon: MapPin,
  },
  notas: {
    to: "/notas",
    titulo: "Notas fiscais",
    descricao: "Notas, comprovantes e garantias.",
    icon: ReceiptText,
  },
  links: {
    to: "/links",
    titulo: "Anotações com link",
    descricao: "Anotações publicadas pela administração.",
    icon: Link2,
  },
  calculadora: {
    to: "/ferramentas",
    titulo: "Calculadoras",
    descricao: "Datas, horários, doses e link temporário.",
    icon: Calculator,
  },
  // 07/11/2026: desligado por padrão (modulos_globais.habilitado = false). Fica fora das áreas
  // até ser liberado; a rota /pluggy só abre com o módulo habilitado (admin continua vendo).
  open_finance: {
    to: "/pluggy",
    titulo: "Open Finance",
    descricao: "Conecte seus bancos e importe transações automaticamente. Em breve.",
    icon: Landmark,
  },
  // 05/12/2026 (Control Tudo): módulos novos, desligados para todos até a liberação.
  calendario_familia: {
    to: "/calendario",
    titulo: "Calendário da família",
    descricao: "Aniversários, datas da casa e lembretes para todos.",
    icon: CalendarDays,
  },
  vaquinha: {
    to: "/vaquinha",
    titulo: "Vaquinha",
    descricao: "Divida gastos com amigos e veja quanto cada um paga.",
    icon: HeartHandshake,
  },
} as const satisfies Record<
  ModuloGlobal,
  { to: string; titulo: string; descricao: string; icon: LucideIcon }
>;

export type AreaId = "dinheiro" | "casa" | "documentos" | "ferramentas";

/**
 * Navegação em 4 áreas (2026-10-09): a tela Início mostra só as áreas e o
 * menu agrupa os módulos dentro delas. Dinheiro e Ferramentas abrem direto o
 * módulo (só têm um); Casa e vida e Documentos abrem uma tela com os módulos.
 */
export const AREAS: Record<
  AreaId,
  {
    titulo: string;
    descricao: string;
    icon: LucideIcon;
    to: "/dashboard" | "/casa" | "/documentos" | "/ferramentas";
    modulos: ModuloGlobal[];
  }
> = {
  dinheiro: {
    titulo: "Dinheiro",
    descricao: "Receitas, despesas, cartões, investimentos e para onde seu dinheiro vai.",
    icon: Wallet,
    to: "/dashboard",
    modulos: ["financas"],
  },
  casa: {
    titulo: "Casa e vida",
    descricao: "Compras, veículo, pet, exames e onde estão suas coisas.",
    icon: HeartHandshake,
    to: "/casa",
    modulos: ["lista", "veiculo", "pet", "exames", "onde_esta"],
  },
  documentos: {
    titulo: "Documentos",
    descricao: "Notas fiscais e anotações.",
    icon: FolderOpen,
    to: "/documentos",
    modulos: ["notas", "links"],
  },
  ferramentas: {
    titulo: "Ferramentas",
    descricao: "Calculadoras de datas, horários e dose.",
    icon: Calculator,
    to: "/ferramentas",
    modulos: ["calculadora"],
  },
};

export const ORDEM_AREAS: AreaId[] = ["dinheiro", "casa", "documentos", "ferramentas"];

/** Estilo discreto para o que só a administração enxerga (ainda não liberado). */
export const ADMIN_ONLY_CARD = "border-violet-300/70 bg-violet-500/[0.06] dark:border-violet-400/30";
export const ADMIN_ONLY_TAG =
  "inline-flex items-center rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300";
