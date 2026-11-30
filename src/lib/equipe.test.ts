import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cohorteAutorisee,
  construirePortee,
  matiereAutorisee,
  matiereDeBase,
  rolesAttribuables,
} from "./equipe.ts";

test("la matière de base ignore la précision entre parenthèses", () => {
  assert.equal(matiereDeBase("Mathématiques (générale)"), "Mathématiques");
  assert.equal(matiereDeBase("Physique-Chimie"), "Physique-Chimie");
});

test("un professeur ne voit que sa matière, accents et casse ignorés", () => {
  const p = construirePortee("professeur", "u", [
    { cohorteId: "c1", matiere: "Mathématiques" },
    { cohorteId: "c2", matiere: "Mathématiques" },
  ]);
  assert.deepEqual(p.cohortes, ["c1", "c2"]);
  assert.equal(matiereAutorisee(p, "Mathématiques (générale)"), true);
  assert.equal(matiereAutorisee(p, "MATHEMATIQUES"), true);
  assert.equal(matiereAutorisee(p, "Physique-Chimie"), false);
});

test("un professeur sans affectation ne voit rien", () => {
  const p = construirePortee("professeur", "u", []);
  assert.equal(matiereAutorisee(p, "Anglais"), false);
  assert.equal(cohorteAutorisee(p, "c1"), false);
});

test("coordinateur : ses cohortes, toutes les matières", () => {
  const p = construirePortee("coordinateur", "u", [{ cohorteId: "c1", matiere: null }]);
  assert.equal(matiereAutorisee(p, "Anglais"), true);
  assert.equal(cohorteAutorisee(p, "c1"), true);
  assert.equal(cohorteAutorisee(p, "c2"), false);
  assert.equal(cohorteAutorisee(p, null), false);
});

test("responsable : aucune restriction, quelles que soient ses affectations", () => {
  const p = construirePortee("responsable_prepa", "u", [{ cohorteId: "c1", matiere: "Anglais" }]);
  assert.equal(p.cohortes, null);
  assert.equal(cohorteAutorisee(p, "c9"), true);
  assert.equal(matiereAutorisee(p, "Français"), true);
});

test("seul l'admin peut faire un admin", () => {
  assert.ok(rolesAttribuables("admin").includes("admin"));
  assert.ok(!rolesAttribuables("responsable_prepa").includes("admin"));
  assert.deepEqual(rolesAttribuables("coordinateur"), []);
});
