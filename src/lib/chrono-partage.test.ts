import { test } from "node:test";
import assert from "node:assert/strict";
import { echeancePartagee, lireChronoPartage } from "./chrono-partage.ts";

test("chrono partagé : clé lue dans les règles, absente sinon", () => {
  assert.equal(lireChronoPartage({ chrono_partage: "GEIPI" }), "GEIPI");
  assert.equal(lireChronoPartage({ chrono_partage: "  " }), null);
  assert.equal(lireChronoPartage({ plancher_par_bloc: true }), null);
  assert.equal(lireChronoPartage(null), null);
});

test("chrono partagé : l'échéance part du premier démarrage du groupe", () => {
  // Maths ouvertes à 9 h, physique à 10 h 30 : tout finit à 12 h.
  const fin = echeancePartagee(
    ["2026-12-20T10:30:00.000Z", "2026-12-20T09:00:00.000Z"],
    180,
    null,
  );
  assert.equal(fin, "2026-12-20T12:00:00.000Z");
});

test("chrono partagé : une seule copie, l'échéance habituelle", () => {
  assert.equal(
    echeancePartagee(["2026-12-20T09:00:00.000Z"], 60, null),
    "2026-12-20T10:00:00.000Z",
  );
});

test("chrono partagé : la fenêtre qui ferme avant l'emporte", () => {
  assert.equal(
    echeancePartagee(["2026-12-20T09:00:00.000Z"], 180, "2026-12-20T11:00:00.000Z"),
    "2026-12-20T11:00:00.000Z",
  );
});
