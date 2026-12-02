/**
 * Calculs du bilan de session (module concours blancs, §5.4).
 *
 * Module pur : rangs, moyennes, classement des chapitres, priorités. Comme la
 * correction, ce sont des chiffres qui partent chez des parents — ils doivent
 * se vérifier sans base de données.
 *
 * Les libellés sont ceux des modèles Parkours V10 fournis : « Bonne maîtrise
 * de l'épreuve », « En cours d'acquisition, entraînement nécessaire ». Ils ne
 * sont pas décoratifs, ils figurent tels quels sur le document envoyé.
 */

export type SeuilsChapitre = {
  /** ≥ ce taux : maîtrisé. Défaut 75 %. */
  maitrise: number;
  /** ≥ ce taux : à consolider. En dessous : insuffisant. Défaut 40 %. */
  consolider: number;
  /** Erreurs minimales pour entrer dans le top 3 des priorités. Défaut 4. */
  erreursPriorite: number;
};

export const SEUILS_PAR_DEFAUT: SeuilsChapitre = {
  maitrise: 75,
  consolider: 40,
  erreursPriorite: 4,
};

export type NiveauChapitre = "maitrise" | "a_consolider" | "insuffisant";

export const LIBELLE_CHAPITRE: Record<NiveauChapitre, string> = {
  maitrise: "Maîtrisé",
  a_consolider: "À consolider",
  insuffisant: "Insuffisant",
};

/** §5.4 : seuils validés — ≥ 75 % / 40-74 % / < 40 % de réussite. */
export function classerChapitre(
  tauxReussite: number,
  seuils: SeuilsChapitre = SEUILS_PAR_DEFAUT,
): NiveauChapitre {
  if (tauxReussite >= seuils.maitrise) return "maitrise";
  if (tauxReussite >= seuils.consolider) return "a_consolider";
  return "insuffisant";
}

/**
 * Niveau de maîtrise d'une épreuve, dans les termes du modèle V10.
 *
 * Les mêmes seuils que les chapitres, appliqués à la note sur 20 : un élève à
 * 15/20 est à 75 % de réussite. Garder un seul jeu de seuils évite qu'un
 * chapitre soit « maîtrisé » dans une épreuve déclarée « à travailler ».
 */
export function niveauEpreuve(
  noteSur20: number,
  seuils: SeuilsChapitre = SEUILS_PAR_DEFAUT,
): string {
  const taux = (noteSur20 / 20) * 100;
  switch (classerChapitre(taux, seuils)) {
    case "maitrise":
      return "Bonne maîtrise de l'épreuve";
    case "a_consolider":
      return "En cours d'acquisition, entraînement nécessaire";
    default:
      return "Acquisition à construire, reprise des bases nécessaire";
  }
}

/**
 * Rang d'une note parmi celles du groupe, en classement « olympique » : deux
 * ex æquo partagent le même rang, le suivant est décalé d'autant.
 *
 * Le périmètre est celui du §10.2 : les participants Parkours de la session,
 * c'est-à-dire les élèves des cohortes assignées ayant remis.
 */
export function rang(noteEleve: number, notesDuGroupe: number[]): number {
  return notesDuGroupe.filter((n) => n > noteEleve).length + 1;
}

export function moyenne(notes: number[]): number | null {
  if (notes.length === 0) return null;
  return Math.round((notes.reduce((s, n) => s + n, 0) / notes.length) * 100) / 100;
}

// ---------------------------------------------------------------------------
// Analyse par chapitre
// ---------------------------------------------------------------------------

export type StatsChapitre = {
  chapitre: string;
  matiere: string;
  /**
   * Épreuve d'où viennent ces questions, telle qu'on la nomme aux familles.
   *
   * Un même chapitre — « Grammaire », « Lecture de dossier » — peut être
   * travaillé par deux épreuves ; sans elle, le détail par chapitre mêlait
   * des matières sans le dire.
   */
  epreuve: string;
  /** Questions du chapitre réellement traitées par l'élève, abstentions comprises. */
  posees: number;
  justes: number;
  fausses: number;
  abstentions: number;
  /** Action ciblée, reprise de la colonne « Travail à réaliser » du référentiel. */
  travailARealiser: string | null;
  notions: string | null;
};

export type ChapitreClasse = StatsChapitre & {
  tauxReussite: number;
  niveau: NiveauChapitre;
};

export function classerChapitres(
  stats: StatsChapitre[],
  seuils: SeuilsChapitre = SEUILS_PAR_DEFAUT,
): ChapitreClasse[] {
  return stats
    .map((s) => {
      // Une abstention n'est pas une erreur de compréhension, mais elle n'est
      // pas une réussite non plus : elle reste au dénominateur. Un élève qui
      // ne traite rien n'est pas « maîtrisé » par défaut.
      const taux = s.posees > 0 ? Math.round((s.justes / s.posees) * 100) : 0;
      return { ...s, tauxReussite: taux, niveau: classerChapitre(taux, seuils) };
    })
    .sort((a, b) => a.tauxReussite - b.tauxReussite || a.chapitre.localeCompare(b.chapitre));
}

export type Priorite = {
  chapitre: string;
  matiere: string;
  erreurs: number;
  tauxReussite: number;
  action: string;
};

/**
 * Les matières que la prépa veut voir travaillées d'abord.
 *
 * Maths et français portent le plus de coefficients et se rattrapent le mieux
 * par un travail de fond : la prépa demande qu'elles passent devant. Une
 * matière se reconnaît à son code d'épreuve — MAT, FR — ou à son intitulé,
 * selon ce que la statistique porte.
 */
const MATIERES_PRIORITAIRES = /^(MAT|FR)$|MATH|FRAN[CÇ]AIS/i;

function estPrioritaire(c: { matiere: string; epreuve?: string }): boolean {
  return (
    MATIERES_PRIORITAIRES.test(c.matiere.trim()) ||
    MATIERES_PRIORITAIRES.test(c.epreuve ?? "")
  );
}

/**
 * « À travailler en priorité » : le tiers le moins réussi, en maths et en
 * français.
 *
 * La règle précédente retenait les trois chapitres les plus ratés, toutes
 * matières confondues : un élève pouvait n'y voir que de l'anglais, alors que
 * ce sont les maths et le français qui le feront admettre. On raisonne donc
 * matière par matière, et sur une part plutôt qu'un nombre fixe — trois
 * chapitres sur six, ce n'est pas la même chose que trois sur trente.
 *
 * Un chapitre entièrement réussi n'y figure jamais, même s'il tombe dans le
 * tiers de queue d'un élève excellent : on ne demande pas de retravailler ce
 * qui est juste. On ne s'arrête pas au nombre d'erreurs, en revanche — un
 * élève qui s'abstient sur tout un chapitre n'en fait aucune, et c'est
 * pourtant là qu'il a le plus à reprendre.
 */
