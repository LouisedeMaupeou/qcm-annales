import { test } from "node:test";
import assert from "node:assert/strict";
import { decalerSemaine, lundiDe, suiviPourBilan, tendance, type FicheEleve } from "./compte-rendu.ts";

test("le lundi de la semaine", () => {
  assert.equal(lundiDe("2026-12-03"), "2026-11-30"); // jeudi
  assert.equal(lundiDe("2026-11-30"), "2026-11-30"); // lundi
  assert.equal(lundiDe("2026-12-06"), "2026-11-30"); // dimanche
  assert.equal(decalerSemaine("2026-11-30", -1), "2026-11-23");
  assert.equal(decalerSemaine("2026-12-28", 1), "2027-01-04");
});

test("tendance d'un critère", () => {
  assert.equal(tendance("fragile", "bien"), 1);
  assert.equal(tendance("bien", "bien"), 0);
  assert.equal(tendance("tres_bien", "insuffisant"), -1);
  assert.equal(tendance(null, "bien"), null);
});

const fiche = (matiere: string, semaine: string, extra: Partial<FicheEleve> = {}) => ({
  userId: "e",
  matiere,
  semaine,
  criteres: { participation: "bien" as const, devoirs: null },
  absences: 0,
  retards: 1,
  pointFort: `fort ${semaine}`,
  aTravailler: null,
  objectif: null,
  auBilan: true,
  ...extra,
});

test("au bilan : la fiche la plus récente par matière, cochée seulement", () => {
  const s = suiviPourBilan([
    fiche("Mathématiques", "2026-11-23"),
    fiche("Mathématiques", "2026-11-30"),
    fiche("Physique-Chimie", "2026-11-30", { auBilan: false }),
    fiche("Anglais", "2026-11-16"),
  ]);
  assert.deepEqual(s.map((x) => `${x.matiere} ${x.semaine}`), ["Anglais 2026-11-16", "Mathématiques 2026-11-30"]);
  assert.deepEqual(s[1].criteres, [{ critere: "Participation", niveau: "Bien" }]);
});

test("retouches : masquer une matière, réécrire ou vider un texte", () => {
  const s = suiviPourBilan([fiche("Mathématiques", "2026-11-30"), fiche("Anglais", "2026-11-30")], {
    Anglais: { masque: true },
    Mathématiques: { pointFort: "Récurrences bien rédigées", objectif: "  " },
  });
  assert.equal(s.length, 1);
  assert.equal(s[0].pointFort, "Récurrences bien rédigées");
  assert.equal(s[0].objectif, null);
});
