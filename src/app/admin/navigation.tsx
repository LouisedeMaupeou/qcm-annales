"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { RoleEquipe } from "@/lib/equipe";

/**
 * Menu du back-office en trois espaces (réorganisation, étape 4) :
 * Concours blancs, Entraînement, Administration. La ligne du haut choisit
 * l'espace, la seconde montre ses pages. Chaque rôle ne voit que ce qui lui
 * est ouvert — les pages vérifient de leur côté. Deux pastilles comptent ce
 * qui attend : copies à corriger, bilans à relire ou envoyer.
 *
 * Simplification de décembre 2026 : l'espace Concours blancs avait dix
 * onglets, dont plusieurs doublaient un chemin existant. Pour l'équipe Prépa,
 * Correction et Oraux se rejoignent depuis chaque session (`aussi` garde
 * l'onglet Sessions allumé sur ces pages), et Sujets regroupe en sous-onglets
 * la banque, l'import, les épreuves importées et les fiches de chapitre.
 */

type Lien = { href: string; libelle: string; roles: RoleEquipe[] };
type Entree = Lien & {
  pastille?: "copies" | "bilans";
  /** Autres pages qui allument cet onglet. */
  aussi?: string[];
  /** Sous-onglets, affichés sur une troisième ligne quand l'onglet est actif. */
  sous?: Lien[];
};
type Espace = { cle: string; libelle: string; entrees: Entree[] };

const PREPA: RoleEquipe[] = ["admin", "responsable_prepa"];
const TOUS: RoleEquipe[] = ["admin", "responsable_prepa", "coordinateur", "professeur", "jury_oral", "contributeur"];
const sauf = (...exclus: RoleEquipe[]) => TOUS.filter((r) => !exclus.includes(r));

const ESPACES: Espace[] = [
  {
    cle: "concours",
    libelle: "Concours blancs",
    entrees: [
      { href: "/admin", libelle: "À faire", roles: PREPA, pastille: "copies" },
      { href: "/admin/prepa", libelle: "Mes cohortes", roles: ["coordinateur", "professeur"] },
      {
        href: "/admin/prepa/sessions",
        libelle: "Sessions",
        roles: PREPA,
        pastille: "bilans",
        aussi: ["/admin/prepa/correction", "/admin/prepa/bilans", "/admin/prepa/copies", "/admin/oraux"],
      },
      { href: "/admin/prepa/correction", libelle: "Correction", roles: ["coordinateur"], pastille: "copies" },
      { href: "/admin/oraux", libelle: "Oraux", roles: ["coordinateur", "professeur", "jury_oral"] },
      { href: "/admin/prepa", libelle: "Élèves", roles: PREPA },
      {
        href: "/admin/sujets",
        libelle: "Sujets",
        roles: sauf("jury_oral"),
        aussi: ["/admin/prepa/import", "/admin/epreuves-importees", "/admin/prepa/fiches"],
        sous: [
          { href: "/admin/sujets", libelle: "Banque", roles: sauf("jury_oral") },
          { href: "/admin/prepa/import", libelle: "Import de questions", roles: PREPA },
          { href: "/admin/epreuves-importees", libelle: "Épreuves importées", roles: [...PREPA, "contributeur"] },
          { href: "/admin/prepa/fiches", libelle: "Fiches de chapitre", roles: [...PREPA, "coordinateur", "professeur"] },
        ],
      },
      { href: "/admin/planning", libelle: "Planning", roles: sauf("contributeur") },
      { href: "/admin/comptes-rendus", libelle: "Comptes rendus", roles: sauf("contributeur", "jury_oral") },
    ],
  },
  {
    cle: "entrainement",
    libelle: "Entraînement",
    entrees: [
      { href: "/admin/entrainement", libelle: "Accueil", roles: [...PREPA, "contributeur"] },
      { href: "/admin/annales", libelle: "Annales", roles: [...PREPA, "contributeur"] },
      { href: "/admin/relecture", libelle: "Relecture", roles: [...PREPA, "contributeur"] },
      { href: "/admin/baremes", libelle: "Barèmes", roles: ["admin"] },
    ],
  },
  {
    cle: "administration",
    libelle: "Administration",
    entrees: [
      { href: "/admin/comptes", libelle: "Comptes", roles: PREPA },
      { href: "/admin/eleves", libelle: "Élèves", roles: ["admin"] },
      { href: "/admin/pilotage", libelle: "Pilotage", roles: ["admin"] },
    ],
  },
];