export function prioriser(chapitres: ChapitreClasse[]): Priorite[] {
  const parMatiere = new Map<string, ChapitreClasse[]>();
  for (const c of chapitres.filter(estPrioritaire)) {
    const cle = c.epreuve?.trim() || c.matiere;
    if (!parMatiere.has(cle)) parMatiere.set(cle, []);
    parMatiere.get(cle)!.push(c);
  }

  const retenus: ChapitreClasse[] = [];
  for (const liste of parMatiere.values()) {
    const classes = [...liste].sort(
      (a, b) => a.tauxReussite - b.tauxReussite || b.fausses - a.fausses,
    );
    const combien = Math.max(1, Math.ceil(classes.length / 3));
    retenus.push(...classes.slice(0, combien).filter((c) => c.justes < c.posees));
  }

  return retenus
    .sort((a, b) => a.tauxReussite - b.tauxReussite || b.fausses - a.fausses)
    .map((c) => ({
      chapitre: c.chapitre,
      matiere: c.matiere,
      erreurs: c.fausses,
      tauxReussite: c.tauxReussite,
      action:
        c.travailARealiser?.trim() ||
        `Reprendre « ${c.chapitre} » et refaire les questions manquées.`,
    }));
}

// ---------------------------------------------------------------------------
// Avis « prêt pour le concours »
// ---------------------------------------------------------------------------

/**
 * Avis global « prêt pour le concours », choisi par le professeur. La
 * plateforme le suggère d'après la moyenne des écrits ; le choix du
 * professeur, s'il existe, l'emporte (retour de la responsable, 30/11/2026).
 */
export type AvisConcours = "pret" | "presque_pret" | "pas_encore_pret";

export const LIBELLE_AVIS: Record<AvisConcours, string> = {
  pret: "Prêt pour le concours",
  presque_pret: "Presque prêt",
  pas_encore_pret: "Pas encore prêt",
};

/** Seuils de la suggestion, sur la moyenne des épreuves composées. */
export const SEUIL_PRET = 12;
export const SEUIL_PRESQUE_PRET = 8;

export function avisSuggere(moyenneSur20: number | null): AvisConcours | null {
  if (moyenneSur20 === null) return null;
  if (moyenneSur20 >= SEUIL_PRET) return "pret";
  if (moyenneSur20 >= SEUIL_PRESQUE_PRET) return "presque_pret";
  return "pas_encore_pret";
}

/** « Mathématiques (générale) » → « Mathématiques » : la parenthèse ne dit rien aux familles. */
const matiereLisible = (matiere: string) => matiere.replace(/\s*\([^)]*\)/g, "").trim();

/**
 * Regroupe le détail par chapitre sous son épreuve.
 *
 * Un même intitulé de chapitre peut venir de deux épreuves — « Grammaire »
 * existe en français comme en allemand — et la table les mêlait sans le dire,
 * si bien qu'un parent y lisait deux lignes contradictoires sur ce qu'il
 * croyait être la même matière.
 *
 * L'ordre des chapitres est conservé à l'intérieur d'un groupe : le plus
 * faible taux de réussite d'abord, qui est l'ordre utile.
 */
export function grouperChapitresParEpreuve(
  chapitres: ChapitreClasse[],
): { epreuve: string; chapitres: ChapitreClasse[] }[] {
  const groupes = new Map<string, ChapitreClasse[]>();

  for (const c of chapitres) {
    const cle = c.epreuve?.trim() || "Autres";
    if (!groupes.has(cle)) groupes.set(cle, []);
    groupes.get(cle)!.push(c);
  }

  return [...groupes.entries()]
    .map(([epreuve, liste]) => ({ epreuve, chapitres: liste }))
    .sort((a, b) => a.epreuve.localeCompare(b.epreuve, "fr"));
}

// ---------------------------------------------------------------------------
// Analyse V11 : domaine › chapitre › notion › erreur › amélioration
// ---------------------------------------------------------------------------
//
// Retours de la responsable des prépas sur les bilans de Noël 2026. Le
// tableau doit dire, épreuve par épreuve, ce qui est acquis et ce qui ne l'est
// pas ; la suite du bilan devient un plan de travail, qui nomme pour chaque
// faute la notion, l'erreur commise et comment ne plus la refaire.
//
// La hiérarchie est celle du référentiel SÉSAME :
//   domaine  = « Chapitre / compétence » (colonne `questions.chapitre`)
//   chapitre = « Notion commune »        (colonne `questions.sous_chapitre`)
//   notion   = « Sous-notion précise »   (colonne `questions.notions`)

/** Une réponse de copie, avec ce que le référentiel dit de la question. */
export type ReponseAnalysee = {
  /** Épreuve telle qu'on la nomme aux familles. */
  epreuve: string;
  /** Code matière de l'identifiant d'épreuve : FR, ANG, MAT, DE… */
  matiere: string;
  /** Numéro de la question dans l'épreuve. */
  numero: number;
  domaine: string;
  chapitre: string | null;
  notion: string | null;
  statut: "correcte" | "incorrecte" | "abstention" | "a_corriger";
  /** Retour propre à la proposition cochée, quand elle est fausse. */
  retourReponse: string | null;
  /** Type de l'erreur que révèle la proposition cochée, quand il est connu. */
  typeErreur?: TypeErreur | null;
  methode: string | null;
  travail: string | null;
};

/** Un point du tableau : un chapitre, ou un domaine entier en langues. */
export type PointAnalyse = {
  libelle: string;
  domaine: string;
  posees: number;
  justes: number;
  fausses: number;
  abstentions: number;
};

/** « Faux plus de 2 fois » : le seuil des points d'amélioration. */
export const SEUIL_AMELIORATION = 2;
/** Au plus quatre forces par épreuve. */
export const FORCES_MAX = 4;
/**
 * En dessous de trois questions, un thème ne permet pas de conclure : une
 * réponse juste sur une seule question ne fait pas un acquis. Mesuré sur les
 * épreuves de Noël 2026 : dix chapitres de maths sur onze n'ont qu'une ou
 * deux questions, quand presque tous les thèmes de langues en ont trois ou
 * plus.
 */
export const QUESTIONS_MIN_THEME = 3;
/** Acquis : au moins trois réussites, et au moins 75 % du thème. */
export const REUSSITES_MIN_ACQUIS = 3;
export const TAUX_MIN_ACQUIS = 75;

/**
 * Les épreuves de langue s'analysent par domaine, pas par chapitre.
 *
 * Leurs questions de grammaire portent sur des notions bien plus nombreuses
 * et diverses que les chapitres du programme : découpées, elles dépassent
 * rarement le seuil une à une, alors que l'élève en accumule dix. Par domaine
 * — Grammaire, Lexique, Compréhension, Civilisation —, « Grammaire » apparaît
 * dès trois fautes toutes notions confondues, et chaque type de question
 * montre son nombre de fautes.
 */
