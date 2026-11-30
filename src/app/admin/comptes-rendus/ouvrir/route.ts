import { NextResponse, type NextRequest } from "next/server";
import { lundiDe } from "@/lib/compte-rendu";

/** Redirige le petit formulaire « Ouvrir un compte rendu » vers la page de la semaine. */
export function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const cohorte = p.get("cohorte") ?? "";
  const matiere = p.get("matiere") ?? "";
  const semaine = lundiDe(p.get("semaine") ?? new Date().toISOString().slice(0, 10));
  const url = request.nextUrl.clone();
  url.pathname = `/admin/comptes-rendus/${cohorte}/${encodeURIComponent(matiere)}/${semaine}`;
  url.search = "";
  return NextResponse.redirect(url);
}
