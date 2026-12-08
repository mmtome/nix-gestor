import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { acoesEntre } from "@/lib/ativacao/dados";
import {
  NOME_SITUACAO,
  financeiroDaAcao,
  fotosCompletas,
  fotosDaAcao,
  hojeBR,
  lerPeriodoAtiv,
  mostrarDia,
  resultadoDe,
} from "@/lib/ativacao/regras";

/**
 * Planilha das ações do período (CSV com ";" e BOM, que o Excel em português
 * abre direto, acentos inclusos). Uma linha por ação, com resultado de campo
 * e dinheiro.
 */
export async function GET(req: Request) {
  if (!(await getSession())) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const url = new URL(req.url);
  const p = lerPeriodoAtiv(url.searchParams.get("de"), url.searchParams.get("ate"), hojeBR());
  const acoes = await acoesEntre(p.de, p.ate);

  const num = (n: number | null) => (n === null ? "" : String(Math.round(n * 100) / 100).replace(".", ","));
  const real = (c: number | null) => (c === null ? "" : (c / 100).toFixed(2).replace(".", ","));
  const cel = (v: string) => (/[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

  const cab = [
    "Data", "Início", "Fim", "Ação", "Evento", "Marca", "Local", "Cidade", "UF", "Situação", "Responsável", "Equipe",
    "Público estimado", "Público real", "Abordagens", "Amostras", "Vendas", "Leads", "Conversão (%)", "Aceitação (1 a 5)",
    "Fotos completas", "Ocorrências", "Investimento previsto (R$)", "Gasto real (R$)", "Retorno (R$)", "Resultado (R$)", "ROI (%)",
  ];
  const linhas = acoes.map((a) => {
    const r = resultadoDe(a.escalas.filter((e) => e.checkin));
    const f = financeiroDaAcao(a);
    return [
      mostrarDia(a.dia), a.inicio ?? "", a.fim ?? "", a.titulo, a.evento?.nome ?? "", a.marca?.nome ?? "", a.local, a.cidade, a.uf,
      NOME_SITUACAO[a.situacao], a.responsavel?.nome ?? "", a.escalas.map((e) => e.promotora.nome).join(", "),
      num(a.publicoEstimado), num(a.publicoReal), num(r.abordagens), num(r.amostras), num(r.vendas), num(r.leads),
      num(r.conversao), num(r.aceitacao), a.escalas.length ? (fotosCompletas(fotosDaAcao(a)) ? "sim" : "não") : "",
      String(a.escalas.reduce((s, e) => s + e.ocorrencias.length, 0)),
      real(a.investimento), real(f.gasto), real(f.retorno), real(f.resultado), num(f.roi),
    ].map((v) => cel(String(v)));
  });
  const csv = "﻿" + [cab, ...linhas].map((l) => l.join(";")).join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ativacao-${p.de}-a-${p.ate}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
