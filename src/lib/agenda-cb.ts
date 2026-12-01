/**
 * Agenda de l'élève : ses épreuves de concours blancs rangées par jour
 * (module concours blancs, §4.2).
 *
 * Trois blocs, dans l'ordre où l'élève a besoin de les voir :
 *  - « à composer » : la fenêtre est ouverte, on range par jour de **fermeture**
 *    (« avant jeudi 27 décembre »), comme une échéance de rendu. Ranger par jour
 *    d'ouverture noierait une fenêtre d'un mois sous sa première journée ;
 *  - « à venir » : on range par jour d'**ouverture** ;
 *  - « passées » : copies remises ou fenêtres fermées, la plus récente d'abord.
 *
 * Les jours sont ceux de Paris, pas ceux de la machine : un serveur en UTC
 * rangerait une épreuve fermée à 0 h 30 heure française la veille.
 *
 * Module pur : aucun accès base, testable isolément. Le statut vient de
 * `chargerMesConcoursBlancs`, qui le calcule déjà ; on ne le recalcule pas ici.
 */

const FUSEAU = "Europe/Paris";
const SANS_DATE = "sans-date";

export type StatutAgenda = "a_venir" | "a_composer" | "terminee" | "fermee";

export type EpreuveAgenda = {
  id: string;
  concours: string;
  matiere: string;
  dureeMinutes: number;
  fenetreDebut: string | null;
  fenetreFin: string | null;
  statut: StatutAgenda;
  enCours: boolean;
};

export type JourAgenda<T extends EpreuveAgenda> = {
  /** « 2026-12-07 » (jour de Paris), ou « sans-date ». */
  cle: string;
  /** « lundi 7 décembre », ou « Sans date limite ». */
  libelle: string;
  epreuves: T[];
};

export type Agenda<T extends EpreuveAgenda> = {
  aComposer: JourAgenda<T>[];
  aVenir: JourAgenda<T>[];
  passees: T[];
};

/** Le jour de Paris d'un instant, au format « 2026-12-07 ». */
export function jourParis(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU }).format(new Date(iso));
}

/** « 2026-12-07 » → « lundi 7 décembre ». Midi UTC pour ne jamais changer de jour. */
export function libelleJour(cle: string): string {
  if (cle === SANS_DATE) return "Sans date limite";
  return new Date(`${cle}T12:00:00Z`).toLocaleDateString("fr-FR", {
    timeZone: FUSEAU,
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

const nom = (e: EpreuveAgenda) => `${e.concours} ${e.matiere}`;

function grouper<T extends EpreuveAgenda>(
  liste: T[],
  dateDe: (e: T) => string | null,
): JourAgenda<T>[] {
  const jours = new Map<string, T[]>();
  for (const e of liste) {
    const iso = dateDe(e);
    const cle = iso ? jourParis(iso) : SANS_DATE;
    const dejaLa = jours.get(cle);
    if (dejaLa) dejaLa.push(e);
    else jours.set(cle, [e]);
  }

  return [...jours.entries()]
    .sort(([a], [b]) => (a === SANS_DATE ? 1 : b === SANS_DATE ? -1 : a.localeCompare(b)))
    .map(([cle, epreuves]) => ({
      cle,
      libelle: libelleJour(cle),
      epreuves: [...epreuves].sort(
        (x, y) =>
          (dateDe(x) ?? "").localeCompare(dateDe(y) ?? "") || nom(x).localeCompare(nom(y), "fr"),
      ),
    }));
}

export function construireAgenda<T extends EpreuveAgenda>(epreuves: T[]): Agenda<T> {
  return {
    aComposer: grouper(
      epreuves.filter((e) => e.statut === "a_composer"),
      (e) => e.fenetreFin,
    ),
    aVenir: grouper(
      epreuves.filter((e) => e.statut === "a_venir"),
      (e) => e.fenetreDebut,
    ),
    passees: epreuves
      .filter((e) => e.statut === "terminee" || e.statut === "fermee")
      .sort(
        (x, y) =>
          (y.fenetreFin ?? "").localeCompare(x.fenetreFin ?? "") ||
          nom(x).localeCompare(nom(y), "fr"),
      ),
  };
}
