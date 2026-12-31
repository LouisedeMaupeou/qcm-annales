import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { libelleEpreuveImportee, matiereAffichee } from "@/lib/epreuves-cb";
import { orauxDuBilan, type SectionOrauxBilan } from "@/lib/oraux-donnees";
import { aujourdhuiParis, decalerSemaine, lundiDe, suiviPourBilan, type SuiviEnClasse } from "@/lib/compte-rendu";
import { fichesDeLEleve } from "@/lib/comptes-rendus";
import {
  grouperChapitresParEpreuve,
  classerChapitres,
  planParMatiere,
  syntheseDuBilan,
  diagnosticParMatiere,
  rangMatiere,
  avisSuggere,
  retoucherColonne,
  retoucherPlan,
  type AvisConcours,
  type Retouches,
  forcesEtAmeliorations,
  pointsDeLEpreuve,
  moyenne,
  niveauEpreuve,
  prioriser,
  rang,
  SEUILS_PAR_DEFAUT,
  type ChapitreClasse,
  type PlanEpreuve,
  type PointAnalyse,
  type Priorite,
  type ReponseAnalysee,
  type SeuilsChapitre,
  type StatsChapitre,
  type TypeErreur,
} from "@/lib/bilan-cb";

/**
 * Assemblage d'un bilan de session (module concours blancs, §5.4).
 *
 * Les chiffres sont recalculés à chaque lecture depuis les passages : rien
 * n'est figé dans `bilans`, qui ne porte que les textes relus et l'état.
 * C'est ce qui garantit qu'une clé corrigée après coup se répercute.
 *
 * La structure rendue suit les modèles Parkours V10 fournis : un tableau à
 * une colonne par épreuve, et en lignes les indicateurs. Les modèles
 * ingénieurs et commerce ne portent pas les mêmes lignes — le détail
 * justes/fausses/sans réponse n'apparaît que côté ingénieurs — mais ils se
 * calculent de la même façon ; c'est l'affichage qui filtre.
 */

export type ColonneBilan = {
  epreuveCbId: string;
  concours: string;
  matiere: string;
  noteSur20: number | null;
  points: number | null;
  pointsMax: number | null;
  tauxBonnesReponses: number | null;
  moyenneGroupe: number | null;
  rang: number | null;
  participants: number;
  /** Questions de l'épreuve : ce qui était attendu de l'élève. */
  nbQuestions: number;
  nbBonnes: number;
  nbFausses: number;
  nbAbstentions: number;
  niveau: string | null;
  /**
   * Forces (au plus quatre, les moins fautives) et points d'amélioration
   * (faux plus de deux fois) de l'épreuve : chapitres, ou domaines en langues.
   */
  forcesPoints: PointAnalyse[];
  ameliorationsPoints: PointAnalyse[];
  /**
   * Chapitres de l'épreuve, classés par la correction.
   *
   * Ils sont calculés, jamais saisis : le §5.4 veut que les chiffres viennent
   * des copies. La responsable ajoute son commentaire à côté, elle ne recopie
   * pas la liste.
   */
  /** Nom de l'épreuve dans la nomenclature, qui relie la colonne aux chapitres. */
  epreuveLibelle: string;
  chapitresForces: ChapitreClasse[];
  chapitresAmeliorer: ChapitreClasse[];
  /** Textes relus par la responsable, vides tant qu'elle n'a rien écrit. */
  forces: string;
  ameliorations: string;
  methode: string;
  conseils: string;
  /** La copie n'a pas été remise : la colonne reste vide, elle ne vaut pas zéro. */
  absent: boolean;
};

