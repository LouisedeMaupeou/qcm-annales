/**
 * L'encadré « Prépa Parkours » en tête de « Ma progression » (demande de la
 * responsable des prépas, 04/12/2026) : un élève de cohorte doit voir, dès
 * qu'il se connecte, qu'il est de la prépa et qu'il a des concours blancs à
 * passer.
 *
 * Module pur : il résume les épreuves telles que « Mes concours blancs » les
 * calcule (dérogations comprises). Rien à afficher quand il ne reste aucune
 * épreuve à venir ou à composer.
 */

import type { EpreuveEleve } from "./mes-concours-blancs";

export type RappelConcoursBlancs = {
  /** Épreuves des sessions en cours, déjà remises. */
  passees: number;
  total: number;
  /** Ouvertes maintenant et pas encore remises, la fenêtre qui ferme le plus tôt d'abord. */
  ouvertes: Pick<EpreuveEleve, "id" | "concours" | "matiere" | "fenetreFin" | "enCours">[];
  /** La prochaine à s'ouvrir, quand aucune ne l'est. */
  prochaine: Pick<EpreuveEleve, "id" | "concours" | "matiere" | "fenetreDebut"> | null;
  sessions: string[];
};

type Epreuve = Pick<
  EpreuveEleve,
  "id" | "concours" | "matiere" | "fenetreDebut" | "fenetreFin" | "statut" | "enCours" | "sessionId"
>;

export function rappelConcoursBlancs(epreuves: Epreuve[]): RappelConcoursBlancs | null {
  const restantes = epreuves.filter((e) => e.statut === "a_venir" || e.statut === "a_composer");
  if (restantes.length === 0) return null;

  // Les sessions qui ont encore quelque chose à passer : la progression se
  // compte sur elles seules, pas sur les concours blancs des années passées.
  const sessions = [...new Set(restantes.map((e) => e.sessionId))];
  const enCours = epreuves.filter((e) => sessions.includes(e.sessionId));
  const tri = (a: string | null, b: string | null) =>
    (a ?? "9999").localeCompare(b ?? "9999");

  const ouvertes = enCours
    .filter((e) => e.statut === "a_composer")
    .sort((a, b) => tri(a.fenetreFin, b.fenetreFin));
  const prochaine =
    ouvertes.length > 0
      ? null
      : (enCours.filter((e) => e.statut === "a_venir").sort((a, b) => tri(a.fenetreDebut, b.fenetreDebut))[0] ?? null);

  return {
    passees: enCours.filter((e) => e.statut === "terminee").length,
    total: enCours.length,
    ouvertes,
    prochaine,
    sessions,
  };
}
