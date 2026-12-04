/**
 * Lecture d'un EPREUVE_ID de concours blanc (module concours blancs, §3).
 *
 * Les identifiants du référentiel Parkours suivent tous la même forme :
 * `<concours>-<matière>[-<session>]` — AV-MAT-TOUS26, SES-ADOC, ADV-MAT-OCT26,
 * PA-MAT-TOUS26, GE-MAT-TOUS26, SES-FR-S2.
 *
 * On les décode par préfixe plutôt que par table d'identifiants complets :
 * une nouvelle session (AV-MAT-NOEL27) doit s'importer sans toucher au code.
 * Un préfixe inconnu, en revanche, est refusé — mieux vaut un import bloqué
 * qu'une épreuve rattachée au mauvais concours.
 *
 * Module pur : aucun accès base, testable isolément.
 */

const CONCOURS: Record<string, string> = {
  AV: "Avenir",
  GE: "GEIPI Polytech",
  PA: "Puissance Alpha",
  ADV: "Advance",
  SES: "SÉSAME",
  ACC: "ACCÈS",
};

const MATIERES: Record<string, string> = {
  MAT: "Mathématiques",
  ANG: "Anglais",
  SCI: "Sciences",
  PHY: "Physique-Chimie",
  NSI: "NSI",
  SI: "Sciences de l'ingénieur",
  SVT: "SVT",
  EC: "Enjeux contemporains",
  DIG: "Compétences digitales",
  FR: "Français",
  DE: "LV2 Allemand",
  ES: "LV2 Espagnol",
  ADOC: "Analyse documentaire",
  SYN: "Synthèse",
  LOG: "Raisonnement logique et mathématiques",
};

/**
 * Certains concours nomment leurs épreuves par filière dans le référentiel
 * public, alors que l'identifiant d'un concours blanc n'en dit rien :
 * `PA-MAT-TOUS26` donne « Mathématiques » tout court. Règle retenue — une
 * filière non précisée vaut la filière générale. Sans cette table, l'import
 * créait une épreuve « Mathématiques » à côté de « Mathématiques (générale) »,
 * et le bilan aurait compté deux épreuves de maths pour le même élève.
 *
 * Advance ne figure pas ici : ses seules épreuves de maths sont « spécialité »
 * et « complémentaires », il n'existe pas de générale à viser. Son concours
 * blanc garde donc « Mathématiques », qui est bien l'épreuve générale.
 */
const MATIERES_PAR_CONCOURS: Record<string, Record<string, string>> = {
  "Puissance Alpha": {
    Mathématiques: "Mathématiques (générale)",
    NSI: "NSI (générale)",
    "Physique-Chimie": "Physique-Chimie (générale)",
    SVT: "SVT (générale)",
  },
};

/**
 * Le nom d'une matière tel qu'on l'affiche : sans « (générale) ». La mention
 * vient du référentiel public de Puissance Alpha et doit rester en base (elle
 * rattache l'épreuve à son concours), mais ne dit rien à un élève ni à une
 * famille (demande de la responsable des prépas, 04/12/2026). Les autres
 * précisions — « (spécialité) », « (expertes) » — restent.
 */
export function matiereAffichee(matiere: string): string {
  return matiere.replace(/\s*\(générale\)/gi, "").trim();
}

export type EpreuveDecodee = {
  concours: string;
  matiere: string;
  /** Partie session de l'identifiant, quand elle existe : TOUS26, OCT26, S1… */
  session: string | null;
};

export function decoderEpreuveId(id: string): EpreuveDecodee | null {
  const morceaux = id.trim().toUpperCase().split("-");
  if (morceaux.length < 2) return null;

  const concours = CONCOURS[morceaux[0]];
  const generique = MATIERES[morceaux[1]];
  if (!concours || !generique) return null;

  return {
    concours,
    matiere: MATIERES_PAR_CONCOURS[concours]?.[generique] ?? generique,
    session: morceaux.slice(2).join("-") || null,
  };
}

/** Pour les messages d'erreur : ce que l'import sait lire. */
export const PREFIXES_CONNUS = {
  concours: Object.keys(CONCOURS),
  matieres: Object.keys(MATIERES),
};