const LANGUES = /^(FR|FRA|ANG|EN|DE|ALL|ES|ESP|IT|LV\d?)$/i;
export const estLangue = (matiere: string) => LANGUES.test(matiere.trim());

function unite(r: ReponseAnalysee): { cle: string; libelle: string } {
  if (estLangue(r.matiere) || !r.chapitre) return { cle: r.domaine, libelle: r.domaine };
  return { cle: `${r.domaine}›${r.chapitre}`, libelle: r.chapitre };
}

/** Compte les réponses d'une épreuve par point (chapitre, ou domaine en langues). */
export function pointsDeLEpreuve(reponses: ReponseAnalysee[]): PointAnalyse[] {
  const points = new Map<string, PointAnalyse>();
  for (const r of reponses) {
    if (r.statut === "a_corriger") continue;
    const { cle, libelle } = unite(r);
    const p =
      points.get(cle) ??
      ({ libelle, domaine: r.domaine, posees: 0, justes: 0, fausses: 0, abstentions: 0 } satisfies PointAnalyse);
    p.posees += 1;
    if (r.statut === "correcte") p.justes += 1;
    else if (r.statut === "incorrecte") p.fausses += 1;
    else p.abstentions += 1;
    points.set(cle, p);
  }
  return [...points.values()];
}

/**
 * Forces et points d'amélioration d'une épreuve.
 *
 * Seuls les thèmes d'au moins trois questions sont classés : en dessous, on
 * ne conclut ni dans un sens ni dans l'autre (les fautes restent dans la
 * copie corrigée).
 *
 * Amélioration : faux plus de deux fois, le plus fautif d'abord.
 * Acquis : au moins trois réussites et 75 % du thème ; au plus quatre, les
 * moins fautifs d'abord — à fautes égales, le plus de réussites.
 */
export function forcesEtAmeliorations(points: PointAnalyse[]): {
  forces: PointAnalyse[];
  ameliorations: PointAnalyse[];
} {
  const classables = points.filter((p) => p.posees >= QUESTIONS_MIN_THEME);
  const ameliorations = classables
    .filter((p) => p.fausses > SEUIL_AMELIORATION)
    .sort((a, b) => b.fausses - a.fausses || a.libelle.localeCompare(b.libelle, "fr"));
  const forces = classables
    .filter(
      (p) =>
        p.justes >= REUSSITES_MIN_ACQUIS &&
        (p.justes / p.posees) * 100 >= TAUX_MIN_ACQUIS &&
        p.fausses <= SEUIL_AMELIORATION,
    )
    .sort(
      (a, b) =>
        a.fausses - b.fausses || b.justes - a.justes || a.libelle.localeCompare(b.libelle, "fr"),
    )
    .slice(0, FORCES_MAX);
  return { forces, ameliorations };
}

/**
 * L'erreur commise, sans son habillage.
 *
 * Le retour du référentiel s'écrit « À corriger — <l'erreur>. Méthode de
 * vérification : <…> » ou « Réponse non retenue — <l'erreur>. Règle à
 * appliquer : <…> ». Le bilan affiche la méthode à part : on n'en garde ici
 * que l'erreur elle-même.
 */
export function erreurCommise(retour: string | null): string | null {
  if (!retour?.trim()) return null;
  let texte = retour.trim();
  const tiret = texte.indexOf(" — ");
  if (tiret >= 0 && tiret < 40) texte = texte.slice(tiret + 3);
  texte = texte.split(/\s*(?:Méthode de vérification|Règle à appliquer)\s*:/i)[0].trim();
  return texte || null;
}

export type FauteDetaillee = {
  numero: number;
  /**
   * Concours de la faute, quand le plan regroupe plusieurs épreuves d'une
   * matière : « Avenir, question 12 ». Nul dans un plan d'une seule épreuve.
   */
  source?: string | null;
  /** Chapitre de la faute, quand le point regroupe tout un domaine (langues). */
  chapitre: string | null;
  notion: string | null;
  erreur: string | null;
  amelioration: string | null;
  methode: string | null;
  /**
   * Question laissée sans réponse : elle compte comme une faute dans le plan
   * et vient après les réponses fausses (retour de la responsable). Pas
   * d'erreur commise à expliquer, seulement quoi reprendre et la méthode.
   */
  sansReponse?: boolean;
};

/** Ce que révèle une mauvaise proposition (analyse des fautes du bilan). */
export type TypeErreur = "cours" | "methode" | "calcul" | "lecture";

export const LIBELLE_TYPE_ERREUR: Record<TypeErreur, string> = {
  cours: "cours",
  methode: "méthode",
  calcul: "calcul ou inattention",
  lecture: "lecture de l’énoncé",
};

/** « relèvent du cours », « relèvent de la méthode »… */
export const RELEVE_DE: Record<TypeErreur, string> = {
  cours: "du cours",
  methode: "de la méthode",
  calcul: "du calcul ou de l’inattention",
  lecture: "de la lecture de l’énoncé",
};

export type Tendance = { type: TypeErreur; nombre: number; total: number };

/**
 * Le type de faute qui domine un chapitre, s'il domine nettement : au moins
 * six fautes typées, dont plus de 60 % du même type. Sinon rien — sur un QCM
 * on voit la réponse cochée, pas son pourquoi, et un classement sur quelques
 * fautes serait du bruit (retour de la responsable des prépas, 02/12/2026).
 */
export function tendanceDesFautes(types: (TypeErreur | null | undefined)[]): Tendance | null {
  const connus = types.filter((t): t is TypeErreur => Boolean(t));
  if (connus.length < 6) return null;
  const compte = new Map<TypeErreur, number>();
  for (const t of connus) compte.set(t, (compte.get(t) ?? 0) + 1);
  const [type, nombre] = [...compte.entries()].sort((a, b) => b[1] - a[1])[0];
  return nombre / connus.length > 0.6 ? { type, nombre, total: connus.length } : null;
}

/** Un point d'amélioration du tableau, et ce qu'il faut en retenir. */
export type PointDuPlan = {
  libelle: string;
  domaine: string;
  /** Réponses fausses et questions sans réponse confondues. */
  fautes: number;
  /** Dont questions laissées sans réponse. */
  sansReponse?: number;
  /** Plan par matière : gravité du chapitre et concours où sont les fautes. */
  precision?: string | null;
  /** Commentaire ajouté à la main par le professeur. */
  commentaire?: string | null;
  /** Questions posées sur ce chapitre : avec les fautes, le taux de réussite. */
  posees?: number;
  /** Les notions précises où sont les fautes, les plus fréquentes d'abord. */
  notions?: string[];
  /** Ce qu'il faut reprendre, tel que les questions fautives le disent le plus souvent. */
  aReprendre?: string | null;
  /** Le type de faute dominant, seulement s'il domine nettement. */
  tendance?: Tendance | null;
  /** Au plus `FAUTES_DETAILLEES_MAX`, de chapitres et de notions différents d'abord. */
  detail: FauteDetaillee[];
  /** Fautes non détaillées ici, à retrouver dans la copie corrigée. */
  autres: number;
  /**
   * Toutes les fautes du point, exemples compris : l'écran les déplie à la
   * demande. Aucune faute ne doit disparaître du bilan, même quand le plan
   * n'en montre que deux.
   */
  toutes: FauteDetaillee[];
};

