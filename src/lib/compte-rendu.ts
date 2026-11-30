/**
 * Compte rendu de la semaine (réorganisation du back-office, étape 3).
 *
 * Module pur : l'échelle des critères, la semaine (son lundi, à l'heure de
 * Paris), la tendance d'un élève d'une semaine à l'autre, et ce qui remonte
 * dans « Le suivi en classe » du bilan.
 */

export const NIVEAUX = [
  { cle: "tres_bien", libelle: "Très bien", court: "TB", rang: 4 },
  { cle: "bien", libelle: "Bien", court: "B", rang: 3 },
  { cle: "fragile", libelle: "Fragile", court: "F", rang: 2 },
  { cle: "insuffisant", libelle: "Insuffisant", court: "I", rang: 1 },
] as const;

export type Niveau = (typeof NIVEAUX)[number]["cle"];

export const CRITERES = [
  { cle: "participation", libelle: "Participation" },
  { cle: "travail_personnel", libelle: "Travail personnel" },
  { cle: "devoirs", libelle: "Devoirs rendus" },
  { cle: "comportement", libelle: "Comportement" },
] as const;

export type Critere = (typeof CRITERES)[number]["cle"];

export const libelleNiveau = (n: string | null | undefined) =>
  NIVEAUX.find((x) => x.cle === n)?.libelle ?? null;

export function estNiveau(v: unknown): v is Niveau {
  return NIVEAUX.some((n) => n.cle === v);
}

export type FicheEleve = {
  userId: string;
  criteres: Partial<Record<Critere, Niveau | null>>;
  absences: number;
  retards: number;
  pointFort: string | null;
  aTravailler: string | null;
  objectif: string | null;
  auBilan: boolean;
};

/** Le lundi de la semaine d'une date « AAAA-MM-JJ ». */
export function lundiDe(jour: string): string {
  const [a, m, j] = jour.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1, j));
  const decalage = (d.getUTCDay() + 6) % 7; // lundi = 0
  d.setUTCDate(d.getUTCDate() - decalage);
  return d.toISOString().slice(0, 10);
}

/** Aujourd'hui à Paris, « AAAA-MM-JJ ». */
export function aujourdhuiParis(maintenant: Date = new Date()): string {
  return maintenant.toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
}

export function decalerSemaine(lundi: string, semaines: number): string {
  const [a, m, j] = lundi.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1, j + 7 * semaines));
  return d.toISOString().slice(0, 10);
}

export function libelleSemaine(lundi: string): string {
  const [a, m, j] = lundi.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1, j));
  return `semaine du ${d.toLocaleDateString("fr-FR", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" })}`;
}

/** Évolution d'un critère par rapport à la fiche précédente : +1, 0, -1, ou null sans comparaison. */
export function tendance(avant: string | null | undefined, apres: string | null | undefined): -1 | 0 | 1 | null {
  const r = (n: string | null | undefined) => NIVEAUX.find((x) => x.cle === n)?.rang;
  const a = r(avant);
  const b = r(apres);
  if (a === undefined || b === undefined) return null;
  return b > a ? 1 : b < a ? -1 : 0;
}

/** Ce qu'une fiche apporte au bilan, une fois retouchée par la responsable. */
export type SuiviEnClasse = {
  matiere: string;
  semaine: string;
  criteres: { critere: string; niveau: string }[];
  absences: number;
  retards: number;
  pointFort: string | null;
  aTravailler: string | null;
  objectif: string | null;
};

export type RetoucheSuivi = {
  masque?: boolean;
  pointFort?: string;
  aTravailler?: string;
  objectif?: string;
};

/**
 * Les fiches « Au bilan » d'un élève : la plus récente par matière, dans
 * l'ordre alphabétique des matières, retouchées.
 */
export function suiviPourBilan(
  fiches: (FicheEleve & { matiere: string; semaine: string })[],
  retouches: Record<string, RetoucheSuivi> = {},
): SuiviEnClasse[] {
  const parMatiere = new Map<string, FicheEleve & { matiere: string; semaine: string }>();
  for (const f of fiches) {
    if (!f.auBilan) continue;
    const deja = parMatiere.get(f.matiere);
    if (!deja || f.semaine > deja.semaine) parMatiere.set(f.matiere, f);
  }
  const texte = (retouche: string | undefined, origine: string | null) =>
    retouche !== undefined ? retouche.trim() || null : origine;

  return [...parMatiere.values()]
    .filter((f) => !retouches[f.matiere]?.masque)
    .sort((a, b) => a.matiere.localeCompare(b.matiere, "fr"))
    .map((f) => {
      const r = retouches[f.matiere] ?? {};
      return {
        matiere: f.matiere,
        semaine: f.semaine,
        criteres: CRITERES.flatMap((c) => {
          const niveau = libelleNiveau(f.criteres[c.cle]);
          return niveau ? [{ critere: c.libelle, niveau }] : [];
        }),
        absences: f.absences,
        retards: f.retards,
        pointFort: texte(r.pointFort, f.pointFort),
        aTravailler: texte(r.aTravailler, f.aTravailler),
        objectif: texte(r.objectif, f.objectif),
      };
    });
}
