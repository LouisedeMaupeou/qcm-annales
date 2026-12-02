import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as XLSX from "xlsx";

/**
 * Référentiel des concours blancs ingénieurs → fichier d'import Parkours (§3).
 *
 *   node scripts/convertir-referentiel-ingenieurs.mjs <referentiel.csv> <dossier-sortie> \
 *        [ÉPREUVE…] [--sujet ÉPREUVE=premiere-derniere …]
 *
 * Sans liste d'épreuves, toutes sont converties ; sinon seulement celles
 * nommées par leur identifiant (AV-NSI-NOEL26…).
 *
 * `--sujet AV-PHY-NOEL26=2-17` sert les pages 2 à 17 du sujet comme dossier
 * de l'épreuve, affiché à côté des questions pendant toute la composition
 * (images `AV-PHY-NOEL26-page-02.png`…, fournies dans le zip d'import). Les
 * sujets scientifiques en ont besoin : leurs formules, leurs données et leurs
 * figures sont des images dans le PDF, que la transcription a perdues. Une
 * question dont le texte a perdu ses formules renvoie alors au sujet, page
 * citée, et ses propositions deviennent les lettres A à D.
 *
 * `--captures AV-PHY-NOEL26` remplace ce renvoi par l'image de la question
 * elle-même, découpée dans le PDF par `decouper-questions-pdf.py`
 * (`AV-PHY-NOEL26-14.png`, `PA-PHY-NOEL26-04b.png`), affichée au-dessus des
 * boutons de réponse. « Page 8 » obligeait l'élève à chercher sa question
 * parmi trois ou quatre ; l'image est exacte.
 *
 * Comme pour SÉSAME, la conversion traduit, elle ne réécrit pas. Trois règles :
 *
 * 1. Seule une question « CONCORDANT / DOCUMENTÉ » entre servable. « À
 *    REVOIR », un écart avec le corrigé officiel, une clé absente ou des
 *    propositions perdues à la transcription la mettent en relecture, avec le
 *    motif du référentiel. Les sujets scientifiques en ont beaucoup : leurs
 *    formules sont des images dans le PDF, absentes de la transcription.
 * 2. Trois formes de questions : QCM (une lettre), affirmation vrai/faux
 *    (Puissance Alpha, réponse V ou F), et problème rédigé (GEIPI, réponse en
 *    clair) — ce dernier part en correction manuelle avec la réponse attendue.
 * 3. Les affirmations et sous-questions d'un même exercice forment un bloc :
 *    tirées ensemble, notées ensemble (barème Puissance Alpha, plancher GEIPI).
 */

const SOURCE = process.argv[2];
const SORTIE = process.argv[3];
const options = process.argv.slice(4);
const SUJETS = new Map();
const CAPTURES = new Set();
for (let i = 0; i < options.length; i++) {
  if (options[i] === "--captures") {
    CAPTURES.add(String(options[i + 1] ?? "").toUpperCase());
    options.splice(i, 2);
    i -= 1;
    continue;
  }
  if (options[i] !== "--sujet") continue;
  const [id, plage] = String(options[i + 1] ?? "").split("=");
  const [premiere, derniere] = (plage ?? "").split("-").map(Number);
  if (!id || !premiere || !derniere) {
    console.error(`--sujet ${options[i + 1]} : attendu ÉPREUVE=premiere-derniere`);
    process.exit(1);
  }
  SUJETS.set(id.toUpperCase(), Array.from({ length: derniere - premiere + 1 }, (_, k) => premiere + k));
  options.splice(i, 2);
  i -= 1;
}
const RETENUES = new Set(options.map((x) => x.toUpperCase()));
const pageSujet = (epreuveId, n) => `${epreuveId}-page-${String(n).padStart(2, "0")}.png`;
if (!SOURCE || !SORTIE) {
  console.error("Usage : convertir-referentiel-ingenieurs.mjs <referentiel.csv> <dossier-sortie> [ÉPREUVE…]");
  process.exit(1);
}

const PERIODE = process.env.PERIODE ?? "NOEL26";