export type PlanEpreuve = {
  epreuve: string;
  /** Plan par matière : les épreuves regroupées, pour ranger la section. */
  epreuvesSources?: string[];
  /** Commentaire ajouté à la main en tête de section. */
  commentaire?: string | null;
  /**
   * `a_reprendre` : les points faux plus de deux fois. `a_surveiller` : aucun
   * ne l'est, mais l'épreuve a des fautes — ses thèmes fautifs les plus
   * fréquents, pour que chaque épreuve ait son analyse.
   */
  nature: "a_reprendre" | "a_surveiller";
  /** Les `POINTS_DU_PLAN_MAX` points les plus fautifs, illustrés. */
  points: PointDuPlan[];
  /** Les points suivants, moins fautifs. */
  autresPoints: PointDuPlan[];
  posees: number;
  justes: number;
  fausses: number;
  abstentions: number;
};

/** À partir d'une question sur quatre laissée sans réponse, le plan le signale. */
export const PART_SANS_REPONSE_SIGNALEE = 0.25;

/** Le plan s'en tient aux trois points les plus fautifs de chaque épreuve. */
export const POINTS_DU_PLAN_MAX = 3;

/**
 * Deux fautes détaillées par point : au-delà, le bilan devient un catalogue
 * — vingt pages pour un élève en difficulté, que personne ne lit. La copie
 * corrigée, consultable en ligne, porte toutes les autres.
 */
export const FAUTES_DETAILLEES_MAX = 2;

/**
 * La suite du bilan : un plan de travail, une section par épreuve composée.
 *
 * Il reprend, épreuve par épreuve, les points d'amélioration du tableau
 * (faux plus de deux fois), le plus fautif d'abord. Chacun est illustré par
 * des fautes de la copie : la notion, l'erreur commise, ce qu'il faut
 * reprendre et la méthode. Une abstention n'a pas d'erreur à expliquer : elle
 * compte dans le tableau, pas ici.
 */
export function planDeTravail(reponses: ReponseAnalysee[]): PlanEpreuve[] {
  const parEpreuve = new Map<string, ReponseAnalysee[]>();
  for (const r of reponses) {
    parEpreuve.set(r.epreuve, [...(parEpreuve.get(r.epreuve) ?? []), r]);
  }

  const plans: PlanEpreuve[] = [];
  for (const [epreuve, siennes] of parEpreuve) {
    // Une question sans réponse compte comme une faute dans le plan.
    const tousLesPoints = pointsDeLEpreuve(siennes).map((p) => ({
      ...p,
      fausses: p.fausses + p.abstentions,
    }));
    const { ameliorations } = forcesEtAmeliorations(tousLesPoints);
    // Sans point faux plus de deux fois, l'épreuve garde son analyse : ses
    // thèmes fautifs, le plus fautif d'abord, quelle que soit leur taille.
    const nature = ameliorations.length > 0 ? "a_reprendre" : "a_surveiller";
    const retenus =
      ameliorations.length > 0
        ? ameliorations
        : tousLesPoints
            .filter((p) => p.fausses > 0)
            .sort((a, b) => b.fausses - a.fausses || a.libelle.localeCompare(b.libelle, "fr"));

    const points = retenus.map((p) => {
      // Les réponses fausses d'abord, puis les questions sans réponse.
      const duPoint = (statut: ReponseAnalysee["statut"]) =>
        siennes
          .filter((r) => r.statut === statut && unite(r).libelle === p.libelle && r.domaine === p.domaine)
          .sort((a, b) => a.numero - b.numero);
      const fautes = [...duPoint("incorrecte"), ...duPoint("abstention")];

      // Varier les exemples : un chapitre, puis une notion, pas encore vus.
      const retenues: ReponseAnalysee[] = [];
      const chapitresVus = new Set<string>();
      const notionsVues = new Set<string>();
      const passes: ((f: ReponseAnalysee) => boolean)[] = [
        (f) => !chapitresVus.has(f.chapitre ?? "") && !notionsVues.has(f.notion ?? `#${f.numero}`),
        (f) => !notionsVues.has(f.notion ?? `#${f.numero}`),
        () => true,
      ];
      for (const accepte of passes) {
        for (const f of fautes) {
          if (retenues.length >= FAUTES_DETAILLEES_MAX) break;
          if (retenues.includes(f) || !accepte(f)) continue;
          retenues.push(f);
          chapitresVus.add(f.chapitre ?? "");
          notionsVues.add(f.notion ?? `#${f.numero}`);
        }
      }

      const regroupe = estLangue(siennes[0]?.matiere ?? "");
      const detailler = (f: ReponseAnalysee): FauteDetaillee => ({
        numero: f.numero,
        chapitre: regroupe ? f.chapitre : null,
        notion: f.notion,
        erreur: f.statut === "abstention" ? null : erreurCommise(f.retourReponse),
        amelioration: f.travail,
        methode: f.methode,
        sansReponse: f.statut === "abstention",
      });
      return {
        libelle: p.libelle,
        domaine: p.domaine,
        fautes: p.fausses,
        sansReponse: fautes.filter((f) => f.statut === "abstention").length,
        detail: fautes.filter((f) => retenues.includes(f)).map(detailler),
        autres: fautes.length - retenues.length,
        toutes: fautes.map(detailler),
      };
    });
    const compte = (statut: ReponseAnalysee["statut"]) =>
      siennes.filter((r) => r.statut === statut).length;
    plans.push({
      epreuve,
      nature,
      points: points.slice(0, POINTS_DU_PLAN_MAX),
      autresPoints: points.slice(POINTS_DU_PLAN_MAX),
      posees: siennes.length,
      justes: compte("correcte"),
      fausses: compte("incorrecte"),
      abstentions: compte("abstention"),
    });
  }
  return plans;
}

/**
 * Ce que le plan dit d'une épreuve, en plus de ses points : aucune faute,
 * épreuve non traitée, ou beaucoup de questions laissées sans réponse.
 *
 * Calculé ici, une fois, pour que l'écran et le PDF disent la même chose.
 */