// ---------------------------------------------------------------------------
// Durées officielles (§3)
// ---------------------------------------------------------------------------
/**
 * Relevé web d'octobre 2026, repris du tableau du §3. Préremplit la durée à la
 * création d'une épreuve blanche ; la responsable peut la corriger.
 *
 * ⚠ Le §3 le dit explicitement : « à recaler sur le règlement de chaque
 * session avant usage noté ». Ces valeurs sont une commodité de saisie, pas
 * une source officielle.
 */
const DUREES: Record<string, Record<string, number>> = {
  "ACCÈS": {
    "Synthèse": 180,
    "Raisonnement logique et mathématiques": 120,
    "Anglais": 60,
  },
  "SÉSAME": {
    "Enjeux contemporains": 30,
    "Compétences digitales": 20,
    "Mathématiques": 40,
    "Français": 30,
    "Anglais": 30,
    "LV2 Allemand": 30,
    "LV2 Espagnol": 30,
    "Analyse documentaire": 120,
  },
  "Avenir": {
    "Mathématiques": 90,
    "Sciences": 60,
    "Physique-Chimie": 60,
    "NSI": 60,
    "Sciences de l'ingénieur": 60,
    "SVT": 60,
    "Anglais": 30,
  },
  "Advance": {
    // ⚠ Écart relevé au §3 : le concours blanc Parkours compte 60 questions
    // là où l'épreuve officielle en compte 40 en 1 h 30. Durée officielle
    // retenue par défaut, à proratiser si la responsable le décide.
    "Mathématiques": 90,
    "Anglais": 30,
  },
  "Puissance Alpha": {
    // Noms de filière, puisque c'est ce que rend decoderEpreuveId pour ce
    // concours (cf. MATIERES_PAR_CONCOURS).
    "Mathématiques (générale)": 90,
    "Mathématiques (technologique)": 90,
    "Sciences": 60,
    "Physique-Chimie (générale)": 60,
    "NSI (générale)": 60,
    "SVT (générale)": 60,
    "Anglais": 45,
  },
  "GEIPI Polytech": {
    // QCM de maths + 2 sujets de spécialité, 3 h au total, répartition libre.
    "Mathématiques": 180,
    "Physique-Chimie": 180,
    "NSI": 180,
    "Sciences de l'ingénieur": 180,
    "SVT": 180,
  },
};

export function dureeOfficielle(concours: string, matiere: string): number | null {
  return DUREES[concours]?.[matiere] ?? null;
}

// ---------------------------------------------------------------------------
// Barèmes relevés sur les sujets (§10)
// ---------------------------------------------------------------------------
export type BaremeOfficiel = {
  pointsBonne: number;
  pointsMauvaise: number;
  pointsAbstention: number;
  /** Ce que le triplet ne sait pas dire : voir epreuves_cb.regles. */
  regles: Record<string, unknown>;
  /** La consigne du sujet, mot pour mot — c'est elle qui fait foi. */
  source: string;
};