/** Épreuve du référentiel → identifiant de la nomenclature (`epreuves-cb.ts`). */
const EPREUVES = {
  "Advance anglais": `ADV-ANG-${PERIODE}`,
  "Avenir anglais": `AV-ANG-${PERIODE}`,
  "Avenir NSI": `AV-NSI-${PERIODE}`,
  "Avenir PC": `AV-PHY-${PERIODE}`,
  "Avenir SI": `AV-SI-${PERIODE}`,
  "Avenir SVT": `AV-SVT-${PERIODE}`,
  "Geipi PC": `GE-PHY-${PERIODE}`,
  "Puissance Alpha PC": `PA-PHY-${PERIODE}`,
};

const COLONNES = [
  "id_question", "epreuve_id", "ordre", "bloc_id", "type", "enonce_commun", "enonce",
  "proposition_a", "proposition_b", "proposition_c", "proposition_d", "proposition_e",
  "cle", "points", "chapitre", "sous_chapitre", "notions", "travail_a_realiser", "methode",
  "auto_correction", "retroaction",
  "retroaction_a", "retroaction_b", "retroaction_c", "retroaction_d", "retroaction_e",
  "fichier_image", "document_associe", "statut_extraction", "commentaire",
];

/**
 * Clés vérifiées sur le sujet (27/11/2026). Le référentiel marquait « À
 * REVOIR » toute question dont il n'avait pas pu lire les formules ; chaque
 * question de ces épreuves a été refaite à partir du PDF. Le doute levé, le
 * statut ne bloque plus.
 */
const CLES_VERIFIEES = new Set([
  `AV-PHY-${PERIODE}`,
  `PA-PHY-${PERIODE}`,
  // Anglais Advance : le référentiel s'écartait du corrigé officiel sur les
  // questions 45 à 60 (« ÉCART CORRIGÉ »). Confronté au sujet, c'est le
  // corrigé officiel qui se trompe — « her heart stopped » n'appelle pas
  // « besoin de soins médicaux », ni « went on ___ in protest » « rebellion » :
  // à partir de la question 45, la grille ne correspond plus aux questions.
  // Les clés du référentiel sont retenues.
  `ADV-ANG-${PERIODE}`,
  // Anglais Avenir : sans corrigé transmis (la « correction » est une grille
  // de cases cochées), les 45 clés du référentiel ont été confrontées une à
  // une au sujet ; toutes tiennent, la question 1 comprise.
  `AV-ANG-${PERIODE}`,
]);

/**
 * Titres de section collés à la dernière proposition qui les précède par la
 * transcription : « No correct answer Reading Comprehension ».
 */
const TITRES_DE_SECTION = /\s+(Reading Comprehension|Vocabulary)$/i;

/**
 * Pied de page du sujet collé à la dernière proposition d'une page :
 * « by Page 3 sur 8 https://… » (anglais Avenir).
 */
const PIED_DE_PAGE = /\s+Page\s+\d+(\s+sur\s+\d+)?(\s+\S*https?:\S*)?.*$/;

/**
 * Clés fausses dans le référentiel, et pourquoi. L'auteur ne voyait pas la
 * figure du pendule : l'axe y y est orienté vers le bas. Les retours par
 * proposition, écrits pour la mauvaise clé, sont écartés ; la correction est
 * réécrite.
 */
const CLES_CORRIGEES = {
  "AVE-PC-14": ["A", "L'axe y est orienté vers le bas (figure) : le poids, vertical descendant, s'écrit Px = 0 ; Py = +mg."],
  "AVE-PC-15": ["B", "La tension est dirigée de S vers O. Avec S en (−l sin α ; l cos α) et y vers le bas : Tx = T sin α = T cos(π/2 − α) et Ty = −T cos α = −T sin(π/2 − α)."],
  "AVE-PC-16": ["D", "Entre la position initiale et la verticale de O, l'acrobate descend de l − l cos α : W(P) = mgl(1 − cos α), positif car le poids est moteur."],
  "AVE-PC-19": ["C", "Mouvement circulaire uniforme : a = v²/l, donc v = √(a·l) = √(10 × 4,9) = 7 m·s⁻¹."],
};

