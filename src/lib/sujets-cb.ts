import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { decoderEpreuveId, libelleEpreuveImportee } from "@/lib/epreuves-cb";
import { matiereAutorisee, type Portee } from "@/lib/equipe";
import { listerEpreuvesImportees, type EpreuveImportee } from "@/lib/epreuves-importees";
import { urlSigneeFigure, urlsSigneesFigures } from "@/lib/images-questions";
import type { QuestionEditable } from "@/lib/modifications-question";

/**
 * Espace « Sujets » du back-office (module concours blancs).
 *
 * Toutes les questions de concours blancs, rangées par session puis par
 * épreuve, lisibles et modifiables comme dans une banque de questions Moodle :
 * la liste, la vue élève, la vue corrigé, et la fiche d'une question.
 *
 * Lecture par la clé de service, après le garde du back-office : la fiche
 * montre la bonne réponse, que la RLS ne sert jamais par l'API publique.
 */

const PAGE = 1000;

export type EpreuveDuSujet = {
  epreuveCbId: string | null;
  epreuveIdExterne: string;
  libelle: string;
  matiere: string;
  nbQuestions: number;
  aVerifier: number;
};

export type SessionDesSujets = {
  id: string;
  nom: string;
  statut: string;
  epreuves: EpreuveDuSujet[];
};

function versEpreuve(
  stats: EpreuveImportee | undefined,
  epreuveIdExterne: string,
  epreuveCbId: string | null,
  matiere: string,
  nbQuestions: number,
): EpreuveDuSujet {
  return {
    epreuveCbId,
    epreuveIdExterne,
    libelle: libelleEpreuveImportee(epreuveIdExterne) ?? epreuveIdExterne,
    matiere,
    // La page d'épreuve liste les questions de la banque : même compte ici.
    nbQuestions: stats?.total ?? nbQuestions,
    aVerifier: stats?.enRelecture ?? 0,
  };
}

/** Les sessions, leurs épreuves, et les sujets importés rangés dans aucune. */
export async function listerSujets(): Promise<{
  sessions: SessionDesSujets[];
  horsSession: EpreuveDuSujet[];
}> {
  const admin = createAdminClient();

  const [{ data: sessions }, { data: epreuves }, importees] = await Promise.all([
    admin.from("sessions_cb").select("id, nom, statut, created_at").order("created_at", { ascending: false }),
    admin.from("epreuves_cb").select("id, session_cb_id, epreuve_id_externe, matiere"),
    listerEpreuvesImportees(),
  ]);

  const liens: { epreuve_cb_id: string }[] = [];
  for (let de = 0; ; de += PAGE) {
    const { data } = await admin
      .from("epreuve_cb_questions")
      .select("epreuve_cb_id")
      .range(de, de + PAGE - 1);
    liens.push(...((data ?? []) as typeof liens));
    if (!data || data.length < PAGE) break;
  }
  const nbParEpreuve = new Map<string, number>();
  for (const l of liens) nbParEpreuve.set(l.epreuve_cb_id, (nbParEpreuve.get(l.epreuve_cb_id) ?? 0) + 1);

  const statsDe = new Map(importees.map((e) => [e.epreuveIdExterne, e]));
  const rangees = new Set<string>();

  const resultat: SessionDesSujets[] = (sessions ?? []).map((s) => ({
    id: s.id as string,
    nom: s.nom as string,
    statut: s.statut as string,
    epreuves: (epreuves ?? [])
      .filter((e) => e.session_cb_id === s.id)
      .map((e) => {
        const externe = e.epreuve_id_externe as string;
        rangees.add(externe);
        return versEpreuve(
          statsDe.get(externe),
          externe,
          e.id as string,
          e.matiere as string,
          nbParEpreuve.get(e.id as string) ?? 0,
        );
      })
      .sort(
        (a, b) =>
          a.matiere.localeCompare(b.matiere, "fr") || a.libelle.localeCompare(b.libelle, "fr"),
      ),
  }));

  const horsSession = importees
    .filter((e) => !rangees.has(e.epreuveIdExterne))
    .map((e) => versEpreuve(e, e.epreuveIdExterne, null, e.matiere, e.total));

  return { sessions: resultat, horsSession };
}

export type QuestionDuSujet = QuestionEditable & {
  id: string;
  type: string;
  blocId: string;
  epreuveIdExterne: string | null;
  ordre: number | null;
  figureUrl: string | null;
  documents: { titre: string | null; url: string | null }[];
  /** Questions qui partagent l'énoncé commun : le modifier les touche toutes. */
  questionsDuBloc: number;
  epreuves: { epreuveCbId: string; session: string; matiere: string; copiesRemises: number }[];
  precedente: string | null;
  suivante: string | null;
  historique: {
    champ: string;
    avant: string | null;
    apres: string | null;
    le: string;
    auteur: string | null;
    copiesRecorrigees: number | null;
  }[];
};

/**
 * Un professeur ne touche qu'aux questions de sa matière. La matière se lit
 * sur les épreuves qui utilisent la question, à défaut sur son identifiant
 * d'épreuve.
 */
export function questionAutorisee(portee: Portee, q: QuestionDuSujet): boolean {
  if (portee.matieres === null) return true;
  const matieres = [
    ...q.epreuves.map((e) => e.matiere),
    ...(q.epreuveIdExterne ? [decoderEpreuveId(q.epreuveIdExterne)?.matiere ?? ""] : []),
  ].filter(Boolean);
  return matieres.some((m) => matiereAutorisee(portee, m));
}