/** Pages hors menu rattachées à un espace. */
const RATTACHEES: { prefixe: string; espace: string }[] = [
  { prefixe: "/admin/questions", espace: "entrainement" },
];

const correspond = (chemin: string, href: string) =>
  href === "/admin" ? chemin === "/admin" : chemin === href || chemin.startsWith(`${href}/`);

export function NavigationAdmin({
  role,
  compteurs,
}: {
  role: RoleEquipe;
  compteurs: { copies: number; bilans: number } | null;
}) {
  const chemin = usePathname();
  const espaces = ESPACES.map((e) => ({ ...e, entrees: e.entrees.filter((x) => x.roles.includes(role)) })).filter(
    (e) => e.entrees.length > 0,
  );

  // L'entrée la plus précise qui contient la page courante désigne l'espace
  // et l'onglet actifs (« /admin/prepa/sessions » plutôt que « /admin/prepa »).
  let active: { espace: string; href: string; longueur: number } | null = null;
  for (const e of espaces) {
    for (const x of e.entrees) {
      for (const h of [x.href, ...(x.aussi ?? [])]) {
        if (correspond(chemin, h) && (!active || h.length > active.longueur)) {
          active = { espace: e.cle, href: x.href, longueur: h.length };
        }
      }
    }
  }
  const espaceActif =
    active?.espace ?? RATTACHEES.find((r) => chemin.startsWith(r.prefixe))?.espace ?? espaces[0]?.cle;
  const courant = espaces.find((e) => e.cle === espaceActif) ?? espaces[0];
  const sousOnglets = (courant?.entrees.find((x) => x.href === active?.href)?.sous ?? []).filter((x) =>
    x.roles.includes(role),
  );
  // Sous-onglet actif : le plus précis qui contient la page (« Banque » est
  // à « /admin/sujets », les autres sont ailleurs).
  const sousActif = sousOnglets
    .filter((x) => correspond(chemin, x.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <div className="flex flex-col gap-2">
      {espaces.length > 1 && (
        <nav aria-label="Espaces" className="flex flex-wrap gap-1.5 text-sm font-extrabold">
          {espaces.map((e) => (
            <Link
              key={e.cle}
              href={e.entrees[0].href}
              className={`rounded-full px-3.5 py-1.5 no-underline transition ${
                e.cle === courant?.cle ? "bg-encre text-white" : "text-encre hover:bg-fond-doux"
              }`}
            >
              {e.libelle}
            </Link>
          ))}
        </nav>
      )}
      {courant && (
        <nav aria-label={courant.libelle} className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold">
          {courant.entrees.map((x) => {
            const n = x.pastille && compteurs ? compteurs[x.pastille] : 0;
            return (
              <Link
                key={`${x.href}-${x.libelle}`}
                href={x.href}
                className={`no-underline hover:text-primaire ${active?.href === x.href ? "text-primaire underline decoration-2 underline-offset-4" : "text-encre"}`}
              >
                {x.libelle}
                {n > 0 && (
                  <span className="ml-1.5 rounded-full bg-negatif px-1.5 py-0.5 text-[0.7rem] text-white tabular-nums">{n}</span>
                )}
              </Link>
            );
          })}
        </nav>
      )}
      {sousOnglets.length > 1 && (
        <nav aria-label="Sujets" className="flex flex-wrap gap-1.5 text-[0.82rem] font-bold">
          {sousOnglets.map((x) => (
            <Link
              key={x.href}
              href={x.href}
              className={`rounded-full px-3 py-1 no-underline transition ${
                sousActif === x.href ? "bg-primaire/10 text-primaire-fonce" : "text-encre hover:bg-fond-doux"
              }`}
            >
              {x.libelle}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