const BAREMES: Record<string, BaremeOfficiel> = {
  "Avenir": {
    pointsBonne: 3,
    pointsMauvaise: -1,
    pointsAbstention: 0,
    regles: {},
    source:
      "Chaque réponse exacte est gratifiée de 3 points, chaque réponse fausse est " +
      "pénalisée par le retrait d'1 point. Une question non traitée n'apporte ni ne " +
      "retire aucun point.",
  },
  "Advance": {
    pointsBonne: 1,
    pointsMauvaise: -0.5,
    pointsAbstention: 0,
    regles: {},
    source:
      "Toute réponse exacte rapporte un point ; toute réponse inexacte entraîne le " +
      "retrait de 0,5 point ; l'annulation d'une réponse ou l'abstention n'est pas " +
      "prise en compte.",
  },
  "Puissance Alpha": {
    pointsBonne: 1,
    pointsMauvaise: -0.5,
    pointsAbstention: 0,
    regles: {
      bonification_bloc_complet: 1,
      blocs_au_choix: { obligatoires: 4, a_choisir: 4 },
    },
    source:
      "Toute réponse exacte rapporte 1 point ; toute réponse inexacte retire 0,5 " +
      "point ; l'abstention ne rapporte ni ne retire rien. Une bonification d'un " +
      "point est ajoutée chaque fois qu'un exercice est traité correctement en " +
      "entier. 8 exercices maximum dont les 4 fondamentaux.",
  },
  "GEIPI Polytech": {
    pointsBonne: 1,
    pointsMauvaise: -1,
    pointsAbstention: 0,
    // Trois heures pour les maths et la physique ensemble, réparties
    // librement : les deux épreuves partagent leur chronomètre.
    regles: { plancher_par_bloc: true, chrono_partage: "GEIPI" },
    source:
      "Une réponse fausse sera pénalisée par des points négatifs. Pour chaque " +
      "exercice, le total des points obtenu ne peut être strictement négatif. " +
      "Aucun point n'est enlevé en l'absence de réponse. ⚠ Le sujet ne chiffre pas " +
      "la pénalité : −1 est une hypothèse à confirmer.",
  },
  "SÉSAME": {
    pointsBonne: 1,
    pointsMauvaise: 0,
    pointsAbstention: 0,
    regles: {},
    source: "Barème à confirmer sur le règlement SÉSAME.",
  },
  "ACCÈS": {
    pointsBonne: 1,
    pointsMauvaise: 0,
    pointsAbstention: 0,
    regles: {},
    source: "Barème à confirmer sur le règlement ACCÈS.",
  },
};

/**
 * Barème par défaut d'une épreuve blanche. L'analyse documentaire SÉSAME a sa
 * propre règle, posée par le concours : toutes les cases justes cochées et
 * aucune autre, sinon zéro (§5.3).
 */
export function baremeOfficiel(concours: string, matiere: string): BaremeOfficiel | null {
  const base = BAREMES[concours];
  if (!base) return null;

  // Anglais Puissance Alpha (sujet de Noël 2026) : 25 questions à une seule
  // bonne réponse, sans exercices ni bonification. Le barème par défaut de
  // Puissance Alpha — celui des maths — donnerait un point de bonus à chaque
  // bonne réponse, chaque question formant un exercice à elle seule.
  if (concours === "Puissance Alpha" && /anglais/i.test(matiere)) {
    return {
      ...base,
      regles: {},
      source:
        "Chaque question comporte 4 affirmations repérées par les lettres A, B, C et D ; une " +
        "seule est correcte. Une réponse exacte rapporte 1 point, une réponse inexacte retire " +
        "0,5 point ; une réponse annulée ou l'abstention ne rapporte ni ne retire rien.",
    };
  }

  // Mathématiques Puissance Alpha (sujet de Noël 2026) : 8 exercices dont
  // les 4 fondamentaux ; hors fondamentaux, les 4 premiers traités.
  if (concours === "Puissance Alpha" && /math/i.test(matiere)) {
    return {
      ...base,
      regles: {
        bonification_bloc_complet: 1,
        blocs_au_choix: { obligatoires: 4, a_choisir: 4, selection: "premiers" },
      },
      source:
        "Vous devez traiter 8 exercices maximum dont les 4 exercices fondamentaux. Si vous " +
        "traitez plus de 4 exercices hors des fondamentaux, seuls les 4 premiers seront " +
        "corrigés. Toute réponse exacte rapporte un point, toute réponse inexacte retire 0,5 " +
        "point ; l'abstention ne rapporte ni ne retire rien. Une bonification d'un point est " +
        "ajoutée chaque fois qu'un exercice est traité correctement en entier.",
    };
  }

  // Mathématiques Avenir (sujet de Noël 2026) : +1 / −1, 45 réponses sur 60.
  if (concours === "Avenir" && /math/i.test(matiere)) {
    return {
      pointsBonne: 1,
      pointsMauvaise: -1,
      pointsAbstention: 0,
      regles: { reponses_maximum: 45 },
      source:
        "Vous devez répondre à 45 questions au choix parmi les 60 proposées. Si vous traitez " +
        "plus de 45 questions, seules les 45 premières répondues seront prises en compte. " +
        "Une seule réponse est correcte par question. Chaque réponse exacte est gratifiée " +
        "d'un point, chaque réponse fausse pénalisée par le retrait d'un point ; une question " +
        "non traitée n'apporte et ne retire aucun point.",
    };
  }

  // Physique Puissance Alpha (sujet de Noël 2026, page de garde) : 6
  // exercices sur 7, et ce sont les premiers traités qui comptent, pas les
  // meilleurs.
  if (concours === "Puissance Alpha" && /physique/i.test(matiere)) {
    return {
      ...base,
      regles: {
        bonification_bloc_complet: 1,
        blocs_au_choix: { obligatoires: 0, a_choisir: 6, selection: "premiers" },
      },
      source:
        "Vous devez traiter 6 exercices maximum parmi les 7 proposés. Si vous traitez plus " +
        "de 6 exercices, seuls les 6 premiers seront corrigés. Un exercice est traité dès " +
        "qu'une réponse à une des 4 affirmations est donnée. Toute réponse exacte rapporte " +
        "un point, toute réponse inexacte retire 0,5 point ; l'abstention ne rapporte ni ne " +
        "retire rien. Une bonification d'un point est ajoutée chaque fois qu'un exercice " +
        "est traité correctement en entier.",
    };
  }

  // Les sciences Avenir : 30 questions comptées au plus sur 40 (sujet de Noël
  // 2026, page de garde).
  if (concours === "Avenir" && /physique|nsi|svt|sciences|^si$/i.test(matiere)) {
    return {
      ...base,
      regles: { reponses_maximum: 30 },
      source:
        `${base.source} Chaque candidat ne doit répondre qu'à 30 questions (au choix) parmi ` +
        "les 40 proposées ; s'il répond à plus de 30 questions, seules les 30 premières " +
        "répondues sont prises en compte.",
    };
  }

  if (concours === "SÉSAME" && matiere === "Analyse documentaire") {
    return {
      ...base,
      regles: { tout_ou_rien_par_question: true },
      source:
        "Toutes les cases justes cochées et aucune autre = points de la question, " +
        "sinon 0 (une seule mauvaise coche annule la question).",
    };
  }

  return base;
}

