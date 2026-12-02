/**
 * Ce qui change quand on enregistre une question depuis l'espace Sujets
 * (module concours blancs, back-office).
 *
 * Module pur : il compare l'état en base et l'état envoyé par le formulaire,
 * et en tire les lignes de l'historique et la seule information qui engage
 * les notes — la bonne réponse a-t-elle changé ? Si oui, les copies déjà
 * remises doivent être recorrigées.
 */

export type PropositionEditable = {
  id: string;
  texte: string;
  correcte: boolean;
  /** « Ton erreur » : ce que l'élève qui a coché cette proposition a mal compris. */
  retroaction: string | null;
  /** Type de cette erreur (cours, methode, calcul, lecture), pour l'analyse du bilan. */
  typeErreur?: string | null;
};

export type QuestionEditable = {
  enonce: string;
  enonceCommun: string | null;
  chapitre: string;
  sousChapitre: string | null;
  correction: string | null;
  aReprendre: string | null;
  methode: string | null;
  statut: string;
  imageUrl: string | null;
  propositions: PropositionEditable[];
};

export type LigneModification = { champ: string; avant: string | null; apres: string | null };

const LIBELLES: Record<string, string> = {
  enonce: "énoncé",
  enonceCommun: "énoncé commun",
  chapitre: "chapitre",
  sousChapitre: "sous-chapitre",
  correction: "correction",
  aReprendre: "à reprendre",
  methode: "méthode",
  statut: "statut",
  imageUrl: "figure",
};

/** Les lettres des propositions, dans l'ordre affiché à l'élève. */
export const LETTRES = "ABCDEFGHIJ";

/** Vide et absent se valent : un champ effacé n'a pas à apparaître comme changé. */
export function normaliser(v: string | null | undefined): string | null {
  const t = (v ?? "").replace(/\r\n/g, "\n").trim();
  return t === "" ? null : t;
}

function cleDe(propositions: PropositionEditable[]): string {
  return propositions
    .map((p, i) => (p.correcte ? LETTRES[i] : ""))
    .join("");
}

/** « B », « A+C », « aucune » : la bonne réponse telle qu'un professeur la dit. */
export function libelleCle(propositions: PropositionEditable[]): string {
  const lettres = cleDe(propositions).split("").filter(Boolean);
  return lettres.length === 0 ? "aucune" : lettres.join("+");
}

export function comparerQuestion(
  avant: QuestionEditable,
  apres: QuestionEditable,
): { lignes: LigneModification[]; cleChangee: boolean } {
  const lignes: LigneModification[] = [];

  for (const champ of Object.keys(LIBELLES) as (keyof typeof LIBELLES)[]) {
    const a = normaliser(avant[champ as keyof QuestionEditable] as string | null);
    const b = normaliser(apres[champ as keyof QuestionEditable] as string | null);
    if (a !== b) lignes.push({ champ: LIBELLES[champ], avant: a, apres: b });
  }

  const parId = new Map(avant.propositions.map((p) => [p.id, p]));
  apres.propositions.forEach((p, i) => {
    const ancienne = parId.get(p.id);
    if (!ancienne) return;
    const lettre = LETTRES[i] ?? String(i + 1);
    if (normaliser(ancienne.texte) !== normaliser(p.texte)) {
      lignes.push({
        champ: `proposition ${lettre} — texte`,
        avant: normaliser(ancienne.texte),
        apres: normaliser(p.texte),
      });
    }
    if (normaliser(ancienne.typeErreur) !== normaliser(p.typeErreur)) {
      lignes.push({
        champ: `proposition ${lettre} — type d'erreur`,
        avant: normaliser(ancienne.typeErreur),
        apres: normaliser(p.typeErreur),
      });
    }
    if (normaliser(ancienne.retroaction) !== normaliser(p.retroaction)) {
      lignes.push({
        champ: `proposition ${lettre} — erreur`,
        avant: normaliser(ancienne.retroaction),
        apres: normaliser(p.retroaction),
      });
    }
  });

  const cleAvant = libelleCle(avant.propositions);
  const cleApres = libelleCle(apres.propositions);
  const cleChangee = cleAvant !== cleApres;
  if (cleChangee) lignes.push({ champ: "bonne réponse", avant: cleAvant, apres: cleApres });

  return { lignes, cleChangee };
}