export function constatsEpreuve(e: PlanEpreuve): string[] {
  const constats: string[] = [];
  if (e.justes === 0 && e.fausses === 0 && e.abstentions > 0) {
    constats.push(
      `Épreuve non traitée : aucune réponse sur les ${e.posees} questions. Refais-la en ligne, ` +
        `sans limite de temps, avec le corrigé à la fin.`,
    );
    return constats;
  }
  const beaucoupSansReponse =
    e.posees > 0 && e.abstentions / e.posees >= PART_SANS_REPONSE_SIGNALEE;
  const sansReponse =
    `${e.abstentions} questions sur ${e.posees} sont restées sans réponse : refaire l'épreuve ` +
    `en ligne permet de travailler le rythme et de voir le corrigé de chacune.`;

  if (e.fausses === 0) {
    // « Aucune faute » seul tromperait quand l'élève n'a presque rien traité.
    constats.push(
      beaucoupSansReponse
        ? `Aucune faute parmi tes réponses, mais ${sansReponse}`
        : e.abstentions > 0
          ? `Aucune faute sur cette épreuve ; ${e.abstentions} question${e.abstentions > 1 ? "s" : ""} sans réponse.`
          : "Aucune faute sur cette épreuve.",
    );
    return constats;
  }
  if (e.nature === "a_surveiller") {
    constats.push(
      "Aucun point n'est faux plus de deux fois. Voici tes fautes, à surveiller pour ne pas les refaire.",
    );
  }
  if (beaucoupSansReponse) constats.push(sansReponse.charAt(0).toUpperCase() + sansReponse.slice(1));
  return constats;
}

// ---------------------------------------------------------------------------
// Plan de travail par matière (retour de test de Noël 2026, ingénieurs)
// ---------------------------------------------------------------------------

/**
 * Les chapitres du programme de terminale, et leur gravité, pour le plan de
 * travail par matière du bilan (retour de test de Noël 2026, ingénieurs).
 *
 * Chaque concours nomme ses chapitres à sa façon : « Mouvement circulaire »
 * (Avenir), « Dynamique » ou « Chute de bouée » (Puissance Alpha),
 * « Mouvement parabolique » (GEIPI) sont un seul chapitre de terminale, la
 * mécanique de Newton. Le plan les regroupe, tous concours confondus, pour
 * montrer à l'élève où il perd vraiment des points.
 *
 * Gravité, validée avec la responsable le 30/11/2026 :
 * - socle (×3) : ce qui sert partout — une faute de calcul ou de grammaire se
 *   paie dans tous les chapitres ;
 * - cœur (×2) : les chapitres qui font l'essentiel des sujets ;
 * - complément (×1) : moins présent, ou réservé à une option.
 * Un libellé inconnu reste un chapitre à part, compté « cœur ».

 */

export type Gravite = "socle" | "coeur" | "complement";

export const POIDS_GRAVITE: Record<Gravite, number> = { socle: 3, coeur: 2, complement: 1 };

export const LIBELLE_GRAVITE: Record<Gravite, string> = {
  socle: "Socle",
  coeur: "Cœur de terminale",
  complement: "Complément",
};

/** Code matière de l'identifiant d'épreuve → nom de la matière. */
const MATIERES: Record<string, string> = {
  MAT: "Mathématiques",
  PHY: "Physique-Chimie",
  ANG: "Anglais",
};

export function nomMatiere(code: string): string {
  return MATIERES[code.trim().toUpperCase()] ?? code;
}

export type Chapitre = { libelle: string; gravite: Gravite; alias: string[] };

export const PROGRAMME: Record<string, Chapitre[]> = {
  MAT: [
    { libelle: "Calcul et équations", gravite: "socle", alias: ["Calcul", "Calcul algébrique", "Équations", "Puissances", "Valeur absolue et racines", "Systèmes"] },
    { libelle: "Suites", gravite: "coeur", alias: ["Suites"] },
    { libelle: "Limites", gravite: "coeur", alias: ["Limites"] },
    { libelle: "Dérivation et convexité", gravite: "coeur", alias: ["Dérivation", "Convexité", "Lecture graphique"] },
    { libelle: "Fonctions exp et ln", gravite: "coeur", alias: ["Fonctions", "Exponentielle", "Logarithme", "Exponentielle et inéquations"] },
    { libelle: "Probabilités et dénombrement", gravite: "coeur", alias: ["Probabilités", "Dénombrement"] },
    { libelle: "Complexes (maths expertes)", gravite: "complement", alias: ["Complexes", "Géométrie complexe"] },
    { libelle: "Logique et algorithmique", gravite: "complement", alias: ["Logique", "Logique et équations", "Algorithme"] },
    { libelle: "Équations différentielles", gravite: "complement", alias: ["Équations différentielles"] },
  ],
  PHY: [
    { libelle: "Mécanique : mouvement et lois de Newton", gravite: "coeur", alias: ["Mouvement circulaire", "Mouvement balistique", "Mouvement parabolique", "Satellites et mécanique", "Dynamique", "Chute de bouée"] },
    { libelle: "Acide-base et titrages", gravite: "coeur", alias: ["Titrage acide-base", "Dosage acide faible", "Acide fort"] },
    { libelle: "Ondes", gravite: "coeur", alias: ["Ondes sonores", "Niveau sonore", "Ondes de surface", "Diffraction laser", "Interférences acoustiques"] },
    { libelle: "Radioactivité", gravite: "complement", alias: ["Radioactivité"] },
    { libelle: "Circuit RC", gravite: "complement", alias: ["Circuit RC"] },
  ],
  ANG: [
    { libelle: "Grammaire", gravite: "socle", alias: ["Grammar & usage", "Grammaire"] },
    { libelle: "Compréhension écrite", gravite: "coeur", alias: ["Reading comprehension", "Compréhension écrite"] },
    { libelle: "Vocabulaire", gravite: "complement", alias: ["Vocabulary & collocations", "Vocabulaire"] },
  ],
};

const cle = (texte: string) =>
  texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const INDEX = new Map<string, Map<string, Chapitre>>(
  Object.entries(PROGRAMME).map(([code, chapitres]) => [
    code,
    new Map(chapitres.flatMap((c) => [c.libelle, ...c.alias].map((a) => [cle(a), c] as const))),
  ]),
);

/** Le chapitre du programme d'un libellé de concours, et sa gravité. */
export function chapitreDuProgramme(
  codeMatiere: string,
  libelleConcours: string,
): { libelle: string; gravite: Gravite } {
  const trouve = INDEX.get(codeMatiere.trim().toUpperCase())?.get(cle(libelleConcours));
  return trouve
    ? { libelle: trouve.libelle, gravite: trouve.gravite }
    : { libelle: libelleConcours, gravite: "coeur" };
}


/** Clé d'une faute dans un plan : une même question numérotée existe dans chaque épreuve. */
export const cleFaute = (f: FauteDetaillee) => `${f.source ?? ""}#${f.numero}`;

const concoursDe = (epreuve: string) => epreuve.split(" — ")[0].trim();

