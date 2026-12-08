import {
  BarChart3,
  CalendarDays,
  Camera,
  CircleCheckBig,
  FileText,
  LayoutDashboard,
  ListChecks,
  Map,
  ShieldAlert,
  SlidersHorizontal,
  Users,
  Wallet,
} from "lucide-react";

/* Itens da Ativação no menu lateral, com o título e a explicação de cada tela. */

export const MENU_ATIVACAO = [
  { href: "/ativacao", rotulo: "Painel de ações", icone: LayoutDashboard, sobre: "Visão geral do período: operação, resultado em campo, equipe e dinheiro." },
  { href: "/ativacao/indicadores", rotulo: "Indicadores", icone: BarChart3, sobre: "O resultado das ações em gráficos: evolução, funil, marcas, cidades, equipe e dinheiro." },
  { href: "/ativacao/mapa", rotulo: "Mapa operacional", icone: Map, sobre: "As ações do dia no mapa e quem está em campo agora. Atualiza sozinho a cada minuto." },
  { href: "/ativacao/realizadas", rotulo: "Ações realizadas", icone: CircleCheckBig, sobre: "O que foi a campo: horário real, equipe presente, números, fotos e ocorrências de cada ação." },
  { href: "/ativacao/fotos", rotulo: "Fotos das ações", icone: Camera, sobre: "Todas as fotos da equipe: filtre, compare antes e depois, baixe em .zip ou gere o livro em PDF." },
  { href: "/ativacao/promotoras", rotulo: "Promotoras", icone: Users, sobre: "Acompanhamento da equipe: quem está em ação hoje, presença, pontualidade, resultado, nota e cachês." },
  { href: "/ativacao/pendencias", rotulo: "Central de pendências", icone: ShieldAlert, sobre: "O que precisa de alguém agora: aprovar, ajustar, ocorrências, atrasos e fotos faltando." },
  { href: "/ativacao/agenda", rotulo: "Agenda de ações", icone: CalendarDays, sobre: "O calendário do mês com todas as ações e a situação de cada uma." },
  { href: "/ativacao/relatorio", rotulo: "Relatório para a marca", icone: FileText, sobre: "O PDF para mandar à marca: resultado, ações e fotos, sem custos nem cachês." },
  { href: "/ativacao/acoes", rotulo: "Ações e aprovação", icone: ListChecks, sobre: "Criar, enviar para aprovação, aprovar, escalar a equipe e acompanhar cada ação." },
  { href: "/ativacao/financeiro", rotulo: "Financeiro", icone: Wallet, sobre: "Previsto × gasto, retorno, margem e ROI por ação, marca, evento, projeto e mês; cachês pagos e a pagar." },
  { href: "/ativacao/cadastros", rotulo: "Cadastros", icone: SlidersHorizontal, sobre: "Eventos (ligados aos projetos do gestor), marcas e equipe de campo." },
] as const;

/** O item do menu da página atual (o mais específico que casa com o caminho). */
export function itemAtivo(pathname: string) {
  return (
    [...MENU_ATIVACAO]
      .sort((a, b) => b.href.length - a.href.length)
      .find((m) => (m.href === "/ativacao" ? pathname === "/ativacao" : pathname === m.href || pathname.startsWith(`${m.href}/`))) ?? MENU_ATIVACAO[0]
  );
}
