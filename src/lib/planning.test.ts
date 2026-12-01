import { test } from "node:test";
import assert from "node:assert/strict";
import {
  chevauchements,
  disposer,
  familleDe,
  grilleMois,
  heureParis,
  lundiDe,
  plageHoraire,
  semaineParDefaut,
  type Creneau,
} from "./planning.ts";

const c = (id: string, debut: string, fin: string, cohortes = ["ing"]): Creneau => ({
  id,
  titre: id,
  debut,
  fin,
  famille: "maths",
  cohortes,
});

test("heure de Paris, hiver comme été", () => {
  assert.deepEqual(heureParis("2026-12-31T12:30:00Z"), { jour: "2026-12-31", minutes: 13 * 60 + 30 });
  assert.deepEqual(heureParis("2027-06-01T22:30:00Z"), { jour: "2027-06-02", minutes: 30 });
});

test("lundi de la semaine, à cheval sur deux années", () => {
  assert.equal(lundiDe("2027-01-02"), "2026-12-28");
  assert.equal(lundiDe("2026-12-28"), "2026-12-28");
});

test("familles de matières", () => {
  assert.equal(familleDe("Mathématiques (générale)"), "maths");
  assert.equal(familleDe("Physique-Chimie"), "physique");
  assert.equal(familleDe("LV2 Allemand"), "lv2");
  assert.equal(familleDe("Analyse documentaire"), "documents");
  assert.equal(familleDe("Compétences digitales"), "digital");
});

test("deux créneaux simultanés se partagent la largeur, le suivant reprend toute la place", () => {
  const places = disposer(
    [
      c("geipi-m", "2026-12-31T12:30:00Z", "2026-12-31T15:30:00Z"),
      c("sesame", "2026-12-31T12:30:00Z", "2026-12-31T14:30:00Z", ["com"]),
      c("avenir-ang", "2026-12-31T15:45:00Z", "2026-12-31T16:15:00Z"),
    ],
    ["2026-12-31"],
  ).get("2026-12-31")!;
  const parId = Object.fromEntries(places.map((p) => [p.id, p]));
  assert.equal(parId["geipi-m"].colonnes, 2);
  assert.notEqual(parId["geipi-m"].colonne, parId["sesame"].colonne);
  assert.equal(parId["avenir-ang"].colonnes, 1);
  assert.equal(parId["avenir-ang"].debutMin, 16 * 60 + 45);
});

test("un créneau sur plusieurs jours est coupé à minuit, la plage s'élargit", () => {
  const places = disposer([c("long", "2026-12-29T19:00:00Z", "2026-12-30T08:00:00Z")], ["2026-12-29", "2026-12-30"]);
  assert.equal(places.get("2026-12-29")![0].finMin, 24 * 60);
  assert.equal(places.get("2026-12-30")![0].debutMin, 0);
  assert.deepEqual(plageHoraire(places.values()), { de: 0, a: 24 });
});

test("semaine par défaut : la courante si elle a des créneaux, sinon la prochaine", () => {
  const creneaux = [c("a", "2026-12-31T12:30:00Z", "2026-12-31T15:30:00Z")];
  assert.equal(semaineParDefaut(creneaux, "2026-12-01"), "2026-12-28");
  assert.equal(semaineParDefaut(creneaux, "2026-12-30"), "2026-12-28");
  assert.equal(semaineParDefaut(creneaux, "2027-02-10"), "2026-12-28");
  assert.equal(semaineParDefaut([], "2026-12-03"), "2026-11-30");
});

test("grille du mois de décembre 2026", () => {
  const g = grilleMois(2026, 12);
  assert.equal(g[0][0], "2026-11-30");
  assert.equal(g.at(-1)!.at(-1), "2027-01-03");
  assert.equal(g.length, 5);
});

test("une voie par cohorte : deux cohortes au même moment, chacune sa moitié", () => {
  const places = disposer(
    [
      { ...c("geipi", "2026-12-31T12:30:00Z", "2026-12-31T15:30:00Z"), voie: "Ingé" },
      { ...c("ang", "2026-12-31T15:45:00Z", "2026-12-31T16:15:00Z"), voie: "Ingé" },
      { ...c("doc", "2026-12-31T12:30:00Z", "2026-12-31T14:30:00Z", ["com"]), voie: "Commerce" },
    ],
    ["2026-12-31"],
  ).get("2026-12-31")!;
  const parId = Object.fromEntries(places.map((p) => [p.id, p]));
  assert.equal(parId["doc"].gauche, 0);
  assert.equal(parId["doc"].largeur, 0.5);
  assert.equal(parId["geipi"].gauche, 0.5);
  assert.equal(parId["ang"].largeur, 0.5);
});

test("chevauchement : même cohorte seulement", () => {
  const p = chevauchements([
    c("a", "2026-12-31T12:30:00Z", "2026-12-31T15:30:00Z"),
    c("b", "2026-12-31T15:00:00Z", "2026-12-31T16:00:00Z"),
    c("x", "2026-12-31T12:30:00Z", "2026-12-31T14:00:00Z", ["com"]),
  ]);
  assert.deepEqual(p.map(([a, b]) => `${a.id}-${b.id}`), ["a-b"]);
});
