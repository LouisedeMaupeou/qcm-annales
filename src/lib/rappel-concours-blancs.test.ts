import assert from "node:assert/strict";
import test from "node:test";
import { rappelConcoursBlancs } from "./rappel-concours-blancs.ts";

const e = (id: string, statut: "a_venir" | "a_composer" | "terminee" | "fermee", o: Record<string, unknown> = {}) => ({
  id,
  concours: "Avenir",
  matiere: id,
  fenetreDebut: null,
  fenetreFin: null,
  statut,
  enCours: false,
  sessionId: "noel",
  ...o,
});

test("rappel : rien quand plus aucune épreuve n'est à passer", () => {
  assert.equal(rappelConcoursBlancs([]), null);
  assert.equal(rappelConcoursBlancs([e("a", "terminee"), e("b", "fermee")]), null);
});

test("rappel : progression sur les seules sessions en cours, épreuves ouvertes d'abord", () => {
  const r = rappelConcoursBlancs([
    e("vieille", "terminee", { sessionId: "toussaint" }),
    e("maths", "terminee"),
    e("pc", "a_composer", { fenetreFin: "2026-12-31T17:00:00Z" }),
    e("anglais", "a_composer", { fenetreFin: "2026-12-30T17:00:00Z" }),
    e("francais", "a_venir", { fenetreDebut: "2027-01-02T08:00:00Z" }),
  ])!;
  assert.equal(r.passees, 1);
  assert.equal(r.total, 4);
  assert.deepEqual(r.ouvertes.map((x) => x.id), ["anglais", "pc"]);
  assert.equal(r.prochaine, null);
});

test("rappel : sans épreuve ouverte, la prochaine à s'ouvrir", () => {
  const r = rappelConcoursBlancs([
    e("b", "a_venir", { fenetreDebut: "2027-01-02T08:00:00Z" }),
    e("a", "a_venir", { fenetreDebut: "2026-12-31T12:30:00Z" }),
  ])!;
  assert.equal(r.prochaine?.id, "a");
  assert.equal(r.passees, 0);
});