// ---------------------------------------------------------------------------
// Nomenclature d'affichage (§3)
// ---------------------------------------------------------------------------
/**
 * Périodes de concours blancs, telles que la prépa les nomme.
 *
 * Le code de session d'un identifiant porte la période et l'année : NOEL26,
 * TOUS26, HIVER27. On les développe pour l'affichage, sans toucher aux
 * identifiants eux-mêmes, qui restent la clé de l'import.
 */
const PERIODES: Record<string, string> = {
  NOEL: "NOËL",
  TOUS: "TOUSSAINT",
  TOUSSAINT: "TOUSSAINT",
  HIVER: "HIVER",
  FEV: "FÉVRIER",
  PAQUES: "PÂQUES",
  PRINT: "PRINTEMPS",
  ETE: "ÉTÉ",
  SEPT: "SEPTEMBRE",
  OCT: "OCTOBRE",
  TEST: "TEST",
};

/**
 * Libellé d'une épreuve importée : PÉRIODE ANNÉE CONCOURS MATIÈRE.
 *
 * « SES-FR-NOEL26 » devient « NOËL 26 SÉSAME FRANÇAIS ». C'est ainsi que la
 * prépa désigne ses concours blancs à l'oral ; un identifiant technique ne
 * dit rien de la période, et deux sessions d'une même matière se confondaient.
 *
 * Quand le code de session ne porte pas de période — les anciens « S2 », « CB1 »
 * — on le rend tel quel plutôt que d'inventer une date.
 */
export function libelleEpreuveImportee(id: string): string | null {
  const decodee = decoderEpreuveId(id);
  if (!decodee) return null;

  const concours = decodee.concours.toUpperCase();
  const matiere = decodee.matiere.toUpperCase();

  if (!decodee.session) return `${concours} ${matiere}`;

  const periode = decodee.session.match(/^([A-ZÀ-Ÿ]+)(\d{2})$/);
  if (!periode) return `${decodee.session} ${concours} ${matiere}`;

  const nom = PERIODES[periode[1]] ?? periode[1];
  return `${nom} ${periode[2]} ${concours} ${matiere}`;
}
