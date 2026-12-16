/**
 * Ajout d'un élève à une cohorte, saisi à la main (module concours blancs, §5.1).
 *
 * L'import de liste reste la voie normale pour une cohorte entière ; ce
 * formulaire sert aux arrivées isolées — un élève inscrit tard, une adresse
 * corrigée — pour lesquelles préparer un fichier CSV était disproportionné.
 * Les règles sont celles d'une ligne de l'import : prénom, nom et email
 * obligatoires, email en minuscules, email du parent facultatif mais valide.
 */

/** Même motif que l'import de liste (`src/lib/cohortes.ts`). */
const EMAIL = /^[^@\s]+@[^@\s.]+\.[^@\s]+$/;

export type EleveSaisi = {
  prenom: string;
  nom: string;
  email: string;
  emailParent: string | null;
};

/** Les espaces multiples d'un copier-coller ne doivent pas finir dans le nom. */
const propre = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ");

export function validerEleveSaisi(champs: {
  prenom: unknown;
  nom: unknown;
  email: unknown;
  emailParent?: unknown;
}): { eleve: EleveSaisi } | { erreur: string } {
  const prenom = propre(champs.prenom);
  const nom = propre(champs.nom);
  const email = propre(champs.email).toLowerCase();
  const emailParent = propre(champs.emailParent).toLowerCase();

  if (!prenom || !nom) return { erreur: "Le prénom et le nom sont obligatoires." };
  if (!EMAIL.test(email)) return { erreur: `Adresse email invalide : « ${email} ».` };
  if (emailParent && !EMAIL.test(emailParent)) {
    return { erreur: `Adresse email du parent invalide : « ${emailParent} ».` };
  }
  if (emailParent && emailParent === email) {
    return { erreur: "L'email du parent doit être différent de celui de l'élève." };
  }

  return { eleve: { prenom, nom, email, emailParent: emailParent || null } };
}