/**
 * Le sujet Avenir numérote deux questions « 33 » : le référentiel a décalé la
 * suite d'un rang. La seconde est retirée de l'épreuve (EXCLUES) ; les
 * suivantes gardent le numéro du sujet, pour que l'élève les retrouve sur la
 * page.
 */
const NUMERO_DU_SUJET = {
  "AVE-PC-35": "34",
  "AVE-PC-36": "35",
  "AVE-PC-37": "36",
  "AVE-PC-38": "37",
  "AVE-PC-39": "38",
  "AVE-PC-40": "39",
};

/**
 * Questions écartées de l'épreuve, et pourquoi. Une question déjà importée
 * n'est pas effacée par leur absence : la retirer de la base reste un geste
 * à part (dépublication et retrait de l'épreuve blanche).
 */
const EXCLUES = {
  // Retour de test du 30/11/2026 : le sujet pose deux questions « 33 » ; la
  // seconde est retirée, la suite retrouve la numérotation du sujet.
  "AVE-PC-34": "Seconde question « 33 » du sujet Avenir : retirée.",
};

/**
 * Textes du référentiel abîmés à la transcription, rétablis d'après le sujet
 * (retour de test du 30/11/2026). La dernière proposition d'une question
 * emportait le texte qui la suit sur la page — introduction de l'exercice
 * suivant, phrase de contexte, numéro de page — et les formules images
 * avaient disparu (v₀, α, h ; I₁ = 10⁻¹⁰ USI). Le retour général, qui
 * recopiait la proposition abîmée, est réparé du même geste.
 */
const TEXTES_CORRIGES = {
  "AVE-PC-01": { D: "aucune proposition n’est correcte" },
  // La particule s'appelle X dans le sujet : sans elle, l'énoncé et les
  // propositions ne disaient plus de quoi on parle (retour de test, 02/12).
  "AVE-PC-02": {
    enonce: "La particule X émise et le type de désintégration associé sont :",
    A: "X est un électron et la désintégration est de type β⁻",
    B: "X est un positon et la désintégration est de type β⁺",
    C: "X est un noyau d’hélium et la désintégration est de type α",
    D: "X est un photon et la désintégration est de type γ",
  },
  // « met » était à la fois dans l'énoncé et dans les propositions.
  "ADV-ENG-33": { enonce: "Do you know my brother John? No, ____________ him before." },
  "AVE-PC-06": { B: "500 jours" },
  "AVE-PC-07": { D: "la désintégration cesse après deux demi-vies" },
  "AVE-PC-12": {
    A: "Une augmentation de v₀ augmente la portée mais rend l’influence de α négligeable",
    B: "Une variation de α modifie la portée uniquement si v₀ est constant",
    C: "Une augmentation de v₀, une optimisation de α et une augmentation de h contribuent toutes à accroître la portée",
    D: "Une augmentation de h n’a aucun effet sur la portée si v₀ et α sont constants",
  },
  "AVE-PC-17": { D: "Centrifuge" },
  "AVE-PC-25": { D: "Uniquement des ondes qui ne peuvent pas se propager dans le vide" },
  "AVE-PC-27": {
    D: "130 m",
    enonce:
      "Une source sonore immobile émet, dans toutes les directions, un son dont l’intensité sonore à 1 m de la source est I₁ = 10⁻¹⁰ USI. En supposant que le milieu de propagation n’influence pas l’atténuation des ondes, le capteur ne pourra plus détecter ce signal si sa distance à la source est :",
    correction:
      "Réponse D — 130 m. L’intensité décroît comme 1/r² : I(r) = I₁ × (1 m / r)². Le capteur ne détecte plus le signal quand I(r) < I₀ = 10⁻¹⁴ USI, soit r > √(I₁/I₀) = √(10⁴) = 100 m. Seule la distance de 130 m dépasse ce seuil.",
  },
  "AVE-PC-28": { D: "La 3ème loi de Newton" },
  // Anglais Advance : la grille de réponses va de A à E, et E vaut « No
  // correct answer ». Le sujet l'omet à partir de la question 45 (lecture,
  // puis 55 et 58) : on la rétablit, pour que chaque question offre le même
  // choix. Aucune clé ne change.
  ...Object.fromEntries(
    [45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 58].map((n) => [`ADV-ENG-${n}`, { E: "No correct answer" }]),
  ),
};