/**
 * Le plan de travail, une section par matière.
 *
 * Une matière composée sur une seule épreuve (commerce : SÉSAME) garde le plan
 * par épreuve, inchangé. Composée sur plusieurs concours (ingénieurs : maths
 * Avenir, Advance, Puissance Alpha, GEIPI), elle est regroupée par chapitre du
 * programme de terminale — « Mouvement circulaire », « Dynamique » et
 * « Chute de bouée » sont un seul chapitre — et classée par fautes × gravité :
 * une faute de calcul ou de grammaire (socle) pèse plus qu'une faute sur une
 * option. Les trois premiers chapitres sont illustrés, les autres nommés.
 */
/** Questions posées, notions, à reprendre et tendance d'un point du plan. */
function enrichirPoint(fautes: ReponseAnalysee[], posees: number) {
  const frequence = (valeurs: (string | null)[]) => {
    const compte = new Map<string, number>();
    for (const v of valeurs) if (v?.trim()) compte.set(v.trim(), (compte.get(v.trim()) ?? 0) + 1);
    return [...compte.entries()].sort((a, b) => b[1] - a[1]).map(([v]) => v);
  };
  return {
    posees,
    notions: frequence(fautes.map((f) => f.chapitre ?? f.notion)).slice(0, 3),
    aReprendre: frequence(fautes.map((f) => f.travail))[0] ?? null,
    tendance: tendanceDesFautes(fautes.filter((f) => f.statut === "incorrecte").map((f) => f.typeErreur)),
  };
}

export function planParMatiere(
  reponses: ReponseAnalysee[],
  /** Rang d'une épreuve dans le tableau : les concours d'une section suivent cet ordre. */
  rangEpreuve: (epreuve: string) => number = () => 0,
): PlanEpreuve[] {
  const parMatiere = new Map<string, ReponseAnalysee[]>();
  for (const r of reponses) {
    const code = r.matiere.trim().toUpperCase();
    parMatiere.set(code, [...(parMatiere.get(code) ?? []), r]);
  }

  const plans: PlanEpreuve[] = [];
  for (const [code, siennes] of parMatiere) {
    const epreuves = [...new Set(siennes.map((r) => r.epreuve))].sort(
      (a, b) => rangEpreuve(a) - rangEpreuve(b),
    );
    if (epreuves.length < 2) {
      // Une seule épreuve : le plan de l'épreuve, complété des mêmes repères.
      for (const plan of planDeTravail(siennes)) {
        const enrichi = (pt: PointDuPlan): PointDuPlan => {
          const duPoint = siennes.filter((r) => r.chapitre === pt.libelle || r.domaine === pt.libelle);
          const fautes = duPoint.filter((r) => r.statut === "incorrecte" || r.statut === "abstention");
          return { ...pt, ...enrichirPoint(fautes, duPoint.length || pt.fautes) };
        };
        plans.push({ ...plan, points: plan.points.map(enrichi), autresPoints: plan.autresPoints.map(enrichi) });
      }
      continue;
    }

    const parChapitre = new Map<string, { gravite: Gravite; fautes: ReponseAnalysee[] }>();
    const poseesDe = new Map<string, number>();
    for (const r of siennes) {
      const lib = chapitreDuProgramme(code, r.domaine).libelle;
      poseesDe.set(lib, (poseesDe.get(lib) ?? 0) + 1);
    }
    for (const r of siennes) {
      // Une question sans réponse compte comme une faute dans le plan.
      if (r.statut !== "incorrecte" && r.statut !== "abstention") continue;
      const { libelle, gravite } = chapitreDuProgramme(code, r.domaine);
      const c = parChapitre.get(libelle) ?? { gravite, fautes: [] };
      c.fautes.push(r);
      parChapitre.set(libelle, c);
    }

    const points: PointDuPlan[] = [...parChapitre.entries()]
      .map(([libelle, { gravite, fautes }]) => ({ libelle, gravite, fautes }))
      .sort(
        (a, b) =>
          b.fautes.length * POIDS_GRAVITE[b.gravite] - a.fautes.length * POIDS_GRAVITE[a.gravite] ||
          b.fautes.length - a.fautes.length ||
          a.libelle.localeCompare(b.libelle, "fr"),
      )
      .map(({ libelle, gravite, fautes }) => {
        // Les réponses fausses d'abord, puis les questions sans réponse.
        const triees = [...fautes].sort(
          (a, b) =>
            Number(a.statut === "abstention") - Number(b.statut === "abstention") ||
            a.epreuve.localeCompare(b.epreuve, "fr") ||
            a.numero - b.numero,
        );
        // Varier les exemples : un concours, puis une notion, pas encore vus.
        const retenues: ReponseAnalysee[] = [];
        const concoursVus = new Set<string>();
        const notionsVues = new Set<string>();
        const notion = (f: ReponseAnalysee) => f.chapitre ?? f.notion ?? `#${f.epreuve}#${f.numero}`;
        for (const accepte of [
          (f: ReponseAnalysee) => !concoursVus.has(f.epreuve) && !notionsVues.has(notion(f)),
          (f: ReponseAnalysee) => !notionsVues.has(notion(f)),
          () => true,
        ]) {
          for (const f of triees) {
            if (retenues.length >= FAUTES_DETAILLEES_MAX) break;
            if (retenues.includes(f) || !accepte(f)) continue;
            retenues.push(f);
            concoursVus.add(f.epreuve);
            notionsVues.add(notion(f));
          }
        }
        const detailler = (f: ReponseAnalysee): FauteDetaillee => ({
          numero: f.numero,
          source: concoursDe(f.epreuve),
          chapitre: f.chapitre,
          notion: f.notion,
          erreur: f.statut === "abstention" ? null : erreurCommise(f.retourReponse),
          amelioration: f.travail,
          methode: f.methode,
          sansReponse: f.statut === "abstention",
        });
        const concours = epreuves
          .filter((e) => triees.some((f) => f.epreuve === e))
          .map(concoursDe);
        return {
          libelle,
          domaine: libelle,
          fautes: fautes.length,
          sansReponse: fautes.filter((f) => f.statut === "abstention").length,
          precision: `${LIBELLE_GRAVITE[gravite]} · ${concours.join(", ")}`,
          detail: triees.filter((f) => retenues.includes(f)).map(detailler),
          autres: fautes.length - retenues.length,
          toutes: triees.map(detailler),
          ...enrichirPoint(fautes, poseesDe.get(libelle) ?? fautes.length),
        };
      });

    const compte = (statut: ReponseAnalysee["statut"]) =>
      siennes.filter((r) => r.statut === statut).length;
    plans.push({
      epreuve: `${nomMatiere(code)} — ${epreuves.map(concoursDe).join(", ")}`,
      epreuvesSources: epreuves,
      nature: points.some((p) => p.fautes > SEUIL_AMELIORATION) ? "a_reprendre" : "a_surveiller",
      points: points.slice(0, POINTS_DU_PLAN_MAX),
      autresPoints: points.slice(POINTS_DU_PLAN_MAX),
      posees: siennes.length,
      justes: compte("correcte"),
      fausses: compte("incorrecte"),
      abstentions: compte("abstention"),
    });
  }
  return plans;
}