export type BilanAssemble = {
  bilanId: string | null;
  statut: "genere" | "en_relecture" | "valide" | "envoye";
  eleve: { id: string; prenom: string; nom: string; email: string; emailParent: string | null };
  cohorte: { nom: string; filiere: "commerce" | "ingenieur" } | null;
  session: string;
  colonnes: ColonneBilan[];
  chapitres: ChapitreClasse[];
  /** Plan de travail : chaque point d'amélioration, illustré par des fautes de la copie. */
  plan: PlanEpreuve[];
  priorites: Priorite[];
  /** §5.5 : section « Oraux blancs », après les résultats des écrits. */
  oraux: SectionOrauxBilan;
  /** Fiches « Au bilan » des comptes rendus de la semaine, retouchées. */
  suiviEnClasse: SuiviEnClasse[];
  enQuelquesMots: string;
  /** Le texte calculé, avant toute réécriture : sert à ne pas figer un texte inchangé. */
  enQuelquesMotsCalcule: string;
  /** Commentaire des professeurs, sous « En quelques mots ». */
  commentaireProfs: string | null;
  /** Avis global choisi par le professeur ; à défaut, la suggestion. */
  avis: AvisConcours | null;
  /** Avis suggéré d'après la moyenne des écrits. */
  avisSuggere: AvisConcours | null;
  /** Avis enregistré par le professeur, s'il en a choisi un. */
  avisChoisi: AvisConcours | null;
  /** Retouches à la main, déjà appliquées aux colonnes et au plan. */
  retouches: Retouches;
  /** Les valeurs calculées, avant retouche : le back-office les montre en regard. */
  calcule: { colonnes: ColonneBilan[]; plan: PlanEpreuve[]; suivi: SuiviEnClasse[] };
  /** Vrai tant qu'une copie de la session n'est pas entièrement corrigée (§5.3). */
  bloqueParCorrection: boolean;
  valideLe: string | null;
  envoyeLe: string | null;
};

async function lireSeuils(): Promise<SeuilsChapitre> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("parametres")
    .select("cle, valeur")
    .in("cle", [
      "seuil_chapitre_maitrise",
      "seuil_chapitre_consolider",
      "erreurs_priorite_chapitre",
    ]);

  const v = new Map((data ?? []).map((p) => [p.cle as string, Number(p.valeur)]));
  return {
    maitrise: v.get("seuil_chapitre_maitrise") ?? SEUILS_PAR_DEFAUT.maitrise,
    consolider: v.get("seuil_chapitre_consolider") ?? SEUILS_PAR_DEFAUT.consolider,
    erreursPriorite:
      v.get("erreurs_priorite_chapitre") ?? SEUILS_PAR_DEFAUT.erreursPriorite,
  };
}

/** Élèves concernés par une session : ceux des cohortes assignées à ses épreuves. */
export async function elevesDeLaSession(sessionCbId: string) {
  const admin = createAdminClient();

  const { data: epreuves } = await admin
    .from("epreuves_cb")
    .select("id")
    .eq("session_cb_id", sessionCbId);
  const epreuveIds = (epreuves ?? []).map((e) => e.id as string);
  if (epreuveIds.length === 0) return [];

  const { data: liens } = await admin
    .from("epreuve_cb_cohortes")
    .select("cohorte_id")
    .in("epreuve_cb_id", epreuveIds);
  const cohorteIds = [...new Set((liens ?? []).map((l) => l.cohorte_id as string))];
  if (cohorteIds.length === 0) return [];

  const { data: eleves } = await admin
    .from("users")
    .select("id, nom, prenom, email, email_parent, cohorte_id, cohortes(nom, filiere)")
    .in("cohorte_id", cohorteIds)
    .order("nom")
    .order("prenom");

  return eleves ?? [];
}

