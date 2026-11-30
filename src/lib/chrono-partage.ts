/**
 * Chronomètre partagé entre plusieurs épreuves blanches (retour de test de
 * Noël 2026).
 *
 * Le concours GEIPI Polytech donne trois heures pour les mathématiques et la
 * physique ensemble : le candidat répartit son temps comme il l'entend. Deux
 * épreuves blanches de 180 minutes chacune lui en laissaient six. Elles portent
 * donc la même clé `regles.chrono_partage` (« GEIPI ») : dans une même
 * session, les trois heures courent dès l'ouverture de la première, et toutes
 * les copies du groupe partagent la même échéance.
 *
 * Chaque épreuve garde sa copie, sa note et sa place dans le bilan : seul le
 * temps est commun.
 *
 * Module pur : aucun accès base, testable isolément.
 */

/** La clé de groupe, si l'épreuve partage son chronomètre. */
export function lireChronoPartage(
  regles: Record<string, unknown> | null | undefined,
): string | null {
  const cle = regles?.chrono_partage;
  return typeof cle === "string" && cle.trim() ? cle.trim() : null;
}

/**
 * L'échéance d'une copie : le premier démarrage du groupe plus la durée,
 * sauf si la fenêtre se ferme avant.
 *
 * `debuts` porte les `started_at` des copies du groupe déjà ouvertes, celle-ci
 * comprise ; sans chronomètre partagé, il n'en porte qu'un.
 */
export function echeancePartagee(
  debuts: string[],
  dureeMinutes: number,
  fenetreFin: string | null,
): string {
  if (debuts.length === 0) throw new Error("Échéance sans démarrage.");
  const premier = Math.min(...debuts.map((d) => new Date(d).getTime()));
  const parDuree = premier + dureeMinutes * 60_000;
  const parFenetre = fenetreFin ? new Date(fenetreFin).getTime() : null;
  return new Date(parFenetre !== null ? Math.min(parDuree, parFenetre) : parDuree).toISOString();
}
