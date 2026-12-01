/**
 * Planning de la semaine de prépa (concours blancs).
 *
 * Module pur : placer des créneaux (épreuves, oraux) dans une semaine à
 * l'heure de Paris, en colonnes quand ils se chevauchent ; la grille d'un
 * mois ; la semaine à montrer par défaut ; les chevauchements à signaler.
 * Aucun accès base, testable isolément.
 */

export const FUSEAU = "Europe/Paris";

export type Famille = "maths" | "physique" | "anglais" | "francais" | "documents" | "lv2" | "digital" | "culture" | "oral" | "autre";

export type EtatCreneau = "a_venir" | "ouvert" | "remis" | "ferme";

export type Creneau = {
  id: string;
  titre: string;
  detail?: string | null;
  debut: string;
  fin: string;
  famille: Famille;
  href?: string | null;
  etat?: EtatCreneau | null;
  /** Les cohortes concernées : sert aux chevauchements et au filtre de l'équipe. */
  cohortes?: string[];
  /**
   * La voie du créneau dans sa journée (la cohorte, côté équipe) : chaque voie
   * a sa propre colonne, pour que les épreuves de deux cohortes au même moment
   * se lisent côte à côte au lieu de s'émietter.
   */
  voie?: string;
};

/** La famille d'une matière, pour sa couleur. */
export function familleDe(matiere: string): Famille {
  const m = matiere.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (m.startsWith("oral")) return "oral";
  if (m.includes("lv2") || m.includes("allemand") || m.includes("espagnol")) return "lv2";
  if (m.includes("math")) return "maths";
  if (m.includes("physique") || m.includes("chimie")) return "physique";
  if (m.includes("anglais")) return "anglais";
  if (m.includes("francais")) return "francais";
  if (m.includes("document")) return "documents";
  if (m.includes("digital")) return "digital";
  if (m.includes("enjeux") || m.includes("culture")) return "culture";
  return "autre";
}

/** Le jour (AAAA-MM-JJ) et la minute de la journée, à l'heure de Paris. */
export function heureParis(iso: string): { jour: string; minutes: number } {
  const parties = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: FUSEAU,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value]),
  );
  return { jour: `${parties.year}-${parties.month}-${parties.day}`, minutes: Number(parties.hour) * 60 + Number(parties.minute) };
}

const versDate = (jour: string) => {
  const [a, m, j] = jour.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, j));
};
const versJour = (d: Date) => d.toISOString().slice(0, 10);

export function decalerJours(jour: string, n: number): string {
  const d = versDate(jour);
  d.setUTCDate(d.getUTCDate() + n);
  return versJour(d);
}

export function lundiDe(jour: string): string {
  const d = versDate(jour);
  return decalerJours(jour, -((d.getUTCDay() + 6) % 7));
}

export function joursDeLaSemaine(lundi: string, nombre = 7): string[] {
  return Array.from({ length: nombre }, (_, i) => decalerJours(lundi, i));
}

export type CreneauPlace = Creneau & {
  debutMin: number;
  finMin: number;
  colonne: number;
  colonnes: number;
  /** Position horizontale dans la journée, en fraction de sa largeur. */
  gauche: number;
  largeur: number;
};

/**
 * Les créneaux de chaque jour, en minutes depuis minuit, répartis en colonnes
 * quand ils se chevauchent (deux épreuves de cohortes différentes à la même
 * heure s'affichent côte à côte). Un créneau sur plusieurs jours est coupé à
 * minuit.
 */
export function disposer(creneaux: Creneau[], jours: string[]): Map<string, CreneauPlace[]> {
  const parJour = new Map<string, CreneauPlace[]>(jours.map((j) => [j, []]));
  for (const c of creneaux) {
    const d = heureParis(c.debut);
    const f = heureParis(c.fin);
    for (const jour of jours) {
      if (jour < d.jour || jour > f.jour) continue;
      const debutMin = jour === d.jour ? d.minutes : 0;
      const finMin = jour === f.jour ? f.minutes : 24 * 60;
      if (finMin <= debutMin) continue;
      parJour.get(jour)!.push({ ...c, debutMin, finMin, colonne: 0, colonnes: 1, gauche: 0, largeur: 1 });
    }
  }
  for (const liste of parJour.values()) {
    const voies = [...new Set(liste.map((c) => c.voie ?? ""))].sort((x, y) => x.localeCompare(y, "fr"));
    for (const [rangVoie, voie] of voies.entries()) {
      const dansLaVoie = liste.filter((c) => (c.voie ?? "") === voie);
      repartir(dansLaVoie);
      for (const c of dansLaVoie) {
        c.largeur = 1 / (voies.length * c.colonnes);
        c.gauche = rangVoie / voies.length + c.colonne * c.largeur;
      }
    }
  }
  return parJour;
}

