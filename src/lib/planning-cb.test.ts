import { test } from "node:test";
import assert from "node:assert/strict";
import { memeInstant, validerPlanning, type LignePlanning } from "./planning-cb.ts";

const ligne = (extra: Partial<LignePlanning>): LignePlanning => ({
  id: "e1",
  nom: "Avenir — Maths",
  publiee: false,
  debutSaisi: "2026-12-10T09:00",
  debut: "2026-12-10T08:00:00.000Z",
  finSaisi: "2026-12-10T12:00",
  fin: "2026-12-10T11:00:00.000Z",
  ...extra,
});

test("planning : une fenêtre ordinaire est valide", () => {
  assert.deepEqual(validerPlanning([ligne({})]), []);
});

test("planning : une fenêtre qui finit avant de commencer est refusée, épreuve nommée", () => {
  const erreurs = validerPlanning([
    ligne({ debut: "2026-12-10T11:00:00.000Z", fin: "2026-12-10T08:00:00.000Z" }),
  ]);
  assert.equal(erreurs.length, 1);
  assert.match(erreurs[0], /Avenir — Maths/);
  assert.match(erreurs[0], /avant de commencer/);
});

test("planning : ouverture et fermeture identiques sont refusées", () => {
  const meme = "2026-12-10T08:00:00.000Z";
  assert.equal(validerPlanning([ligne({ debut: meme, fin: meme })]).length, 1);
});

test("planning : une date saisie mais illisible est une erreur, pas un champ vide", () => {
  const erreurs = validerPlanning([ligne({ debutSaisi: "demain", debut: null })]);
  assert.equal(erreurs.length, 1);
  assert.match(erreurs[0], /ouverture est illisible/);
});

test("planning : un brouillon peut rester sans dates", () => {
  const vide = ligne({ debutSaisi: "", debut: null, finSaisi: "", fin: null });
  assert.deepEqual(validerPlanning([vide]), []);
});

test("planning : une épreuve publiée a besoin de ses deux dates", () => {
  const publiee = ligne({ publiee: true, finSaisi: "", fin: null });
  const erreurs = validerPlanning([publiee]);
  assert.equal(erreurs.length, 1);
  assert.match(erreurs[0], /publiée/);
});

test("planning : toutes les erreurs sont rendues, pas seulement la première", () => {
  const erreurs = validerPlanning([
    ligne({ id: "a", nom: "A", debut: "2026-12-10T11:00:00.000Z", fin: "2026-12-10T08:00:00.000Z" }),
    ligne({ id: "b", nom: "B", publiee: true, debutSaisi: "", debut: null }),
  ]);
  assert.equal(erreurs.length, 2);
});

test("planning : même instant, quel que soit le format rendu par la base", () => {
  assert.equal(memeInstant("2026-12-01T08:00:00+00:00", "2026-12-01T08:00:00.000Z"), true);
  assert.equal(memeInstant("2026-12-01T08:00:00+00:00", "2026-12-01T08:01:00.000Z"), false);
  assert.equal(memeInstant(null, null), true);
  assert.equal(memeInstant(null, "2026-12-01T08:00:00.000Z"), false);
});