// ---------------------------------------------------------------------------
// Retouches à la main (retour de la responsable, 30/11/2026)
// ---------------------------------------------------------------------------

/**
 * Tout le bilan peut être retouché, en cas d'erreur ou de donnée fausse :
 * une valeur retouchée remplace la valeur calculée, à l'écran, dans le PDF et
 * dans le mail. Les copies, elles, ne changent pas — ni leur note
 * enregistrée, ni le classement des autres élèves.
 *
 * Les clés sont celles du bilan calculé : l'épreuve (colonne), l'intitulé de
 * section du plan, l'intitulé calculé du point, la clé de la faute. Une
 * retouche dont la clé n'existe plus (copie recorrigée, point disparu) est
 * simplement sans effet.
 */
export const CHAMPS_COLONNE = [
  "noteSur20",
  "moyenneGroupe",
  "rang",
  "participants",
  "nbQuestions",
  "nbBonnes",
  "nbFausses",
  "nbAbstentions",
] as const;
export type ChampColonne = (typeof CHAMPS_COLONNE)[number];
export type RetoucheColonne = Partial<Record<ChampColonne, number>>;
export type RetouchePoint = { libelle?: string; fautes?: number; commentaire?: string; masque?: boolean };
export type Retouches = {
  colonnes?: Record<string, RetoucheColonne>;
  sections?: Record<string, { commentaire?: string }>;
  points?: Record<string, RetouchePoint>;
  fautesMasquees?: string[];
  /** « Le suivi en classe », par matière : masquer, ou réécrire un texte. */
  suivi?: Record<string, { masque?: boolean; pointFort?: string; aTravailler?: string; objectif?: string }>;
};

export const clePoint = (section: string, libelle: string) => `${section}|${libelle}`;
export const cleFauteSection = (section: string, f: FauteDetaillee) => `${section}|${cleFaute(f)}`;

/** Les chiffres d'une colonne du tableau, retouchés. */
export function retoucherColonne<T extends Partial<Record<ChampColonne, number | null>>>(
  colonne: T,
  retouche: RetoucheColonne | undefined,
): T {
  if (!retouche) return colonne;
  const suivante = { ...colonne };
  for (const champ of CHAMPS_COLONNE) {
    const v = retouche[champ];
    if (typeof v === "number" && Number.isFinite(v)) (suivante as Record<string, unknown>)[champ] = v;
  }
  return suivante;
}

/** Le plan de travail, retouché : commentaires, points masqués ou renommés, fautes masquées. */
export function retoucherPlan(plan: PlanEpreuve[], retouches: Retouches): PlanEpreuve[] {
  const masquees = new Set(retouches.fautesMasquees ?? []);
  return plan.map((e) => {
    const retoucherPoint = (p: PointDuPlan): PointDuPlan | null => {
      const r = retouches.points?.[clePoint(e.epreuve, p.libelle)];
      if (r?.masque) return null;
      const garder = (f: FauteDetaillee) => !masquees.has(cleFauteSection(e.epreuve, f));
      const toutes = p.toutes.filter(garder);
      const retirees = p.toutes.filter((f) => !garder(f));
      return {
        ...p,
        libelle: r?.libelle?.trim() || p.libelle,
        domaine: r?.libelle?.trim() ? r.libelle.trim() : p.domaine,
        fautes: typeof r?.fautes === "number" ? r.fautes : Math.max(0, p.fautes - retirees.length),
        sansReponse:
          p.sansReponse === undefined
            ? undefined
            : Math.max(0, p.sansReponse - retirees.filter((f) => f.sansReponse).length),
        detail: p.detail.filter(garder),
        autres: Math.max(0, toutes.length - p.detail.filter(garder).length),
        toutes,
        commentaire: r?.commentaire?.trim() || null,
      };
    };
    const garde = (p: PointDuPlan | null): p is PointDuPlan => p !== null;
    return {
      ...e,
      commentaire: retouches.sections?.[e.epreuve]?.commentaire?.trim() || null,
      points: e.points.map(retoucherPoint).filter(garde),
      autresPoints: e.autresPoints.map(retoucherPoint).filter(garde),
    };
  });
}

// ---------------------------------------------------------------------------
// Diagnostic (bilan en trois parties, 02/12/2026)
// ---------------------------------------------------------------------------

export type NiveauMatiere = "solide" | "fragile" | "insuffisant";

export const LIBELLE_NIVEAU: Record<NiveauMatiere, string> = {
  solide: "Solide",
  fragile: "Fragile",
  insuffisant: "Insuffisant",
};

export type MatiereDiagnostic = {
  matiere: string;
  justes: number;
  posees: number;
  niveau: NiveauMatiere;
  /** Les chapitres à reprendre d'abord : les deux premiers du plan. */
  priorites: string[];
};

/**
 * Le diagnostic matière par matière, tiré du plan de travail : taux de bonnes
 * réponses (solide à partir de 60 %, fragile à partir de 35 %) et les deux
 * chapitres à reprendre d'abord. Le temps passé n'y entre pas : une copie
 * ouverte longtemps ne dit pas pourquoi (retour de la responsable).
 */
export function diagnosticParMatiere(plan: PlanEpreuve[]): MatiereDiagnostic[] {
  return plan
    .filter((s) => s.posees > 0)
    .map((s) => {
      const taux = s.justes / s.posees;
      return {
        matiere: matiereDeSection(s),
        justes: s.justes,
        posees: s.posees,
        niveau: taux >= 0.6 ? ("solide" as const) : taux >= 0.35 ? ("fragile" as const) : ("insuffisant" as const),
        priorites: s.points.slice(0, 2).map((p) => p.libelle),
      };
    });
}

/**
 * Ce qui a coûté des points : l'épreuve où les réponses fausses ont effacé
 * les bonnes (note nulle malgré des bonnes réponses, plus de fausses que de
 * bonnes). Rien si aucune épreuve n'est dans ce cas.
 */