export async function chargerQuestionSujet(id: string): Promise<QuestionDuSujet | null> {
  const admin = createAdminClient();

  const { data: q } = await admin
    .from("questions")
    .select(
      "id, type, bloc_id, epreuve_id_externe, ordre_epreuve, enonce, image_url, chapitre, sous_chapitre, retroaction_ciblee, explication, travail_a_realiser, methode, statut, reponses_possibles(id, texte, est_correcte, ordre, retroaction, type_erreur)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!q) return null;

  const blocId = q.bloc_id as string;
  const epreuveIdExterne = (q.epreuve_id_externe as string | null) ?? null;

  const [
    { data: bloc },
    { count: questionsDuBloc },
    { data: documents },
    { data: liens },
    { data: voisines },
    { data: journal },
  ] = await Promise.all([
    admin.from("blocs").select("enonce_commun").eq("id", blocId).maybeSingle(),
    admin.from("questions").select("id", { count: "exact", head: true }).eq("bloc_id", blocId),
    admin.from("bloc_documents").select("titre, fichier_url").eq("bloc_id", blocId).order("titre"),
    admin
      .from("epreuve_cb_questions")
      .select("epreuve_cb_id, epreuves_cb(matiere, sessions_cb(nom))")
      .eq("question_id", id),
    epreuveIdExterne
      ? admin
          .from("questions")
          .select("id, ordre_epreuve, created_at")
          .eq("epreuve_id_externe", epreuveIdExterne)
      : Promise.resolve({ data: [] as { id: string; ordre_epreuve: number | null; created_at: string }[] }),
    admin
      .from("question_modifications")
      .select("champ, avant, apres, le, copies_recorrigees, users(prenom, nom)")
      .eq("question_id", id)
      .order("le", { ascending: false })
      .limit(60),
  ]);

  const epreuveCbIds = (liens ?? []).map((l) => l.epreuve_cb_id as string);
  const { data: copies } = epreuveCbIds.length
    ? await admin
        .from("passages")
        .select("epreuve_cb_id")
        .in("epreuve_cb_id", epreuveCbIds)
        .in("statut", ["remis", "corrige"])
    : { data: [] as { epreuve_cb_id: string }[] };
  const copiesDe = new Map<string, number>();
  for (const c of copies ?? []) {
    copiesDe.set(c.epreuve_cb_id as string, (copiesDe.get(c.epreuve_cb_id as string) ?? 0) + 1);
  }

  const signees = await urlsSigneesFigures(
    (documents ?? []).map((d) => d.fichier_url as string),
  );

  const ordonnees = [...(voisines ?? [])].sort(
    (a, b) =>
      (a.ordre_epreuve === null ? Number.MAX_SAFE_INTEGER : Number(a.ordre_epreuve)) -
        (b.ordre_epreuve === null ? Number.MAX_SAFE_INTEGER : Number(b.ordre_epreuve)) ||
      String(a.created_at).localeCompare(String(b.created_at)),
  );
  const rang = ordonnees.findIndex((v) => v.id === id);

  const propositions = [
    ...((q.reponses_possibles ?? []) as {
      id: string;
      texte: string;
      est_correcte: boolean;
      ordre: number;
      retroaction: string | null;
      type_erreur: string | null;
    }[]),
  ]
    .sort((a, b) => a.ordre - b.ordre)
    .map((p) => ({
      id: p.id,
      texte: p.texte,
      correcte: p.est_correcte,
      retroaction: p.retroaction,
      typeErreur: p.type_erreur ?? null,
    }));

  return {
    id: q.id as string,
    type: q.type as string,
    blocId,
    epreuveIdExterne,
    ordre: q.ordre_epreuve === null ? null : Number(q.ordre_epreuve),
    enonce: (q.enonce as string) ?? "",
    enonceCommun: (bloc?.enonce_commun as string | null) ?? null,
    chapitre: (q.chapitre as string) ?? "",
    sousChapitre: (q.sous_chapitre as string | null) ?? null,
    // Même règle que la copie corrigée de l'élève (reprise-cb.ts).
    correction: ((q.retroaction_ciblee ?? q.explication) as string | null) ?? null,
    aReprendre: (q.travail_a_realiser as string | null) ?? null,
    methode: (q.methode as string | null) ?? null,
    statut: q.statut as string,
    imageUrl: (q.image_url as string | null) ?? null,
    figureUrl: await urlSigneeFigure(q.image_url as string | null),
    propositions,
    documents: (documents ?? []).map((d) => ({
      titre: (d.titre as string | null) ?? null,
      url: signees.get(d.fichier_url as string) ?? null,
    })),
    questionsDuBloc: questionsDuBloc ?? 1,
    epreuves: (liens ?? []).map((l) => {
      const e = l.epreuves_cb as unknown as { matiere: string; sessions_cb: { nom: string } | null } | null;
      return {
        epreuveCbId: l.epreuve_cb_id as string,
        session: e?.sessions_cb?.nom ?? "—",
        matiere: e?.matiere ?? "—",
        copiesRemises: copiesDe.get(l.epreuve_cb_id as string) ?? 0,
      };
    }),
    precedente: rang > 0 ? (ordonnees[rang - 1].id as string) : null,
    suivante: rang >= 0 && rang < ordonnees.length - 1 ? (ordonnees[rang + 1].id as string) : null,
    historique: (journal ?? []).map((j) => {
      const auteur = j.users as unknown as { prenom: string; nom: string } | null;
      return {
        champ: j.champ as string,
        avant: (j.avant as string | null) ?? null,
        apres: (j.apres as string | null) ?? null,
        le: j.le as string,
        auteur: auteur ? `${auteur.prenom} ${auteur.nom}` : null,
        copiesRecorrigees: (j.copies_recorrigees as number | null) ?? null,
      };
    }),
  };
}
