/**
 * Comptes et rôles de l'équipe (réorganisation du back-office, étape 2).
 *
 * Module pur : les rôles, ce que chacun peut faire, et la portée d'un membre
 * de l'équipe — les cohortes dont il s'occupe et, pour un professeur, sa
 * matière. Les gardes du back-office (admin.ts) chargent la portée ; les pages
 * filtrent avec les fonctions d'ici.
 */

export type RoleEquipe =
  | "admin"
  | "responsable_prepa"
  | "coordinateur"
  | "professeur"
  | "jury_oral"
  | "contributeur";

export const ROLES_EQUIPE: { role: RoleEquipe; libelle: string; resume: string }[] = [
  {
    role: "admin",
    libelle: "Administrateur",
    resume: "Tout, y compris les barèmes, les fiches élèves et le pilotage du site.",
  },
  {
    role: "responsable_prepa",
    libelle: "Responsable des prépas",
    resume: "Toutes les cohortes, les sessions, les bilans, les sujets, les comptes de l'équipe.",
  },
  {
    role: "coordinateur",
    libelle: "Coordinateur de site",
    resume: "Ses cohortes : bilans et envois, dérogations, correction, oraux, sujets. N'invite personne.",
  },
  {
    role: "professeur",
    libelle: "Professeur",
    resume: "Sa matière dans ses cohortes : modifie les questions, lit les bilans de ses élèves, note les oraux.",
  },
  {
    role: "jury_oral",
    libelle: "Jury d'oral",
    resume: "Note les oraux des élèves de ses cohortes, rien d'autre.",
  },
  {
    role: "contributeur",
    libelle: "Contributeur",
    resume: "Le contenu : annales, relecture, sujets. Aucune donnée d'élève.",
  },
];

export const libelleRole = (role: string) =>
  ROLES_EQUIPE.find((r) => r.role === role)?.libelle ?? role;

/** Tableau des droits affiché sur la page Comptes. */
export const DROITS: { action: string; roles: Partial<Record<RoleEquipe, string>> }[] = [
  {
    action: "Modifier les questions des sujets",
    roles: { admin: "oui", responsable_prepa: "oui", coordinateur: "oui", professeur: "sa matière", contributeur: "oui" },
  },
  {
    action: "Lire les bilans",
    roles: { admin: "oui", responsable_prepa: "oui", coordinateur: "ses cohortes", professeur: "ses élèves" },
  },
  {
    action: "Retoucher et envoyer les bilans",
    roles: { admin: "oui", responsable_prepa: "oui", coordinateur: "ses cohortes" },
  },
  {
    action: "Dérogations, correction manuelle",
    roles: { admin: "oui", responsable_prepa: "oui", coordinateur: "ses cohortes" },
  },
  {
    action: "Noter les oraux",
    roles: { admin: "oui", responsable_prepa: "oui", coordinateur: "ses cohortes", professeur: "ses cohortes", jury_oral: "ses cohortes" },
  },
  {
    action: "Sessions, épreuves, import, cohortes",
    roles: { admin: "oui", responsable_prepa: "oui" },
  },
  {
    action: "Inviter l'équipe, changer les rôles",
    roles: { admin: "oui", responsable_prepa: "oui" },
  },
  {
    action: "Barèmes, fiches élèves, pilotage",
    roles: { admin: "oui" },
  },
];

/** Rôles dont la portée est limitée à des cohortes. */
export const ROLES_A_COHORTES: RoleEquipe[] = ["coordinateur", "professeur", "jury_oral"];

export type Portee = {
  role: RoleEquipe;
  userId: string;
  /** null : toutes les cohortes. */
  cohortes: string[] | null;
  /** null : toutes les matières. Matières de base (« Mathématiques »). */
  matieres: string[] | null;
};

export type Affectation = { cohorteId: string; matiere: string | null };

export function construirePortee(role: RoleEquipe, userId: string, affectations: Affectation[]): Portee {
  if (!ROLES_A_COHORTES.includes(role)) return { role, userId, cohortes: null, matieres: null };
  return {
    role,
    userId,
    cohortes: [...new Set(affectations.map((a) => a.cohorteId))],
    matieres:
      role === "professeur"
        ? [...new Set(affectations.map((a) => a.matiere).filter((m): m is string => Boolean(m)).map(matiereDeBase))]
        : null,
  };
}

/**
 * La matière d'une épreuve ramenée à sa base : « Mathématiques (générale) »
 * et « Mathématiques » sont la même matière pour un professeur.
 */
export function matiereDeBase(matiere: string): string {
  return matiere.replace(/\s*\(.*\)\s*$/, "").trim();
}

const comparable = (m: string) =>
  matiereDeBase(m)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export function matiereAutorisee(portee: Portee, matiere: string): boolean {
  if (portee.matieres === null) return true;
  const cible = comparable(matiere);
  return portee.matieres.some((m) => comparable(m) === cible);
}

export function cohorteAutorisee(portee: Portee, cohorteId: string | null | undefined): boolean {
  if (portee.cohortes === null) return true;
  return Boolean(cohorteId) && portee.cohortes.includes(cohorteId!);
}

/** Les rôles qu'un membre peut attribuer : seul l'admin fait des admins. */
export function rolesAttribuables(par: RoleEquipe): RoleEquipe[] {
  if (par === "admin") return ROLES_EQUIPE.map((r) => r.role);
  if (par === "responsable_prepa") return ROLES_EQUIPE.map((r) => r.role).filter((r) => r !== "admin");
  return [];
}
