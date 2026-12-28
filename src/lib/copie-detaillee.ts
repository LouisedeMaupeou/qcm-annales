import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { chargerQuestionsJouables, type ReponseEleveCb } from "@/lib/passage-cb";
import { photosDeLaCopie, type PhotoCopie } from "@/lib/copie-manuscrite";
import { libelleEpreuveImportee, matiereAffichee } from "@/lib/epreuves-cb";
import { lirePropositions, verdictDe, type PropositionLue, type VerdictLecture } from "@/lib/lecture-copie";

/**
 * Copie détaillée (demande de la responsable des prépas, 28/12/2026) : la
 * copie d'un élève sur une épreuve blanche, question par question.
 *
 * Réservée à l'équipe : elle montre le corrigé (`est_correcte`), qui ne doit
 * jamais atteindre un élève. Les droits (cohorte, matière du professeur) sont
 * vérifiés par la page, qui reçoit ici de quoi le faire.
 */

export type QuestionLue = {
  id: string;
  numero: number;
  ordre: number;
  blocId: string;
  enonce: string;
  enonceCommun: string | null;
  figureUrl: string | null;
  propositions: PropositionLue[];
  texte: string | null;
  verdict: VerdictLecture;
  points: number | null;
  annotation: string | null;
  correction: string | null;
};

export type CopieDetaillee = {
  passage: {
    id: string;
    statut: string;
    debut: string | null;
    remise: string | null;
    tempsPasseMinutes: number | null;
    noteSur20: number | null;
    nbBonnes: number;
    nbFausses: number;
    nbAbstentions: number;
  };
  eleve: { id: string; prenom: string; nom: string; cohorteId: string | null };
  epreuve: { id: string; libelle: string; matiere: string; sessionId: string; session: string };
  questions: QuestionLue[];
  photos: PhotoCopie[];
};

export async function chargerCopieDetaillee(passageId: string): Promise<CopieDetaillee | null> {
  const admin = createAdminClient();

  const { data: p } = await admin
    .from("passages")
    .select(
      "id, epreuve_cb_id, user_id, statut, started_at, remis_at, temps_passe, note_sur_20, nb_bonnes, nb_fausses, nb_abstentions",
    )
    .eq("id", passageId)
    .maybeSingle();
  if (!p) return null;

  const [{ data: e }, { data: u }, { data: lignes }] = await Promise.all([
    admin
      .from("epreuves_cb")
      .select("id, matiere, epreuve_id_externe, session_cb_id, sessions_cb(nom), concours(nom)")
      .eq("id", p.epreuve_cb_id as string)
      .maybeSingle(),
    admin.from("users").select("id, prenom, nom, cohorte_id").eq("id", p.user_id as string).maybeSingle(),
    admin
      .from("passage_reponses")
      .select("question_id, reponse, statut, points, annotation")
      .eq("passage_id", passageId),
  ]);
  if (!e || !u) return null;

  const parQuestion = new Map((lignes ?? []).map((l) => [l.question_id as string, l]));
  const reponses = new Map<string, ReponseEleveCb>(
    (lignes ?? [])
      .filter((l) => l.reponse)
      .map((l) => [l.question_id as string, l.reponse as ReponseEleveCb]),
  );

  // Le contenu passe par le même chemin que le passage (énoncés, figures,
  // propositions dans l'ordre du sujet) ; le corrigé est relu à part.
  const contenu = await chargerQuestionsJouables(e.id as string, reponses, 3600);
  const ids = contenu.map((q) => q.id);
  const [{ data: corrige }, { data: textes }] = await Promise.all([
    ids.length
      ? admin.from("reponses_possibles").select("id, est_correcte").in("question_id", ids)
      : Promise.resolve({ data: [] as { id: string; est_correcte: boolean }[] }),
    ids.length
      ? admin.from("questions").select("id, retroaction_ciblee, explication").in("id", ids)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
  ]);
  const juste = new Map((corrige ?? []).map((r) => [r.id as string, Boolean(r.est_correcte)]));
  const correctionDe = new Map(
    (textes ?? []).map((t) => [
      t.id as string,
      ((t.retroaction_ciblee as string | null) || (t.explication as string | null) || null)?.trim() || null,
    ]),
  );

  const questions: QuestionLue[] = contenu.map((q, i) => {
    const ligne = parQuestion.get(q.id);
    const reponse = (ligne?.reponse ?? null) as ReponseEleveCb | null;
    const propositions = lirePropositions(
      q.propositions.map((x) => ({ ...x, estCorrecte: juste.get(x.id) ?? false })),
      reponse,
    );
    const texte = reponse?.texte?.trim() || null;
    return {
      id: q.id,
      numero: i + 1,
      ordre: q.ordre,
      blocId: q.blocId,
      enonce: q.enonce,
      enonceCommun: q.enonceCommun,
      figureUrl: q.figureUrl,
      propositions,
      texte,
      verdict: verdictDe((ligne?.statut as string | null) ?? null, propositions, texte),
      points: ligne?.points === null || ligne?.points === undefined ? null : Number(ligne.points),
      annotation: (ligne?.annotation as string | null) ?? null,
      correction: correctionDe.get(q.id) ?? null,
    };
  });

  const concours = (e.concours as unknown as { nom: string } | null)?.nom ?? "";
  return {
    passage: {
      id: p.id as string,
      statut: p.statut as string,
      debut: (p.started_at as string | null) ?? null,
      remise: (p.remis_at as string | null) ?? null,
      tempsPasseMinutes: p.temps_passe === null ? null : Math.round(Number(p.temps_passe) / 60),
      noteSur20: p.note_sur_20 === null ? null : Number(p.note_sur_20),
      nbBonnes: Number(p.nb_bonnes ?? 0),
      nbFausses: Number(p.nb_fausses ?? 0),
      nbAbstentions: Number(p.nb_abstentions ?? 0),
    },
    eleve: {
      id: u.id as string,
      prenom: u.prenom as string,
      nom: u.nom as string,
      cohorteId: (u.cohorte_id as string | null) ?? null,
    },
    epreuve: {
      id: e.id as string,
      libelle:
        libelleEpreuveImportee(e.epreuve_id_externe as string) ??
        `${concours} ${matiereAffichee(e.matiere as string)}`.trim(),
      matiere: e.matiere as string,
      sessionId: e.session_cb_id as string,
      session: (e.sessions_cb as unknown as { nom: string } | null)?.nom ?? "",
    },
    questions,
    photos: await photosDeLaCopie(passageId),
  };
}
