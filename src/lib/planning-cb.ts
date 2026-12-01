/**
 * Planning d'une session : règles de validation des dates saisies pour toutes
 * ses épreuves d'un coup (module concours blancs, §5.2).
 *
 * Les mêmes règles que l'enregistrement d'une épreuve isolée
 * (`enregistrerEpreuve`) : une fenêtre ne finit pas avant de commencer, et une
 * épreuve publiée a ses deux dates. Elles sont ici, hors de l'action, pour être
 * testées sans base.
 *
 * Module pur : la conversion « heure de Paris → instant » est faite par
 * l'appelant (`instantDepuisHeureParis`), qui rend null pour une saisie vide ou
 * illisible — d'où les deux champs, saisie et instant : c'est ce qui distingue
 * « pas de date » d'une date fautive.
 */

export type LignePlanning = {
  id: string;
  /** « Avenir — Maths », pour nommer l'épreuve dans un message d'erreur. */
  nom: string;
  publiee: boolean;
  debutSaisi: string;
  debut: string | null;
  finSaisi: string;
  fin: string | null;
};

/** Les messages d'erreur ; une liste vide veut dire que le planning est valide. */
export function validerPlanning(lignes: LignePlanning[]): string[] {
  const erreurs: string[] = [];
  for (const l of lignes) {
    if (l.debutSaisi.trim() && !l.debut) {
      erreurs.push(`${l.nom} : la date d'ouverture est illisible.`);
    }
    if (l.finSaisi.trim() && !l.fin) {
      erreurs.push(`${l.nom} : la date de fermeture est illisible.`);
    }
    if (l.debut && l.fin && l.debut >= l.fin) {
      erreurs.push(`${l.nom} : la fenêtre se termine avant de commencer.`);
    }
    if (l.publiee && (!l.debut || !l.fin)) {
      erreurs.push(`${l.nom} : une épreuve publiée a besoin d'une ouverture et d'une fermeture.`);
    }
  }
  return erreurs;
}

/**
 * Deux instants désignent-ils le même moment ? La base rend
 * « 2026-12-01T08:00:00+00:00 », la conversion « 2026-12-01T08:00:00.000Z » :
 * les comparer comme des textes verrait un changement partout.
 */
export function memeInstant(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b;
  return new Date(a).getTime() === new Date(b).getTime();
}
