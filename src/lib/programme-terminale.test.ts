import { test } from "node:test";
import assert from "node:assert/strict";
import { chapitreDuProgramme, nomMatiere } from "./bilan-cb.ts";

test("programme : les libellés des concours se rejoignent", () => {
  for (const l of ["Mouvement circulaire", "Dynamique", "Chute de bouée", "Mouvement parabolique"]) {
    assert.equal(chapitreDuProgramme("PHY", l).libelle, "Mécanique : mouvement et lois de Newton");
  }
  assert.equal(chapitreDuProgramme("ANG", "Grammar & usage").libelle, "Grammaire");
  assert.equal(chapitreDuProgramme("ANG", "grammaire").libelle, "Grammaire");
  assert.equal(chapitreDuProgramme("MAT", "Convexité").libelle, "Dérivation et convexité");
});

test("programme : la gravité suit le chapitre", () => {
  assert.equal(chapitreDuProgramme("MAT", "Puissances").gravite, "socle");
  assert.equal(chapitreDuProgramme("MAT", "Suites").gravite, "coeur");
  assert.equal(chapitreDuProgramme("MAT", "Géométrie complexe").gravite, "complement");
  assert.equal(chapitreDuProgramme("ANG", "Vocabulary & collocations").gravite, "complement");
});

test("programme : un libellé inconnu reste à part, compté cœur", () => {
  assert.deepEqual(chapitreDuProgramme("MAT", "Arithmétique"), { libelle: "Arithmétique", gravite: "coeur" });
  assert.deepEqual(chapitreDuProgramme("FR", "Orthographe"), { libelle: "Orthographe", gravite: "coeur" });
});

test("programme : nom de la matière d'après le code", () => {
  assert.equal(nomMatiere("MAT"), "Mathématiques");
  assert.equal(nomMatiere("phy"), "Physique-Chimie");
  assert.equal(nomMatiere("FR"), "FR");
});

import { planDeTravail, planParMatiere, type ReponseAnalysee } from "./bilan-cb.ts";

const reponse = (epreuve: string, matiere: string, numero: number, domaine: string, statut: ReponseAnalysee["statut"] = "incorrecte"): ReponseAnalysee => ({
  epreuve, matiere, numero, domaine, chapitre: null, notion: `notion ${domaine} ${numero}`, statut,
  retourReponse: null, methode: null, travail: null,
});

test("plan par matière : les concours se regroupent par chapitre du programme", () => {
  const reponses = [
    reponse("Avenir — Physique-Chimie", "PHY", 1, "Mouvement circulaire"),
    reponse("Avenir — Physique-Chimie", "PHY", 2, "Satellites et mécanique"),
    reponse("Avenir — Physique-Chimie", "PHY", 3, "Radioactivité"),
    reponse("Avenir — Physique-Chimie", "PHY", 4, "Radioactivité"),
    reponse("Avenir — Physique-Chimie", "PHY", 5, "Radioactivité"),
    reponse("Puissance Alpha — Physique-Chimie", "PHY", 1, "Dynamique"),
    reponse("Puissance Alpha — Physique-Chimie", "PHY", 2, "Chute de bouée", "correcte"),
  ];
  const [plan] = planParMatiere(reponses);
  assert.equal(plan.epreuve, "Physique-Chimie — Avenir, Puissance Alpha");
  // Mécanique : 3 fautes × 2 = 6 ; radioactivité : 3 × 1 = 3.
  assert.deepEqual(plan.points.map((p) => [p.libelle, p.fautes]), [
    ["Mécanique : mouvement et lois de Newton", 3],
    ["Radioactivité", 3],
  ]);
  assert.equal(plan.points[0].precision, "Cœur de terminale · Avenir, Puissance Alpha");
  // Exemples de deux concours différents, avec leur source.
  assert.deepEqual(plan.points[0].detail.map((f) => f.source), ["Avenir", "Puissance Alpha"]);
  assert.equal(plan.nature, "a_reprendre");
  assert.equal(plan.posees, 7);
});

test("plan par matière : le socle passe devant à fautes égales", () => {
  const reponses = [
    reponse("Avenir — Mathématiques", "MAT", 1, "Suites"),
    reponse("Avenir — Mathématiques", "MAT", 2, "Suites"),
    reponse("GEIPI Polytech — Mathématiques", "MAT", 1, "Calcul"),
    reponse("GEIPI Polytech — Mathématiques", "MAT", 2, "Puissances"),
  ];
  const [plan] = planParMatiere(reponses);
  assert.deepEqual(plan.points.map((p) => p.libelle), ["Calcul et équations", "Suites"]);
});

test("plan par matière : une seule épreuve garde le plan par épreuve", () => {
  const reponses = [
    reponse("SÉSAME — Anglais", "ANG", 1, "Grammaire"),
    reponse("SÉSAME — Anglais", "ANG", 2, "Grammaire"),
    reponse("SÉSAME — Anglais", "ANG", 3, "Grammaire"),
  ];
  // Le même plan, complété des repères du bilan (questions posées, notions,
  // à reprendre, tendance) : on les retire pour comparer.
  const REPERES = ["posees", "notions", "aReprendre", "tendance"];
  const sansReperes = (plans: ReturnType<typeof planDeTravail>) =>
    JSON.parse(JSON.stringify(plans, (cle, valeur) => (REPERES.includes(cle) ? undefined : valeur)));
  assert.deepEqual(sansReperes(planParMatiere(reponses)), sansReperes(planDeTravail(reponses)));
  assert.equal(planParMatiere(reponses)[0].points[0].posees, 3);
});

import { FICHES_CHAPITRE } from "./fiches-chapitre.ts";
import { PROGRAMME } from "./bilan-cb.ts";

test("fiches : chaque chapitre du programme a sa fiche, et rien de plus", () => {
  const chapitres = Object.values(PROGRAMME).flat().map((c) => c.libelle).sort();
  assert.deepEqual(Object.keys(FICHES_CHAPITRE).sort(), chapitres);
  for (const [libelle, f] of Object.entries(FICHES_CHAPITRE)) {
    assert.ok(f.savoir.length >= 3 && f.methode.length >= 3 && f.piege && f.plan && f.test, libelle);
  }
});
