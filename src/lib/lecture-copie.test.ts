import { test } from "node:test";
import assert from "node:assert/strict";
import { garderSelonFiltre, lireFiltre, lirePropositions, verdictDe } from "./lecture-copie.ts";

const props = [
  { id: "a", texte: "Pékin", estCorrecte: false },
  { id: "b", texte: "Shenzhen", estCorrecte: true },
  { id: "c", texte: "Shanghai", estCorrecte: false },
];

test("lirePropositions marque la case cochée et attribue les lettres", () => {
  const lues = lirePropositions(props, { reponseId: "c" });
  assert.deepEqual(lues.map((p) => p.lettre), ["A", "B", "C"]);
  assert.deepEqual(lues.map((p) => p.cochee), [false, false, true]);
  assert.equal(lirePropositions(props, { reponseId: "c", abstention: true }).some((p) => p.cochee), false);
  assert.deepEqual(lirePropositions(props, { reponseIds: ["a", "b"] }).map((p) => p.cochee), [true, true, false]);
});

test("verdictDe : le statut de correction fait foi, sinon on déduit", () => {
  assert.equal(verdictDe("correcte", lirePropositions(props, { reponseId: "c" }), null), "juste");
  assert.equal(verdictDe(null, lirePropositions(props, { reponseId: "b" }), null), "juste");
  assert.equal(verdictDe(null, lirePropositions(props, { reponseId: "a" }), null), "faux");
  assert.equal(verdictDe(null, lirePropositions(props, null), null), "sans_reponse");
  assert.equal(verdictDe(null, [], "Ma rédaction"), "a_corriger");
  assert.equal(verdictDe(null, [], "  "), "sans_reponse");
});

test("filtre de la copie détaillée", () => {
  assert.equal(lireFiltre("fautes"), "fautes");
  assert.equal(lireFiltre("n'importe quoi"), "toutes");
  assert.equal(garderSelonFiltre("faux", "fautes"), true);
  assert.equal(garderSelonFiltre("juste", "fautes"), false);
  assert.equal(garderSelonFiltre("sans_reponse", "sans_reponse"), true);
  assert.equal(garderSelonFiltre("juste", "toutes"), true);
});
