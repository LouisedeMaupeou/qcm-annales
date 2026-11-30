import { test } from "node:test";
import assert from "node:assert/strict";
import { comparerQuestion, libelleCle, type QuestionEditable } from "./modifications-question.ts";

const base: QuestionEditable = {
  enonce: "Combien vaut 2 + 2 ?",
  enonceCommun: null,
  chapitre: "Calcul",
  sousChapitre: null,
  correction: "On additionne.",
  aReprendre: null,
  methode: null,
  statut: "publie",
  imageUrl: null,
  propositions: [
    { id: "a", texte: "3", correcte: false, retroaction: "Erreur de retenue." },
    { id: "b", texte: "4", correcte: true, retroaction: null },
    { id: "c", texte: "5", correcte: false, retroaction: null },
  ],
};

test("rien ne change : aucune ligne, pas de recorrection", () => {
  const r = comparerQuestion(base, structuredClone(base));
  assert.deepEqual(r.lignes, []);
  assert.equal(r.cleChangee, false);
});

test("vide, espaces et absent se valent", () => {
  const apres = { ...structuredClone(base), sousChapitre: "  ", correction: "On additionne.\r\n" };
  assert.deepEqual(comparerQuestion(base, apres).lignes, []);
});

test("un texte modifié est journalisé avec la lettre de la proposition", () => {
  const apres = structuredClone(base);
  apres.propositions[2].texte = "6";
  apres.propositions[0].retroaction = "Tu as retiré au lieu d'ajouter.";
  const r = comparerQuestion(base, apres);
  assert.deepEqual(
    r.lignes.map((l) => l.champ),
    ["proposition A — erreur", "proposition C — texte"],
  );
  assert.equal(r.cleChangee, false);
});

test("une bonne réponse changée déclenche la recorrection", () => {
  const apres = structuredClone(base);
  apres.propositions[1].correcte = false;
  apres.propositions[2].correcte = true;
  const r = comparerQuestion(base, apres);
  assert.equal(r.cleChangee, true);
  assert.deepEqual(r.lignes.at(-1), { champ: "bonne réponse", avant: "B", apres: "C" });
});

test("libellé d'une clé multiple ou vide", () => {
  const p = structuredClone(base.propositions);
  p[0].correcte = true;
  assert.equal(libelleCle(p), "A+B");
  assert.equal(libelleCle(p.map((x) => ({ ...x, correcte: false }))), "aucune");
});