/** Colonnes d'une voie : les créneaux qui se chevauchent de proche en proche se partagent la largeur. */
function repartir(liste: CreneauPlace[]) {
  liste.sort((a, b) => a.debutMin - b.debutMin || b.finMin - a.finMin);
  let groupe: CreneauPlace[] = [];
  let finGroupe = -1;
  const clore = () => {
    const fins: number[] = [];
    for (const c of groupe) {
      let col = fins.findIndex((f) => f <= c.debutMin);
      if (col === -1) {
        col = fins.length;
        fins.push(0);
      }
      fins[col] = c.finMin;
      c.colonne = col;
    }
    for (const c of groupe) c.colonnes = fins.length;
  };
  for (const c of liste) {
    if (c.debutMin >= finGroupe && groupe.length) {
      clore();
      groupe = [];
    }
    groupe.push(c);
    finGroupe = Math.max(finGroupe, c.finMin);
  }
  if (groupe.length) clore();
}

/** Les heures à afficher : 8 h – 19 h, élargies pour ne couper aucun créneau. */
export function plageHoraire(places: Iterable<CreneauPlace[]>): { de: number; a: number } {
  let de = 8;
  let a = 19;
  for (const liste of places) {
    for (const c of liste) {
      de = Math.min(de, Math.floor(c.debutMin / 60));
      a = Math.max(a, Math.ceil(c.finMin / 60));
    }
  }
  return { de, a };
}

/**
 * La semaine à montrer quand on n'en demande aucune : celle d'aujourd'hui si
 * elle a des créneaux, sinon la prochaine qui en a, sinon la dernière.
 */
export function semaineParDefaut(creneaux: Creneau[], aujourdhui: string): string {
  const courante = lundiDe(aujourdhui);
  const lundis = [...new Set(creneaux.map((c) => lundiDe(heureParis(c.debut).jour)))].sort();
  if (lundis.length === 0 || lundis.includes(courante)) return courante;
  return lundis.find((l) => l > courante) ?? lundis[lundis.length - 1];
}

/** Les semaines d'un mois (lundi → dimanche), jours hors du mois compris. */
export function grilleMois(annee: number, mois: number): string[][] {
  const premier = `${annee}-${String(mois).padStart(2, "0")}-01`;
  let lundi = lundiDe(premier);
  const semaines: string[][] = [];
  do {
    semaines.push(joursDeLaSemaine(lundi));
    lundi = decalerJours(lundi, 7);
  } while (lundi.slice(0, 7) === premier.slice(0, 7));
  return semaines;
}

/** Deux créneaux d'une même cohorte qui se chevauchent : à corriger. */
export function chevauchements(creneaux: Creneau[]): [Creneau, Creneau][] {
  const paires: [Creneau, Creneau][] = [];
  const tries = [...creneaux].sort((a, b) => a.debut.localeCompare(b.debut));
  for (let i = 0; i < tries.length; i++) {
    for (let j = i + 1; j < tries.length; j++) {
      const a = tries[i];
      const b = tries[j];
      if (new Date(b.debut) >= new Date(a.fin)) break;
      const communes = (a.cohortes ?? []).filter((c) => (b.cohortes ?? []).includes(c));
      if (communes.length) paires.push([a, b]);
    }
  }
  return paires;
}

/** « 13 h 30 », « 9 h ». */
export function libelleHeure(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

/** « jeu. 31 déc. » */
export function libelleJour(jour: string, format: "court" | "long" = "court"): string {
  return versDate(jour).toLocaleDateString("fr-FR", {
    timeZone: "UTC",
    weekday: format === "court" ? "short" : "long",
    day: "numeric",
    month: format === "court" ? "short" : "long",
  });
}
