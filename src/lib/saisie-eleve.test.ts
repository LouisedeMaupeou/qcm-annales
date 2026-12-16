import { test } from "node:test";
import assert from "node:assert/strict";
import { validerEleveSaisi } from "./saisie-eleve.ts";

test("saisie élève : champs nettoyés, email en minuscules", () => {
  assert.deepEqual(
    validerEleveSaisi({ prenom: "  Léa ", nom: "de  la Tour", email: " Lea.Tour@Exemple.FR " }),
    { eleve: { prenom: "Léa", nom: "de la Tour", email: "lea.tour@exemple.fr", emailParent: null } },
  );
});

test("saisie élève : prénom, nom et email obligatoires", () => {
  assert.ok("erreur" in validerEleveSaisi({ prenom: "", nom: "Tour", email: "a@b.fr" }));
  assert.ok("erreur" in validerEleveSaisi({ prenom: "Léa", nom: " ", email: "a@b.fr" }));
  assert.ok("erreur" in validerEleveSaisi({ prenom: "Léa", nom: "Tour", email: "a@b" }));
  assert.ok("erreur" in validerEleveSaisi({ prenom: "Léa", nom: "Tour", email: "" }));
});

test("saisie élève : email du parent facultatif, mais valide et distinct", () => {
  const ok = validerEleveSaisi({ prenom: "Léa", nom: "Tour", email: "a@b.fr", emailParent: "P@B.fr" });
  assert.ok("eleve" in ok && ok.eleve.emailParent === "p@b.fr");
  assert.ok("erreur" in validerEleveSaisi({ prenom: "Léa", nom: "Tour", email: "a@b.fr", emailParent: "x" }));
  assert.ok("erreur" in validerEleveSaisi({ prenom: "Léa", nom: "Tour", email: "a@b.fr", emailParent: "A@b.fr" }));
});
