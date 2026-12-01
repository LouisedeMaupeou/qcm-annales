import { test } from "node:test";
import assert from "node:assert/strict";
import { appliquerDerogation, lireDerogation, tiersTemps } from "./derogation-cb.ts";

const epreuve = {
  id: "e1",
  duree_minutes: 180,
  fenetre_debut: "2026-12-20T08:00:00.000Z",
  fenetre_fin: "2026-12-20T18:00:00.000Z",
  regles: { plancher_par_bloc: true, reponses_maximum: 30 } as Record<string, unknown>,
};

test("dérogation : seules les colonnes renseignées changent", () => {
  const d = lireDerogation({ duree_minutes: 240, fenetre_debut: null, fenetre_fin: null, reponses_maximum: null });
  const e = appliquerDerogation(epreuve, d);
  assert.equal(e.duree_minutes, 240);
  // Le temps accordé en plus repousse aussi la fermeture (1 h ici).
  assert.equal(e.fenetre_fin, "2026-12-20T19:00:00.000Z");
  assert.deepEqual(e.regles, epreuve.regles);
  // L'épreuve d'origine n'est pas touchée.
  assert.equal(epreuve.duree_minutes, 180);
});

test("dérogation : fenêtre propre et réponses comptées", () => {
  const e = appliquerDerogation(epreuve, {
    dureeMinutes: null,
    fenetreDebut: "2026-12-27T08:00:00.000Z",
    fenetreFin: "2026-12-27T18:00:00.000Z",
    reponsesMaximum: 20,
  });
  assert.equal(e.fenetre_debut, "2026-12-27T08:00:00.000Z");
  assert.equal(e.fenetre_fin, "2026-12-27T18:00:00.000Z");
  assert.deepEqual(e.regles, { plancher_par_bloc: true, reponses_maximum: 20 });
});

test("dérogation : aucune, l'épreuve telle quelle", () => {
  assert.equal(appliquerDerogation(epreuve, null), epreuve);
  assert.equal(lireDerogation(null), null);
});

test("tiers-temps : un tiers en plus, à la minute supérieure", () => {
  assert.equal(tiersTemps(180), 240);
  assert.equal(tiersTemps(30), 40);
  assert.equal(tiersTemps(45), 60);
  assert.equal(tiersTemps(50), 67);
});

test("tiers-temps sans fenêtre propre : la fin du créneau recule d'autant", () => {
  const creneau = {
    duree_minutes: 90,
    fenetre_debut: "2027-01-02T08:00:00.000Z",
    fenetre_fin: "2027-01-02T09:30:00.000Z",
    regles: {},
  };
  const d = appliquerDerogation(creneau, { dureeMinutes: 120, fenetreDebut: null, fenetreFin: null, reponsesMaximum: null });
  assert.equal(d.duree_minutes, 120);
  assert.equal(d.fenetre_fin, "2027-01-02T10:00:00.000Z");
  // Une fenêtre propre l'emporte, telle quelle.
  const f = appliquerDerogation(creneau, { dureeMinutes: 120, fenetreDebut: null, fenetreFin: "2027-01-02T12:00:00.000Z", reponsesMaximum: null });
  assert.equal(f.fenetre_fin, "2027-01-02T12:00:00.000Z");
});