export function pointsPerdus(
  colonnes: { concours: string; matiere: string; noteSur20: number | null; nbBonnes: number; nbFausses: number }[],
): string | null {
  const touchees = colonnes
    .filter((c) => c.noteSur20 === 0 && c.nbBonnes > 0 && c.nbFausses > c.nbBonnes)
    .sort((a, b) => b.nbFausses - a.nbFausses);
  if (touchees.length === 0) return null;
  const c = touchees[0];
  const autres = touchees.length - 1;
  return (
    `En ${c.concours} ${c.matiere.toLowerCase()}, les ${c.nbFausses} réponses fausses ont effacé les points des ${c.nbBonnes} bonnes : la note tombe à 0/20` +
    (autres > 0 ? `, comme dans ${autres} autre${autres > 1 ? "s" : ""} épreuve${autres > 1 ? "s" : ""}.` : ".") +
    " Sans idée, mieux vaut ne pas répondre ; avec une idée, prendre le temps de la vérifier."
  );
}

// ---------------------------------------------------------------------------
// Bilan aligné sur la maquette v3 (retour de la responsable, 02/12/2026)
// ---------------------------------------------------------------------------

/**
 * L'ordre des matières dans tout le bilan : maths, puis physique, puis
 * français, puis le reste. Les matières qui pèsent le plus d'abord — la
 * maquette validée commençait par les maths, le bilan par l'anglais (ordre
 * alphabétique des identifiants d'épreuve).
 */
export function rangMatiere(matiere: string): number {
  const m = matiere.trim();
  if (/^MAT$|^MATH/i.test(m)) return 0;
  if (/^PHY$|^PHYSIQUE|^PC$/i.test(m)) return 1;
  if (/^FR$|^FRAN[CÇ]AIS/i.test(m)) return 2;
  return 3;
}

/** La matière d'une section du plan : « Mathématiques — Avenir, … » ou « SÉSAME — Anglais ». */
export function matiereDeSection(s: Pick<PlanEpreuve, "epreuve" | "epreuvesSources">): string {
  const [avant, apres] = s.epreuve.split(" — ");
  return s.epreuvesSources && s.epreuvesSources.length > 1 ? avant : (apres ?? avant);
}

/** « Dérivation et convexité » → « dérivation et convexité », sans toucher aux sigles. */
export const minusculeInitiale = (t: string) =>
  /^\p{Lu}\p{Ll}/u.test(t) ? t[0].toLocaleLowerCase("fr") + t.slice(1) : t;

/** « en physique-chimie », « en LV2 espagnol » : chaque mot en minuscule, sauf les sigles. */
const enMatiere = (m: string) =>
  `en ${matiereLisible(m).split(/([\s-])/).map(minusculeInitiale).join("")}`;

function enumerer(elements: string[]): string {
  if (elements.length <= 1) return elements.join("");
  return `${elements.slice(0, -1).join(", ")} et ${elements[elements.length - 1]}`;
}

/**
 * « En quelques mots », la justification de l'avis : trois ou quatre phrases,
 * comme la maquette v3 — l'étendue des notes et le niveau atteint, la
 * matière la plus avancée, les chapitres où les fautes se concentrent, et le
 * renvoi à l'analyse en ligne. La liste détaillée des points solides et des
 * axes d'amélioration (version précédente) répétait les cartes par matière.
 *
 * Un point de départ : le texte que la responsable enregistre le remplace.
 */
export function syntheseDuBilan(
  notes: number[],
  matieres: MatiereDiagnostic[],
  sansReponse: { attendues: number; vides: number } = { attendues: 0, vides: 0 },
): string {
  if (notes.length === 0) return "Aucune épreuve de cette session n'a été composée.";
  const v = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
  const min = Math.min(...notes);
  const max = Math.max(...notes);
  const phrases: string[] = [];

  const etendue =
    notes.length === 1 ? `La note est de ${v(max)}/20` : min === max ? `Toutes les notes sont de ${v(max)}/20` : `Les notes vont de ${v(min)} à ${v(max)}/20`;
  const solides = matieres.filter((m) => m.niveau === "solide");
  if (matieres.length === 0) phrases.push(`${etendue}.`);
  else if (solides.length === 0) phrases.push(`${etendue} : le niveau attendu n’est atteint dans aucune matière.`);
  else if (solides.length === matieres.length)
    phrases.push(`${etendue} : le niveau attendu est atteint dans ${matieres.length > 1 ? "toutes les matières" : "la matière"}.`);
  else phrases.push(`${etendue} : le niveau attendu est atteint ${enumerer(solides.map((m) => enMatiere(m.matiere)))}.`);

  if (matieres.length > 1) {
    const taux = (m: MatiereDiagnostic) => m.justes / m.posees;
    const meilleure = [...matieres].sort((a, b) => taux(b) - taux(a))[0];
    phrases.push(
      `Le meilleur taux de bonnes réponses est ${enMatiere(meilleure.matiere)} (${Math.round(taux(meilleure) * 100)} %).`,
    );
  }

  const aReprendre = matieres.filter((m) => m.niveau !== "solide" && m.priorites.length > 0);
  if (aReprendre.length > 0) {
    phrases.push(
      `Les fautes se concentrent sur quelques chapitres : ` +
        aReprendre
          .map((m) => `${enMatiere(m.matiere)}, ${m.priorites.map(minusculeInitiale).join(", ")}`)
          .join(" ; ") +
        ". L’analyse des fautes, dans l’espace en ligne, détaille chacun.",
    );
  }

  if (sansReponse.attendues > 0 && sansReponse.vides / sansReponse.attendues >= PART_SANS_REPONSE_SIGNALEE) {
    phrases.push(
      `${sansReponse.vides} questions sur ${sansReponse.attendues} sont restées sans réponse : refaire les épreuves en entier, en ligne, permet de travailler le rythme.`,
    );
  }
  return phrases.join(" ");
}

/**
 * « Ce qu'il faut faire d'abord » : une ligne par matière qui n'est pas
 * encore solide, dans l'ordre du bilan, au plus trois — les deux chapitres à
 * reprendre en premier.
 */
export function premieresActions(matieres: MatiereDiagnostic[]): { matiere: string; texte: string }[] {
  return matieres
    .filter((m) => m.niveau !== "solide" && m.priorites.length > 0)
    .slice(0, 3)
    .map((m) => ({
      matiere: matiereLisible(m.matiere),
      texte: `reprendre ${m.priorites.map(minusculeInitiale).join(", puis ")}.`,
    }));
}

/**
 * « Tes erreurs » d'un chapitre : au plus trois erreurs rédigées, une par
 * concours d'abord, pour ne pas montrer trois fautes du même sujet.
 */
export function erreursDuPoint(p: Pick<PointDuPlan, "toutes">, max = 3): FauteDetaillee[] {
  const avecErreur = p.toutes.filter((f) => f.erreur);
  const choix: FauteDetaillee[] = [];
  const vus = new Set<string>();
  for (const f of avecErreur) {
    if (choix.length >= max) break;
    const source = f.source ?? "";
    if (!vus.has(source)) {
      choix.push(f);
      vus.add(source);
    }
  }
  for (const f of avecErreur) {
    if (choix.length >= max) break;
    if (!choix.includes(f)) choix.push(f);
  }
  return choix;
}
