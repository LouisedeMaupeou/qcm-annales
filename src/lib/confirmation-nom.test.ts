import { test } from "node:test";
import assert from "node:assert/strict";
import { nomConfirme } from "./confirmation-nom.ts";

test("nomConfirme accepte le nom aux espaces, à la casse et aux tirets près", () => {
  const nom = "Concours blanc - Prépa commerce — Noël 2026";
  assert.equal(nomConfirme(nom, nom), true);
  assert.equal(nomConfirme("  concours BLANC - prépa commerce - noël  2026 ", nom), true);
});

test("nomConfirme refuse un autre nom, un nom partiel ou vide", () => {
  assert.equal(nomConfirme("Concours blanc", "Concours blanc - Prépa commerce"), false);
  assert.equal(nomConfirme("Prepa commerce", "Prépa commerce"), false);
  assert.equal(nomConfirme("", ""), false);
  assert.equal(nomConfirme("   ", "  "), false);
});
