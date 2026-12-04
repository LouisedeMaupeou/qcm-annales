import { test } from "node:test";
import assert from "node:assert/strict";
import {
  baremeOfficiel,
  decoderEpreuveId,
  dureeOfficielle,
  libelleEpreuveImportee,
} from "./epreuves-cb.ts";

test("décode un identifiant avec session", () => {
  assert.deepEqual(decoderEpreuveId("AV-MAT-TOUS26"), {
    concours: "Avenir",
    matiere: "Mathématiques",
    session: "TOUS26",
  });
});

test("décode un identifiant sans session", () => {
  assert.deepEqual(decoderEpreuveId("SES-ADOC"), {
    concours: "SÉSAME",
    matiere: "Analyse documentaire",
    session: null,
  });
});

test("une nouvelle session se décode sans toucher au code", () => {
  const decodee = decoderEpreuveId("AV-MAT-NOEL27");
  assert.equal(decodee?.concours, "Avenir");
  assert.equal(decodee?.session, "NOEL27");
});

test("refuse un concours inconnu plutôt que de deviner", () => {
  assert.equal(decoderEpreuveId("XX-MAT-TOUS26"), null);
});

test("refuse une matière inconnue", () => {
  assert.equal(decoderEpreuveId("AV-ZZZ-TOUS26"), null);
});

test("refuse un identifiant sans matière", () => {
  assert.equal(decoderEpreuveId("AV"), null);
});

test("la casse et les espaces n'empêchent pas la lecture", () => {
  assert.equal(decoderEpreuveId("  ses-fr-s2  ")?.matiere, "Français");
});

test("durée officielle : connue pour une épreuve du tableau §3", () => {
  assert.equal(dureeOfficielle("SÉSAME", "Analyse documentaire"), 120);
  assert.equal(dureeOfficielle("Avenir", "Mathématiques"), 90);
});

test("durée officielle : null plutôt qu'une valeur inventée", () => {
  assert.equal(dureeOfficielle("Avenir", "Philosophie"), null);
  assert.equal(dureeOfficielle("Inconnu", "Mathématiques"), null);
});

test("barème Avenir : +3 / −1 / 0 en physique, 30 réponses sur 40", () => {
  const b = baremeOfficiel("Avenir", "Physique-Chimie");
  assert.equal(b?.pointsBonne, 3);
  assert.equal(b?.pointsMauvaise, -1);
  assert.equal(b?.pointsAbstention, 0);
  assert.equal(b?.regles.reponses_maximum, 30);
});

test("barème Avenir maths (Noël 2026) : +1 / −1, 45 réponses sur 60", () => {
  const b = baremeOfficiel("Avenir", "Mathématiques");
  assert.equal(b?.pointsBonne, 1);
  assert.equal(b?.pointsMauvaise, -1);
  assert.equal(b?.regles.reponses_maximum, 45);
});

test("barème GEIPI : plancher par exercice, que le triplet ne sait pas dire", () => {
  const b = baremeOfficiel("GEIPI Polytech", "Mathématiques");
  assert.equal(b?.regles.plancher_par_bloc, true);
  assert.equal(b?.regles.chrono_partage, "GEIPI");
});

test("barème Puissance Alpha : bonification et exercices au choix", () => {
  const b = baremeOfficiel("Puissance Alpha", "Mathématiques");
  assert.equal(b?.regles.bonification_bloc_complet, 1);
  // Sujet de Noël : hors fondamentaux, « les 4 premiers », pas les meilleurs.
  assert.deepEqual(b?.regles.blocs_au_choix, { obligatoires: 4, a_choisir: 4, selection: "premiers" });
});

test("barème Puissance Alpha physique (Noël 2026) : 6 exercices sur 7, les premiers", () => {
  const b = baremeOfficiel("Puissance Alpha", "Physique-Chimie");
  assert.deepEqual(b?.regles.blocs_au_choix, { obligatoires: 0, a_choisir: 6, selection: "premiers" });
});

test("analyse documentaire SÉSAME : tout ou rien, contrairement aux autres SÉSAME", () => {
  assert.equal(
    baremeOfficiel("SÉSAME", "Analyse documentaire")?.regles.tout_ou_rien_par_question,
    true,
  );
  assert.equal(
    baremeOfficiel("SÉSAME", "Français")?.regles.tout_ou_rien_par_question,
    undefined,
  );
});

test("barème : null pour un concours hors référentiel", () => {
  assert.equal(baremeOfficiel("Inconnu", "Mathématiques"), null);
});

test("filière non précisée : Puissance Alpha vise l'épreuve générale", () => {
  assert.equal(decoderEpreuveId("PA-MAT-TOUS26")?.matiere, "Mathématiques (générale)");
  assert.equal(decoderEpreuveId("PA-NSI-2022")?.matiere, "NSI (générale)");
});

test("les autres concours gardent le nom générique", () => {
  assert.equal(decoderEpreuveId("AV-MAT-TOUS26")?.matiere, "Mathématiques");
  // Advance n'a pas d'épreuve « générale » : son concours blanc l'est.
  assert.equal(decoderEpreuveId("ADV-MAT-OCT26")?.matiere, "Mathématiques");
});

test("durée officielle : connue sous le nom de filière retenu", () => {
  assert.equal(dureeOfficielle("Puissance Alpha", "Mathématiques (générale)"), 90);
});

test("libellé d'épreuve importée : PÉRIODE ANNÉE CONCOURS MATIÈRE", () => {
  assert.equal(libelleEpreuveImportee("SES-FR-NOEL26"), "NOËL 26 SÉSAME FRANÇAIS");
  assert.equal(
    libelleEpreuveImportee("SES-ADOC-NOEL26"),
    "NOËL 26 SÉSAME ANALYSE DOCUMENTAIRE",
  );
  assert.equal(libelleEpreuveImportee("AV-MAT-TOUS26"), "TOUSSAINT 26 AVENIR MATHÉMATIQUES");
});

test("libellé : un code de session sans période est rendu tel quel", () => {
  // Mieux vaut montrer « S2 » que d'inventer une date qu'il ne porte pas.
  assert.equal(libelleEpreuveImportee("SES-FR-S2"), "S2 SÉSAME FRANÇAIS");
});

test("libellé : sans session, concours et matière suffisent", () => {
  assert.equal(libelleEpreuveImportee("SES-DE"), "SÉSAME LV2 ALLEMAND");
});

test("libellé : un identifiant indéchiffrable n'en a pas", () => {
  assert.equal(libelleEpreuveImportee("XX-YY-NOEL26"), null);
});

test("barème Puissance Alpha anglais : ni bonification ni exercices au choix", () => {
  const b = baremeOfficiel("Puissance Alpha", "Anglais");
  assert.equal(b?.pointsBonne, 1);
  assert.equal(b?.pointsMauvaise, -0.5);
  assert.deepEqual(b?.regles, {});
});


test("matière affichée : sans « (générale) », les autres précisions restent", async () => {
  const { matiereAffichee } = await import("./epreuves-cb.ts");
  assert.equal(matiereAffichee("Mathématiques (générale)"), "Mathématiques");
  assert.equal(matiereAffichee("Physique-Chimie (générale)"), "Physique-Chimie");
  assert.equal(matiereAffichee("Mathématiques (spécialité)"), "Mathématiques (spécialité)");
  assert.equal(matiereAffichee("Anglais"), "Anglais");
});
