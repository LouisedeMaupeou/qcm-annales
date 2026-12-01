import { test } from "node:test";
import assert from "node:assert/strict";
import { construireAgenda, jourParis, libelleJour, type EpreuveAgenda } from "./agenda-cb.ts";

const epreuve = (id: string, extra: Partial<EpreuveAgenda>): EpreuveAgenda => ({
  id,
  concours: "Avenir",
  matiere: "Maths",
  dureeMinutes: 60,
  fenetreDebut: null,
  fenetreFin: null,
  statut: "a_composer",
  enCours: false,
  ...extra,
});

test("agenda : le jour est celui de Paris, pas celui de la machine", () => {
  // 23 h 30 UTC le 1er décembre = 0 h 30 à Paris le 2.
  assert.equal(jourParis("2026-12-01T23:30:00.000Z"), "2026-12-02");
  assert.equal(jourParis("2026-12-01T10:00:00.000Z"), "2026-12-01");
  // En été, UTC+2 : 22 h 30 UTC passe déjà au lendemain.
  assert.equal(jourParis("2026-07-14T22:30:00.000Z"), "2026-07-15");
});

test("agenda : libellé de jour en français", () => {
  assert.equal(libelleJour("2026-12-07"), "lundi 7 décembre");
  assert.equal(libelleJour("sans-date"), "Sans date limite");
});

test("agenda : à composer, rangé par jour de fermeture et par heure", () => {
  const agenda = construireAgenda([
    epreuve("c", { fenetreFin: "2026-12-27T22:59:00.000Z", matiere: "Physique" }),
    epreuve("a", { fenetreFin: "2026-12-10T16:00:00.000Z" }),
    epreuve("b", { fenetreFin: "2026-12-10T09:00:00.000Z" }),
  ]);
  assert.deepEqual(agenda.aComposer.map((j) => j.cle), ["2026-12-10", "2026-12-27"]);
  assert.deepEqual(agenda.aComposer[0].epreuves.map((e) => e.id), ["b", "a"]);
});

test("agenda : une fenêtre d'un mois n'est pas rangée sous son jour d'ouverture", () => {
  const agenda = construireAgenda([
    epreuve("noel", {
      fenetreDebut: "2026-11-27T08:00:00.000Z",
      fenetreFin: "2026-12-27T22:59:00.000Z",
    }),
  ]);
  assert.equal(agenda.aComposer.length, 1);
  assert.equal(agenda.aComposer[0].cle, "2026-12-27");
});

test("agenda : sans date limite, en dernier", () => {
  const agenda = construireAgenda([
    epreuve("libre", { fenetreFin: null }),
    epreuve("datee", { fenetreFin: "2026-12-05T10:00:00.000Z" }),
  ]);
  assert.deepEqual(agenda.aComposer.map((j) => j.cle), ["2026-12-05", "sans-date"]);
});

test("agenda : à venir, rangé par jour d'ouverture", () => {
  const agenda = construireAgenda([
    epreuve("b", { statut: "a_venir", fenetreDebut: "2026-12-12T08:00:00.000Z" }),
    epreuve("a", { statut: "a_venir", fenetreDebut: "2026-12-05T08:00:00.000Z" }),
  ]);
  assert.deepEqual(agenda.aVenir.map((j) => j.cle), ["2026-12-05", "2026-12-12"]);
  assert.equal(agenda.aComposer.length, 0);
});

test("agenda : passées, la plus récente d'abord ; remises et fermées ensemble", () => {
  const agenda = construireAgenda([
    epreuve("vieille", { statut: "fermee", fenetreFin: "2026-11-01T10:00:00.000Z" }),
    epreuve("recente", { statut: "terminee", fenetreFin: "2026-11-28T10:00:00.000Z" }),
    epreuve("encours", { statut: "a_composer", fenetreFin: "2026-12-30T10:00:00.000Z" }),
  ]);
  assert.deepEqual(agenda.passees.map((e) => e.id), ["recente", "vieille"]);
  assert.equal(agenda.aComposer.length, 1);
});

test("agenda : aucune épreuve, aucun bloc", () => {
  const agenda = construireAgenda([]);
  assert.deepEqual(agenda, { aComposer: [], aVenir: [], passees: [] });
});