/** La dernière question du sujet Avenir, absente du référentiel à cause du décalage. */
const QUESTIONS_AJOUTEES = [
  {
    depuis: "AVE-PC-40",
    "ID question": "AVE-PC-41",
    "N° question": "41",
    "Page du PDF": "16",
    numeroSujet: "40",
    "Énoncé / propositions transcrits": "40- L’expression de l’intensité du courant dans le circuit lors de sa décharge est alors : A) B) C) D)",
    "Réponse de référence": "C",
    correction:
      "Réponse C. Pendant la décharge, i = C·dUC/dt' = −(E/R')·e^(−t'/R'C) : le courant circule en sens inverse de celui de la charge, d'où le signe moins.",
  },
];

const txt = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const ROMAINS = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6 };

/**
 * Le retour d'une proposition, sans son habillage : « La proposition A ne
 * satisfait pas la règle ciblée. » ouvre chaque retour faux et n'apprend
 * rien ; la méthode, répétée à la fin de chacun, a sa propre colonne.
 */
function retourPropre(brut) {
  return txt(brut)
    .replace(/^La proposition [A-E] ne satisfait pas la règle ciblée\.\s*/i, "")
    .replace(/\s*Méthode\s*:.*$/i, "")
    .trim();
}

const lignes = (() => {
  // Lu comme texte UTF-8, sans le BOM : en octets, SheetJS prendrait le CSV
  // pour du Latin-1 et l'en-tête « ID question » porterait le BOM.
  const texte = readFileSync(SOURCE, "utf8").replace(/^\uFEFF/, "");
  const classeur = XLSX.read(texte, { type: "string", FS: ";", raw: false });
  return XLSX.utils.sheet_to_json(classeur.Sheets[classeur.SheetNames[0]], { defval: "", raw: false });
})();

for (const ajout of QUESTIONS_AJOUTEES) {
  const modele = lignes.find((l) => txt(l["ID question"]) === ajout.depuis);
  if (!modele) continue;
  const { depuis: _depuis, numeroSujet, correction, ...champs } = ajout;
  void _depuis;
  lignes.push({
    ...modele,
    ...champs,
    "Contrôle / statut": "CONCORDANT / DOCUMENTÉ",
    "Feedback général élève": correction,
    ...Object.fromEntries(["A", "B", "C", "D", "E"].map((x) => [`Feedback réponse ${x}`, ""])),
    __numeroSujet: numeroSujet,
  });
}

/**
 * Corrections rédigées question par question, quand celles du référentiel ne
 * disent rien (retour de la responsable, 30/11/2026 : en physique Avenir, 132
 * retours sur 140 étaient la même phrase passe-partout). Un fichier JSON par
 * épreuve dans scripts/corrections/ : pour chaque question, la correction
 * (raisonnement et calcul), l'erreur que révèle chaque mauvaise réponse, et
 * la notion à reprendre. Elles remplacent celles du référentiel ; la clé ne
 * change pas.
 */
const DOSSIER_CORRECTIONS = join(dirname(fileURLToPath(import.meta.url)), "corrections");
const CORRECTIONS_REDIGEES = Object.fromEntries(
  (existsSync(DOSSIER_CORRECTIONS) ? readdirSync(DOSSIER_CORRECTIONS) : [])
    .filter((f) => f.endsWith(".json"))
    .flatMap((f) => JSON.parse(readFileSync(join(DOSSIER_CORRECTIONS, f), "utf8")))
    .map((e) => [e.id, e]),
);

/**
 * Méthodes rédigées question par question, pour les épreuves dont les
 * corrections restent celles du référentiel (GEIPI, Puissance Alpha) : un
 * fichier JSON par épreuve dans scripts/methodes/, { id: méthode }. Rangées à
 * part pour qu'une méthode seule n'efface pas la correction et les erreurs
 * qu'une entrée de scripts/corrections/ remplacerait.
 */
