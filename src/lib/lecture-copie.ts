/**
 * Lecture d'une copie question par question (copie détaillée) : ce que
 * l'élève a coché, ce qu'il fallait cocher, et le verdict. Module pur, sans
 * accès base : la page le nourrit, les tests le vérifient.
 */

export type VerdictLecture = "juste" | "faux" | "sans_reponse" | "a_corriger";

export type PropositionLue = {
  lettre: string;
  texte: string;
  estCorrecte: boolean;
  cochee: boolean;
};

export type ReponseStockee = {
  reponseId?: string;
  reponseIds?: string[];
  texte?: string;
  abstention?: boolean;
} | null;

const LETTRES = "ABCDEFGHIJ";

/** Lettre d'une proposition selon son rang dans le sujet (A, B, C…). */
export const lettreDuRang = (rang: number) => LETTRES[rang] ?? String(rang + 1);

export function lirePropositions(
  propositions: { id: string; texte: string; estCorrecte: boolean }[],
  reponse: ReponseStockee,
): PropositionLue[] {
  const cochees = new Set(
    reponse?.abstention ? [] : [reponse?.reponseId, ...(reponse?.reponseIds ?? [])].filter(Boolean),
  );
  return propositions.map((p, i) => ({
    lettre: lettreDuRang(i),
    texte: p.texte,
    estCorrecte: p.estCorrecte,
    cochee: cochees.has(p.id),
  }));
}

/**
 * Verdict affiché. Le statut écrit par la correction fait foi ; à défaut
 * (copie en cours, jamais corrigée), on le déduit de ce qui est coché.
 */
export function verdictDe(
  statut: string | null,
  propositions: PropositionLue[],
  texte: string | null,
): VerdictLecture {
  if (statut === "correcte") return "juste";
  if (statut === "incorrecte") return "faux";
  if (statut === "abstention") return "sans_reponse";
  if (statut === "a_corriger") return "a_corriger";
  const cochees = propositions.filter((p) => p.cochee);
  if (propositions.length === 0) return texte?.trim() ? "a_corriger" : "sans_reponse";
  if (cochees.length === 0) return "sans_reponse";
  const attendues = propositions.filter((p) => p.estCorrecte);
  const exact =
    cochees.length === attendues.length && cochees.every((p) => p.estCorrecte);
  return exact ? "juste" : "faux";
}

export type FiltreCopie = "toutes" | "fautes" | "sans_reponse";

export function lireFiltre(brut: string | string[] | undefined): FiltreCopie {
  return brut === "fautes" || brut === "sans_reponse" ? brut : "toutes";
}

export function garderSelonFiltre(verdict: VerdictLecture, filtre: FiltreCopie): boolean {
  if (filtre === "fautes") return verdict === "faux";
  if (filtre === "sans_reponse") return verdict === "sans_reponse";
  return true;
}