export async function assemblerBilan(
  sessionCbId: string,
  userId: string,
): Promise<BilanAssemble | null> {
  const admin = createAdminClient();
  const seuils = await lireSeuils();

  const [{ data: eleve }, { data: session }, { data: bilan }] = await Promise.all([
    admin
      .from("users")
      .select("id, nom, prenom, email, email_parent, cohorte_id, cohortes(nom, filiere)")
      .eq("id", userId)
      .maybeSingle(),
    admin.from("sessions_cb").select("nom").eq("id", sessionCbId).maybeSingle(),
    admin
      .from("bilans")
      .select("id, statut, en_quelques_mots, commentaire_profs, avis_concours, retouches, analyse_epreuves, priorites, valide_le, envoye_le")
      .eq("session_cb_id", sessionCbId)
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (!eleve || !session) return null;

  const cohorteRow = eleve.cohortes as unknown as {
    nom: string;
    filiere: "commerce" | "ingenieur";
  } | null;

  // --- Épreuves de la session assignées à la cohorte de l'élève ------------
  const { data: epreuves } = await admin
    .from("epreuves_cb")
    .select("id, matiere, epreuve_id_externe, fenetre_fin, concours(nom), epreuve_cb_cohortes(cohorte_id)")
    .eq("session_cb_id", sessionCbId)
    .eq("statut", "publiee")
    .order("epreuve_id_externe");

  const siennes = (epreuves ?? []).filter((e) =>
    ((e.epreuve_cb_cohortes as unknown as { cohorte_id: string }[]) ?? []).some(
      (c) => c.cohorte_id === eleve.cohorte_id,
    ),
  )
    // Maths, puis physique, puis le reste : l'ordre du tableau, des cartes et
    // de l'analyse (tri stable, l'ordre des identifiants reste dans une matière).
    .sort((a, b) => rangMatiere(a.matiere as string) - rangMatiere(b.matiere as string));
  const epreuveIds = siennes.map((e) => e.id as string);

  // --- Tous les passages : les siens, et ceux du groupe pour moyenne et rang
  const { data: passages } = epreuveIds.length
    ? await admin
        .from("passages")
        .select("epreuve_cb_id, user_id, statut, note, note_sur_20, nb_bonnes, nb_fausses, nb_abstentions")
        .in("epreuve_cb_id", epreuveIds)
    : { data: [] };

  const siens = new Map(
    (passages ?? [])
      .filter((p) => p.user_id === userId)
      .map((p) => [p.epreuve_cb_id as string, p]),
  );

  const textes = (bilan?.analyse_epreuves ?? {}) as Record<
    string,
    { forces?: string; ameliorations?: string; methode?: string; conseils?: string }
  >;

  let colonnes: ColonneBilan[] = siennes.map((e) => {
    const id = e.id as string;
    const mien = siens.get(id);

    // §10.2 : moyenne et rang sur les participants Parkours ayant remis.
    const duGroupe = (passages ?? [])
      .filter((p) => p.epreuve_cb_id === id && p.statut !== "en_cours" && p.note_sur_20 !== null)
      .map((p) => Number(p.note_sur_20));

    const note = mien?.note_sur_20 === null || mien === undefined
      ? null
      : Number(mien.note_sur_20);

    const t = textes[id] ?? {};

    return {
      epreuveCbId: id,
      concours: (e.concours as unknown as { nom: string } | null)?.nom ?? "—",
      matiere: matiereAffichee(e.matiere as string),
      noteSur20: note,
      points: mien?.note === null || mien === undefined ? null : Number(mien.note),
      pointsMax: null,
      tauxBonnesReponses:
        mien && mien.nb_bonnes + mien.nb_fausses + mien.nb_abstentions > 0
          ? Math.round(
              (mien.nb_bonnes /
                (mien.nb_bonnes + mien.nb_fausses + mien.nb_abstentions)) *
                100,
            )
          : null,
      moyenneGroupe: moyenne(duGroupe),
      rang: note === null ? null : rang(note, duGroupe),
      participants: duGroupe.length,
      nbQuestions: 0,
      forcesPoints: [],
      ameliorationsPoints: [],
      nbBonnes: mien?.nb_bonnes ?? 0,
      nbFausses: mien?.nb_fausses ?? 0,
      nbAbstentions: mien?.nb_abstentions ?? 0,
      niveau: note === null ? null : niveauEpreuve(note, seuils),
      epreuveLibelle: e.epreuve_id_externe
        ? (libelleEpreuveImportee(e.epreuve_id_externe as string) ??
          (e.epreuve_id_externe as string))
        : "",
      chapitresForces: [],
      chapitresAmeliorer: [],
      forces: t.forces ?? "",
      ameliorations: t.ameliorations ?? "",
      methode: t.methode ?? "",
      conseils: t.conseils ?? "",
      absent: !mien || mien.statut === "en_cours",
    };
  });


  // --- Analyse par chapitre -------------------------------------------------
  const chapitres = await statsParChapitre(userId, epreuveIds);
  const classes = classerChapitres(chapitres, seuils);

  // Chaque colonne reçoit les chapitres de son épreuve : ce que l'élève
  // maîtrise d'un côté, ce qui reste à reprendre de l'autre. Les insuffisants
  // passent devant les « à consolider » — c'est l'ordre de l'urgence.
  for (const groupe of grouperChapitresParEpreuve(classes)) {
    const colonne = colonnes.find((c) => c.epreuveLibelle === groupe.epreuve);
    if (!colonne) continue;
    colonne.chapitresForces = groupe.chapitres.filter((c) => c.niveau === "maitrise");
    colonne.chapitresAmeliorer = [
      ...groupe.chapitres.filter((c) => c.niveau === "insuffisant"),
      ...groupe.chapitres.filter((c) => c.niveau === "a_consolider"),
    ];
  }
  // --- Analyse V11 : points par épreuve, et détail des fautes ---------------
  const { reponses: analysees, volumes } = await reponsesAnalysees(userId, epreuveIds);
  for (const colonne of colonnes) {
    colonne.nbQuestions = volumes.get(colonne.epreuveCbId) ?? 0;
    const siennesIci = analysees.filter((r) => r.epreuveCbId === colonne.epreuveCbId);
    const { forces, ameliorations } = forcesEtAmeliorations(pointsDeLEpreuve(siennesIci));
    colonne.forcesPoints = forces;
    colonne.ameliorationsPoints = ameliorations;
  }
  // Le plan suit le tableau : mêmes intitulés, même ordre. Une section par
  // matière ; une matière composée sur plusieurs concours (ingénieurs) est
  // regroupée par chapitre du programme, une matière d'une seule épreuve
  // (commerce) garde sa section d'épreuve.
  const intitule = new Map(colonnes.map((c) => [c.epreuveCbId, `${c.concours} — ${c.matiere}`]));
  const rangColonne = new Map(colonnes.map((c, i) => [intitule.get(c.epreuveCbId)!, i]));
  const rangSection = (e: PlanEpreuve) =>
    Math.min(...(e.epreuvesSources ?? [e.epreuve]).map((x) => rangColonne.get(x) ?? 99));
  const plan = planParMatiere(
    analysees.map((r) => ({ ...r, epreuve: intitule.get(r.epreuveCbId) ?? r.epreuve })),
    (e) => rangColonne.get(e) ?? 99,
  ).sort((a, b) => rangSection(a) - rangSection(b));

  const prioritesCalculees = prioriser(classes);

  const prioritesEditees = (bilan?.priorites ?? []) as Priorite[];
  const priorites =
    prioritesEditees.length > 0 ? prioritesEditees : prioritesCalculees;

  // Retouches à la main : elles remplacent les valeurs calculées partout où
  // le bilan les montre, « En quelques mots » et l'avis suggéré compris.
  const retouches = ((bilan?.retouches as Retouches | null) ?? {}) as Retouches;
  const colonnesCalculees = colonnes;
  colonnes = colonnes.map((c) => retoucherColonne(c, retouches.colonnes?.[c.epreuveCbId]));
  const planCalcule = plan;
  const planRetouche = retoucherPlan(plan, retouches);

  const composees = colonnes.filter((c) => !c.absent && c.noteSur20 !== null);
  const suggestion = avisSuggere(moyenne(composees.map((c) => c.noteSur20!)));
  const texteCalcule = syntheseDuBilan(
    composees.map((c) => c.noteSur20!),
    diagnosticParMatiere(planRetouche),
    {
      attendues: composees.reduce((t, c) => t + c.nbQuestions, 0),
      vides: composees.reduce((t, c) => t + c.nbAbstentions, 0),
    },
  );

  // §5.3 : pas de bilan tant qu'une copie n'est pas entièrement corrigée.
  const bloqueParCorrection = (passages ?? []).some(
    (p) => p.user_id === userId && p.statut === "remis",
  );

  const suivi = await suiviDuBilan(userId, siennes.map((e) => (e.fenetre_fin as string | null) ?? null), retouches);

  return {
    bilanId: (bilan?.id as string) ?? null,
    statut: (bilan?.statut as BilanAssemble["statut"]) ?? "genere",
    eleve: {
      id: eleve.id as string,
      prenom: eleve.prenom as string,
      nom: eleve.nom as string,
      email: eleve.email as string,
      emailParent: (eleve.email_parent as string | null) ?? null,
    },
    cohorte: cohorteRow,
    session: session.nom as string,
    colonnes,
    oraux: await orauxDuBilan(sessionCbId, userId),
    suiviEnClasse: suivi.retouche,
    chapitres: classes,
    plan: planRetouche,
    priorites,
    enQuelquesMots: (bilan?.en_quelques_mots as string | null) || texteCalcule,
    enQuelquesMotsCalcule: texteCalcule,
    commentaireProfs: (bilan?.commentaire_profs as string | null) ?? null,
    avis: ((bilan?.avis_concours as AvisConcours | null) ?? null) || suggestion,
    avisSuggere: suggestion,
    avisChoisi: (bilan?.avis_concours as AvisConcours | null) ?? null,
    retouches,
    calcule: { colonnes: colonnesCalculees, plan: planCalcule, suivi: suivi.origine },
    bloqueParCorrection,
    valideLe: (bilan?.valide_le as string | null) ?? null,
    envoyeLe: (bilan?.envoye_le as string | null) ?? null,
  };
}

/**
 * Réussite par chapitre, sur l'ensemble des copies de la session.
 *
 * Le chapitre et le travail à réaliser viennent du référentiel, importés avec
 * la question : c'est ce qui permet de proposer une action plutôt qu'un
 * constat (§5.4).
 */
async function statsParChapitre(
  userId: string,
  epreuveIds: string[],
): Promise<StatsChapitre[]> {
  if (epreuveIds.length === 0) return [];
  const admin = createAdminClient();

  const { data: passages } = await admin
    .from("passages")
    .select("id, epreuve_cb_id")
    .eq("user_id", userId)
    .in("epreuve_cb_id", epreuveIds);

  const passageIds = (passages ?? []).map((p) => p.id as string);
  if (passageIds.length === 0) return [];

  const { data: reponses } = await admin
    .from("passage_reponses")
    .select("question_id, statut, questions(chapitre, travail_a_realiser, notions, epreuve_id_externe)")
    .in("passage_id", passageIds)
    .limit(5000);

  const parChapitre = new Map<string, StatsChapitre>();

  for (const r of reponses ?? []) {
    const q = r.questions as unknown as {
      chapitre: string;
      travail_a_realiser: string | null;
      notions: string | null;
      epreuve_id_externe: string | null;
    } | null;
    if (!q?.chapitre) continue;

    // La matière se lit sur l'identifiant d'épreuve : AV-MAT-… → mathématiques.
    const matiere = (q.epreuve_id_externe ?? "").split("-")[1] ?? "";
    // Et l'épreuve entière, telle qu'on la nomme aux familles, pour que le
    // détail par chapitre dise de quelle épreuve chaque chapitre vient.
    const epreuve = q.epreuve_id_externe
      ? (libelleEpreuveImportee(q.epreuve_id_externe) ?? q.epreuve_id_externe)
      : "";

    const cle = `${matiere}|${q.chapitre}`;
    const entree =
      parChapitre.get(cle) ??
      ({
        chapitre: q.chapitre,
        matiere,
        epreuve,
        posees: 0,
        justes: 0,
        fausses: 0,
        abstentions: 0,
        travailARealiser: q.travail_a_realiser,
        notions: q.notions,
      } satisfies StatsChapitre);

    entree.posees += 1;
    if (r.statut === "correcte") entree.justes += 1;
    else if (r.statut === "incorrecte") entree.fausses += 1;
    else if (r.statut === "abstention") entree.abstentions += 1;

    parChapitre.set(cle, entree);
  }

  return [...parChapitre.values()];
}

/**
 * Les réponses de l'élève, chacune avec ce que le référentiel dit de sa
 * question et le retour propre à la proposition cochée — c'est lui qui nomme
 * l'erreur commise.
 *
 * Le numéro est le rang de la question dans l'épreuve, tel que l'élève l'a vu
 * à l'écran et le retrouve dans sa copie corrigée.
 */
async function reponsesAnalysees(
  userId: string,
  epreuveIds: string[],
): Promise<{
  reponses: (ReponseAnalysee & { epreuveCbId: string })[];
  volumes: Map<string, number>;
}> {
  const volumes = new Map<string, number>();
  if (epreuveIds.length === 0) return { reponses: [], volumes };
  const admin = createAdminClient();

  const [{ data: liens }, { data: passages }] = await Promise.all([
    admin
      .from("epreuve_cb_questions")
      .select("epreuve_cb_id, question_id, ordre")
      .in("epreuve_cb_id", epreuveIds)
      .limit(5000),
    admin
      .from("passages")
      .select("id, epreuve_cb_id")
      .eq("user_id", userId)
      .in("epreuve_cb_id", epreuveIds),
  ]);

  // Rang de chaque question dans son épreuve, et volume de l'épreuve.
  const numeros = new Map<string, number>();
  const parEpreuve = new Map<string, { question_id: string; ordre: number }[]>();
  for (const l of liens ?? []) {
    const e = l.epreuve_cb_id as string;
    parEpreuve.set(e, [
      ...(parEpreuve.get(e) ?? []),
      { question_id: l.question_id as string, ordre: Number(l.ordre) },
    ]);
  }
  for (const [e, liste] of parEpreuve) {
    volumes.set(e, liste.length);
    liste
      .sort((a, b) => a.ordre - b.ordre)
      .forEach((l, i) => numeros.set(`${e}#${l.question_id}`, i + 1));
  }

  const epreuveDuPassage = new Map(
    (passages ?? []).map((p) => [p.id as string, p.epreuve_cb_id as string]),
  );
  if (epreuveDuPassage.size === 0) return { reponses: [], volumes };

  const { data: lignes } = await admin
    .from("passage_reponses")
    .select(
      "passage_id, question_id, statut, reponse, questions(chapitre, sous_chapitre, notions, methode, travail_a_realiser, epreuve_id_externe)",
    )
    .in("passage_id", [...epreuveDuPassage.keys()])
    .limit(5000);

  // Le retour des propositions cochées, en une fois.
  const cochees = new Set<string>();
  for (const l of lignes ?? []) {
    const r = (l.reponse ?? {}) as { reponseId?: string; reponseIds?: string[] };
    for (const id of [r.reponseId, ...(r.reponseIds ?? [])]) if (id) cochees.add(id);
  }
  const retours = new Map<string, string | null>();
  const types = new Map<string, TypeErreur>();
  const ids = [...cochees];
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await admin
      .from("reponses_possibles")
      .select("id, retroaction, est_correcte, type_erreur")
      .in("id", ids.slice(i, i + 100));
    for (const p of data ?? []) {
      // Seul le retour d'une proposition fausse décrit une erreur.
      if (!p.est_correcte) {
        retours.set(p.id as string, (p.retroaction as string | null) ?? null);
        if (p.type_erreur) types.set(p.id as string, p.type_erreur as TypeErreur);
      }
    }
  }

  const reponses: (ReponseAnalysee & { epreuveCbId: string })[] = [];
  for (const l of lignes ?? []) {
    const q = l.questions as unknown as {
      chapitre: string | null;
      sous_chapitre: string | null;
      notions: string | null;
      methode: string | null;
      travail_a_realiser: string | null;
      epreuve_id_externe: string | null;
    } | null;
    if (!q?.chapitre) continue;
    const epreuveCbId = epreuveDuPassage.get(l.passage_id as string)!;
    const r = (l.reponse ?? {}) as { reponseId?: string; reponseIds?: string[] };
    const retour =
      [r.reponseId, ...(r.reponseIds ?? [])]
        .map((id) => (id ? retours.get(id) : null))
        .find(Boolean) ?? null;

    reponses.push({
      epreuveCbId,
      epreuve: q.epreuve_id_externe
        ? (libelleEpreuveImportee(q.epreuve_id_externe) ?? q.epreuve_id_externe)
        : "",
      matiere: (q.epreuve_id_externe ?? "").split("-")[1] ?? "",
      numero: numeros.get(`${epreuveCbId}#${l.question_id as string}`) ?? 0,
      domaine: q.chapitre,
      chapitre: q.sous_chapitre,
      notion: q.notions,
      statut: (l.statut as ReponseAnalysee["statut"] | null) ?? "abstention",
      retourReponse: retour,
      typeErreur:
        [r.reponseId, ...(r.reponseIds ?? [])]
          .map((id) => (id ? types.get(id) : undefined))
          .find(Boolean) ?? null,
      methode: q.methode,
      travail: q.travail_a_realiser,
    });
  }
  return { reponses, volumes };
}

/**
 * « Le suivi en classe » : les fiches cochées « Au bilan » dans les comptes
 * rendus publiés des huit semaines qui précèdent la fin de la session (ou
 * aujourd'hui, si aucune fenêtre n'est fixée), la plus récente par matière.
 *
 * La semaine qui suit la fin de la session compte aussi : les professeurs
 * remplissent leurs comptes rendus le week-end et le début de semaine
 * suivants, et la page des comptes rendus les range alors dans la semaine en
 * cours. Sans ce décalage, ces fiches n'apparaissaient jamais au bilan.
 */
async function suiviDuBilan(
  userId: string,
  finsDeFenetre: (string | null)[],
  retouches: Retouches,
): Promise<{ origine: SuiviEnClasse[]; retouche: SuiviEnClasse[] }> {
  const fins = finsDeFenetre.filter((f): f is string => Boolean(f)).sort();
  const derniere = fins.length
    ? new Date(fins[fins.length - 1]).toLocaleDateString("en-CA", { timeZone: "Europe/Paris" })
    : aujourdhuiParis();
  const lundiDeFin = lundiDe(derniere);
  const fiches = await fichesDeLEleve(userId, decalerSemaine(lundiDeFin, -8), decalerSemaine(lundiDeFin, 1));
  return { origine: suiviPourBilan(fiches), retouche: suiviPourBilan(fiches, retouches.suivi ?? {}) };
}