const DOSSIER_METHODES = join(dirname(fileURLToPath(import.meta.url)), "methodes");
const METHODES_REDIGEES = Object.assign(
  {},
  ...(existsSync(DOSSIER_METHODES) ? readdirSync(DOSSIER_METHODES) : [])
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(join(DOSSIER_METHODES, f), "utf8"))),
);

for (let i = lignes.length - 1; i >= 0; i--) {
  if (EXCLUES[txt(lignes[i]["ID question"])]) lignes.splice(i, 1);
}
for (const l of lignes) {
  const correction = TEXTES_CORRIGES[txt(l["ID question"])];
  if (!correction) continue;
  let retour = txt(l["Feedback général élève"]);
  for (const x of ["A", "B", "C", "D", "E"]) {
    if (!correction[x]) continue;
    const abimee = txt(l[`Proposition ${x}`]);
    if (abimee && retour.includes(abimee)) retour = retour.replace(abimee, correction[x]);
    l[`Proposition ${x}`] = correction[x];
  }
  if (correction.enonce) l["Énoncé / propositions transcrits"] = correction.enonce;
  l["Feedback général élève"] = correction.correction ?? retour;
}

const sortie = [];
const parEpreuve = new Map();
const reserves = [];

for (const l of lignes) {
  const id = txt(l["ID question"]);
  const epreuveId = EPREUVES[txt(l["Épreuve"])];
  if (!id || !epreuveId) continue;
  if (RETENUES.size && !RETENUES.has(epreuveId)) continue;

  const numero = txt(l["N° question"]);
  const sous = txt(l["Sous-question"]);
  const statut = txt(l["Contrôle / statut"]);
  const correctionCle = CLES_CORRIGEES[id];
  const reponse = correctionCle ? correctionCle[0] : txt(l["Réponse de référence"]);
  const propositions = ["A", "B", "C", "D", "E"].map((x) =>
    txt(l[`Proposition ${x}`]).replace(TITRES_DE_SECTION, "").replace(PIED_DE_PAGE, ""),
  );
  const nbPropositions = propositions.filter(Boolean).length;

  // Forme de la question.
  const vraiFaux = /^[VF]$/i.test(reponse);
  const redigee = !vraiFaux && !/^[A-E]$/i.test(reponse) && nbPropositions === 0 && Boolean(reponse);
  const type = vraiFaux ? "vrai_faux" : redigee ? "redaction" : "choix_unique";

  // Position et exercice : « 1 » ; « 1.2 » pour l'affirmation b de
  // l'exercice 1 ; « 2.3 » pour la question II-3 de GEIPI.
  const exercice = ROMAINS[numero] ?? Number(numero);
  const rangSous = /^[a-z]$/i.test(sous) ? sous.toLowerCase().charCodeAt(0) - 96 : Number(sous) || 0;
  // Au-delà de 9 sous-questions, « 1.10 » vaudrait 1.1 et passerait juste
  // après la première (GEIPI physique I-10, retour de test) : la dixième
  // devient 1.91, la onzième 1.92, toujours après la neuvième.
  const ordre = rangSous
    ? rangSous < 10
      ? `${exercice}.${rangSous}`
      : `${exercice}.9${rangSous - 9}`
    : String(exercice);
  const blocId = rangSous ? `${epreuveId}-EX${String(exercice).padStart(2, "0")}` : "";

  // Avec le sujet en dossier, une formule perdue n'empêche plus de servir la
  // question : l'élève la lit sur la page. Restent les doutes sur la clé.
  const pages = SUJETS.get(epreuveId);
  const formulesPerdues =
    txt(l["Formules / schémas"]).startsWith("OUI") ||
    (type === "choix_unique" && nbPropositions < 2);
  const renvoiAuSujet = Boolean(pages) && formulesPerdues && type !== "redaction";

  // Ce qui empêche de servir la question telle quelle.
  const motifs = [];
  if (statut !== "CONCORDANT / DOCUMENTÉ" && !CLES_VERIFIEES.has(epreuveId)) {
    motifs.push(`Référentiel : ${statut}.`);
  }
  if (!reponse) motifs.push("Pas de réponse de référence.");
  if (!pages && type === "choix_unique" && nbPropositions < 2) {
    motifs.push("Propositions perdues à la transcription (formules du PDF) : à compléter.");
  }
  if (!pages && txt(l["Formules / schémas"]).startsWith("OUI")) {
    motifs.push("Formules ou figures à contrôler sur le PDF.");
  }
  const point = txt(l["Point à contrôler"]);
  if (point && !CLES_VERIFIEES.has(epreuveId)) motifs.push(point);
  const servable = motifs.length === 0;
  if (!servable) reserves.push(`${id} — ${motifs.join(" ")}`);

  // Une question QCM dont les propositions ont disparu garde quatre cases à
  // compléter en relecture : l'import refuse une question sans propositions.
  // Une question renvoyée au sujet se répond par sa lettre, autant de lettres
  // que le sujet propose (quatre au moins).
  const lettres = ["A", "B", "C", "D", "E"].slice(0, Math.max(4, nbPropositions));
  const propositionsServies = renvoiAuSujet
    ? ["A", "B", "C", "D", "E"].map((x) => (lettres.includes(x) ? x : ""))
    : type === "choix_unique" && nbPropositions < 2
      ? ["(à compléter)", "(à compléter)", "(à compléter)", "(à compléter)", ""]
      : propositions;
  const page = txt(l["Page du PDF"]);
  // Le début de l'énoncé, avant les propositions et sans son numéro, guide
  // l'élève ; les formules qu'il a perdues sont sur la page citée.
  const numeroSujet = l.__numeroSujet ?? NUMERO_DU_SUJET[id] ?? numero;
  // La transcription recopie les propositions à la suite de l'énoncé : elles
  // ont leurs propres colonnes, et l'écran les affiche déjà en boutons.
  const amorce = txt(l["Énoncé / propositions transcrits"])
    .split(/\s+[Aa][.)]\s/)[0]
    .replace(/^\d+\s*[-–.)]\s*/, "");
  const ouEstCe = `${page ? `page ${page}` : "le sujet"}`;
  // La question découpée dans le sujet : l'image porte l'énoncé exact.
  const capture =
    renvoiAuSujet && CAPTURES.has(epreuveId) ? `${epreuveId}-${id.split("-").pop()}.png` : "";
  const enonce = capture
    ? type === "vrai_faux"
      ? `Exercice ${exercice}, affirmation ${sous} : vraie ou fausse ?`
      : `Question ${numeroSujet} du sujet.`
    : !renvoiAuSujet
    ? nbPropositions >= 2
      ? amorce
      : txt(l["Énoncé / propositions transcrits"])
    : type === "vrai_faux"
      ? // L'affirmation transcrite a perdu ses valeurs, et emporte souvent le
        // texte de l'affirmation suivante : on la lit sur le sujet.
        `Exercice ${exercice}, affirmation ${sous} — dans le sujet, ${ouEstCe}. Vraie ou fausse ?`
      : `Question ${numeroSujet} du sujet, ${ouEstCe} — ${amorce} (formules et propositions dans le sujet)`;

  const ecrite = CORRECTIONS_REDIGEES[id];
  const retours = ecrite
    ? ["A", "B", "C", "D", "E"].map((x) => txt(ecrite.erreurs?.[x]))
    : correctionCle
    ? ["", "", "", "", ""]
    : type === "vrai_faux"
      ? [txt(l["Feedback Vrai"]), txt(l["Feedback Faux"]), "", "", ""]
      : ["A", "B", "C", "D", "E"].map((x) => retourPropre(l[`Feedback réponse ${x}`]));

  const correction = ecrite
    ? txt(ecrite.correction)
    : correctionCle
    ? `Réponse ${correctionCle[0]}. ${correctionCle[1]}`
    : txt(l["Feedback général élève"]);
  const ligne = {
    id_question: id,
    epreuve_id: epreuveId,
    ordre,
    bloc_id: blocId,
    type,
    enonce_commun: "",
    // « Exercice I-1 : … » devient « I-1 — … », comme en maths GEIPI : le
    // numéro suffit, l'exercice est déjà nommé en tête de page.
    enonce: enonce.replace(/^Exercice ([IVX]+-\d+) : /, "$1 — "),
    proposition_a: type === "vrai_faux" ? "" : propositionsServies[0],
    proposition_b: type === "vrai_faux" ? "" : propositionsServies[1],
    proposition_c: type === "vrai_faux" ? "" : propositionsServies[2],
    proposition_d: type === "vrai_faux" ? "" : propositionsServies[3],
    proposition_e: type === "vrai_faux" ? "" : propositionsServies[4],
    cle: vraiFaux ? (/^V$/i.test(reponse) ? "VRAI" : "FAUX") : redigee ? "" : reponse.toUpperCase(),
    points: "",
    // Hiérarchie du bilan : le thème du référentiel est le domaine ; la
    // notion précise, le chapitre. En sciences, les deux coïncident.
    chapitre: txt(l["Thème / chapitre"]) || txt(l["Épreuve"]),
    sous_chapitre: txt(l["Notion précise"]),
    notions: txt(l["Compétence évaluée"]),
    travail_a_realiser: ecrite?.reprendre ? txt(ecrite.reprendre) : txt(l["Révision ciblée"]),
    // Une méthode rédigée question par question remplace le « Point
    // méthode » du référentiel, souvent le même pour tout un exercice. Ses
    // étapes sont sur des lignes distinctes : on garde les retours à la ligne.
    methode: ecrite?.methode
      ? String(ecrite.methode).trim()
      : METHODES_REDIGEES[id]
        ? String(METHODES_REDIGEES[id]).trim()
        : txt(l["Point méthode"]),
    auto_correction: redigee ? "NON" : "OUI",
    // La réponse attendue d'un problème rédigé, sauf si la correction la
    // donne déjà.
    retroaction:
      redigee && !correction.includes(reponse)
        ? `Réponse attendue : ${reponse}. ${correction}`.trim()
        : correction,
    retroaction_a: retours[0],
    retroaction_b: retours[1],
    retroaction_c: retours[2],
    retroaction_d: retours[3],
    retroaction_e: retours[4],
    fichier_image: capture,
    document_associe: pages ? pages.map((n) => pageSujet(epreuveId, n)).join("|") : "",
    statut_extraction: servable ? "OK" : "À VÉRIFIER",
    commentaire: [
      ...motifs,
      CLES_VERIFIEES.has(epreuveId) ? "Clé vérifiée sur le sujet le 27/11/2026." : "",
      correctionCle ? `Clé corrigée (référentiel : ${txt(l["Réponse de référence"])}).` : "",
    ]
      .filter(Boolean)
      .join(" "),
  };
  sortie.push(ligne);
  const e = parEpreuve.get(epreuveId) ?? { total: 0, servables: 0, types: {} };
  e.total += 1;
  if (servable) e.servables += 1;
  e.types[type] = (e.types[type] ?? 0) + 1;
  parEpreuve.set(epreuveId, e);
}

mkdirSync(SORTIE, { recursive: true });
const classeur = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(classeur, XLSX.utils.json_to_sheet(sortie, { header: COLONNES }), "questions");
const nom = `INGENIEURS-${PERIODE}${RETENUES.size ? `-${[...RETENUES].join("-")}` : ""}`;
writeFileSync(join(SORTIE, `${nom}.xlsx`), XLSX.write(classeur, { type: "buffer", bookType: "xlsx" }));
writeFileSync(join(SORTIE, `${nom}-relecture.txt`), reserves.join("\n"), "utf8");

console.log("épreuve            total  servables  relecture  types");
for (const [id, e] of parEpreuve) {
  console.log(
    `${id.padEnd(18)} ${String(e.total).padStart(5)}  ${String(e.servables).padStart(9)}  ${String(e.total - e.servables).padStart(9)}  ${JSON.stringify(e.types)}`,
  );
}
console.log(`\nTOTAL : ${sortie.length} questions → ${join(SORTIE, `${nom}.xlsx`)}`);
