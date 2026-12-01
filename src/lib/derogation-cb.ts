/**
 * Dérogations par élève sur une épreuve blanche (retour de test de Noël 2026).
 *
 * Une dérogation ne dit que ce qui change pour un élève : durée (tiers-temps),
 * fenêtre de passage, nombre de réponses comptées. Ce qu'elle laisse vide
 * reste la règle de l'épreuve. Elle s'applique à la ligne d'épreuve dès
 * qu'elle est lue, pour que tout ce qui suit — accès, échéance, chronomètre
 * partagé, correction — voie la même épreuve que l'élève.
 *
 * Module pur : aucun accès base, testable isolément.
 */

export type Derogation = {
  dureeMinutes: number | null;
  fenetreDebut: string | null;
  fenetreFin: string | null;
  reponsesMaximum: number | null;
};

type EpreuveDerogeable = {
  duree_minutes: number;
  fenetre_debut?: string | null;
  fenetre_fin: string | null;
  regles: Record<string, unknown> | null;
};

/** L'épreuve telle que cet élève la compose. */
export function appliquerDerogation<T extends EpreuveDerogeable>(
  epreuve: T,
  derogation: Derogation | null | undefined,
): T {
  if (!derogation) return epreuve;
  const suivante: T = { ...epreuve };
  if (derogation.dureeMinutes) suivante.duree_minutes = derogation.dureeMinutes;
  if (derogation.fenetreDebut && "fenetre_debut" in epreuve) {
    suivante.fenetre_debut = derogation.fenetreDebut;
  }
  if (derogation.fenetreFin) {
    suivante.fenetre_fin = derogation.fenetreFin;
  } else if (derogation.dureeMinutes && epreuve.fenetre_fin && derogation.dureeMinutes > epreuve.duree_minutes) {
    // Un créneau de la semaine de prépa dure exactement l'épreuve : sans
    // fenêtre propre, un tiers-temps serait coupé par la fin du créneau.
    // La fermeture recule donc du temps accordé en plus.
    const enPlus = (derogation.dureeMinutes - epreuve.duree_minutes) * 60_000;
    suivante.fenetre_fin = new Date(new Date(epreuve.fenetre_fin).getTime() + enPlus).toISOString();
  }
  if (derogation.reponsesMaximum) {
    suivante.regles = { ...(epreuve.regles ?? {}), reponses_maximum: derogation.reponsesMaximum };
  }
  return suivante;
}

/** Tiers-temps : un tiers de temps en plus, arrondi à la minute supérieure. */
export function tiersTemps(dureeMinutes: number): number {
  return Math.ceil((dureeMinutes * 4) / 3);
}

/** Une ligne de `derogations_cb` en dérogation. */
export function lireDerogation(ligne: Record<string, unknown> | null | undefined): Derogation | null {
  if (!ligne) return null;
  const nombre = (v: unknown) => (typeof v === "number" && v > 0 ? v : null);
  const texte = (v: unknown) => (typeof v === "string" && v ? v : null);
  return {
    dureeMinutes: nombre(ligne.duree_minutes),
    fenetreDebut: texte(ligne.fenetre_debut),
    fenetreFin: texte(ligne.fenetre_fin),
    reponsesMaximum: nombre(ligne.reponses_maximum),
  };
}
