"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigerComptes } from "@/lib/admin";
import { emailInvitationEquipe, envoyerEmail } from "@/lib/emails";
import { libelleRole, rolesAttribuables, ROLES_A_COHORTES, type RoleEquipe } from "@/lib/equipe";
import { urlSite } from "@/lib/site";
import { createAdminClient } from "@/lib/supabase/admin";

export type EtatCompte = { message?: string; succes?: string };

/**
 * Comptes de l'équipe (réorganisation du back-office, étape 2).
 *
 * Admin et responsable des prépas invitent, changent les rôles et les
 * affectations, retirent un accès. Garde-fous : personne ne modifie son propre
 * compte ici (pas d'auto-promotion, pas d'auto-blocage), seul un admin crée ou
 * touche un admin, et un email d'élève ne devient pas un compte d'équipe.
 */

function lireAffectations(donnees: FormData, role: RoleEquipe) {
  if (!ROLES_A_COHORTES.includes(role)) return [];
  const cohortes = donnees.getAll("cohortes").map(String).filter(Boolean);
  if (role !== "professeur") return cohortes.map((cohorte_id) => ({ cohorte_id, matiere: null }));
  // Professeur : chaque matière cochée dans chaque cohorte cochée.
  const matieres = donnees.getAll("matieres").map(String).filter(Boolean);
  return cohortes.flatMap((cohorte_id) => matieres.map((matiere) => ({ cohorte_id, matiere })));
}

async function enregistrerAffectations(
  userId: string,
  lignes: { cohorte_id: string; matiere: string | null }[],
) {
  const admin = createAdminClient();
  await admin.from("equipe_affectations").delete().eq("user_id", userId);
  if (lignes.length === 0) return null;
  const { error } = await admin
    .from("equipe_affectations")
    .insert(lignes.map((l) => ({ ...l, user_id: userId })));
  return error?.message ?? null;
}

async function envoyerInvitation(userId: string, email: string, prenom: string, role: string) {
  const admin = createAdminClient();
  try {
    const { data: lien, error } = await admin.auth.admin.generateLink({ type: "recovery", email });
    if (error || !lien) throw new Error(error?.message ?? "lien indisponible");
    const url = `${urlSite()}/auth/confirmer?token_hash=${lien.properties.hashed_token}&type=recovery`;
    await envoyerEmail(email, emailInvitationEquipe(prenom, libelleRole(role), url));
    await admin.from("users").update({ invite_le: new Date().toISOString() }).eq("id", userId);
    return true;
  } catch (e) {
    console.error(`Invitation non envoyée à ${email} :`, e);
    return false;
  }
}

function controleRole(par: RoleEquipe, role: string): string | null {
  if (!rolesAttribuables(par).includes(role as RoleEquipe)) return "Ce rôle ne peut pas être attribué ici.";
  return null;
}

export async function inviterMembre(_precedent: EtatCompte, donnees: FormData): Promise<EtatCompte> {
  const { role: par } = await exigerComptes();

  const prenom = String(donnees.get("prenom") ?? "").trim();
  const nom = String(donnees.get("nom") ?? "").trim();
  const email = String(donnees.get("email") ?? "").trim().toLowerCase();
  const role = String(donnees.get("role") ?? "") as RoleEquipe;
  if (!prenom || !nom) return { message: "Prénom et nom sont obligatoires." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { message: "Adresse email invalide." };
  const refus = controleRole(par, role);
  if (refus) return { message: refus };

  const affectations = lireAffectations(donnees, role);
  if (role === "professeur" && affectations.length === 0) {
    return { message: "Un professeur a au moins une cohorte et une matière." };
  }

  const admin = createAdminClient();
  const { data: existant } = await admin
    .from("users")
    .select("id, role")
    .eq("email", email)
    .maybeSingle();
  if (existant) {
    return {
      message:
        existant.role === "eleve"
          ? "Cette adresse est celle d'un compte élève : utilise une autre adresse pour l'équipe."
          : "Cette personne a déjà un compte d'équipe : modifie-la dans la liste.",
    };
  }

  const { data: cree, error: erreurAuth } = await admin.auth.admin.createUser({
    email,
    password: randomUUID() + randomUUID(),
    email_confirm: true,
  });
  if (erreurAuth || !cree.user) {
    return { message: `Création du compte impossible : ${erreurAuth?.message ?? "erreur inconnue"}` };
  }

  const { error: erreurProfil } = await admin.from("users").insert({
    id: cree.user.id,
    email,
    role,
    nom,
    prenom,
    email_verifie: true,
    autorisation_parentale: "non_requise",
    cgu_acceptees_date: null,
  });
  if (erreurProfil) {
    // Pas de compte d'authentification orphelin.
    await admin.auth.admin.deleteUser(cree.user.id);
    return { message: `Création du profil impossible : ${erreurProfil.message}` };
  }

  const erreur = await enregistrerAffectations(cree.user.id, affectations);
  if (erreur) return { message: `Compte créé, mais affectations non enregistrées : ${erreur}` };

  const envoye = await envoyerInvitation(cree.user.id, email, prenom, role);
  revalidatePath("/admin/comptes");
  return {
    succes: envoye
      ? `${prenom} ${nom} est invité·e : un email lui permet de choisir son mot de passe.`
      : `Compte créé pour ${prenom} ${nom}, mais l'email n'est pas parti : renvoie l'invitation depuis sa fiche.`,
  };
}

/** Le membre visé, s'il peut être modifié par la personne connectée. */
async function membreModifiable(id: string) {
  const { role: par, userId } = await exigerComptes();
  if (id === userId) return { refus: "Ton propre compte ne se modifie pas ici." } as const;
  const { data: membre } = await createAdminClient()
    .from("users")
    .select("id, email, prenom, role")
    .eq("id", id)
    .maybeSingle();
  if (!membre || membre.role === "eleve") return { refus: "Membre introuvable." } as const;
  if (membre.role === "admin" && par !== "admin") {
    return { refus: "Seul un administrateur modifie un administrateur." } as const;
  }
  return { par, membre } as const;
}

export async function modifierMembre(_precedent: EtatCompte, donnees: FormData): Promise<EtatCompte> {
  const id = String(donnees.get("id") ?? "");
  const cible = await membreModifiable(id);
  if ("refus" in cible) return { message: cible.refus };

  const role = String(donnees.get("role") ?? "") as RoleEquipe;
  const refus = controleRole(cible.par, role);
  if (refus) return { message: refus };

  const affectations = lireAffectations(donnees, role);
  if (role === "professeur" && affectations.length === 0) {
    return { message: "Un professeur a au moins une cohorte et une matière." };
  }

  const admin = createAdminClient();
  const { error } = await admin.from("users").update({ role }).eq("id", id);
  if (error) return { message: `Rôle non enregistré : ${error.message}` };
  const erreur = await enregistrerAffectations(id, affectations);
  if (erreur) return { message: `Affectations non enregistrées : ${erreur}` };

  revalidatePath("/admin/comptes");
  revalidatePath(`/admin/comptes/${id}`);
  return { succes: "Enregistré." };
}

export async function renvoyerInvitation(formulaire: FormData) {
  const id = String(formulaire.get("id") ?? "");
  const cible = await membreModifiable(id);
  if ("refus" in cible) return;
  await envoyerInvitation(id, cible.membre.email as string, cible.membre.prenom as string, cible.membre.role as string);
  revalidatePath(`/admin/comptes/${id}`);
}

/**
 * Retirer l'accès : le compte est suspendu (la connexion est refusée, et le
 * proxy ferme une session déjà ouverte) et ses affectations sont effacées.
 * Rien n'est supprimé : ses corrections, notes d'oral et historiques gardent
 * leur auteur.
 */
export async function basculerAcces(formulaire: FormData) {
  const id = String(formulaire.get("id") ?? "");
  const cible = await membreModifiable(id);
  if ("refus" in cible) return;
  const admin = createAdminClient();
  const { data } = await admin.from("users").select("suspendu").eq("id", id).maybeSingle();
  const retirer = !data?.suspendu;
  await admin.from("users").update({ suspendu: retirer }).eq("id", id);
  if (retirer) await admin.from("equipe_affectations").delete().eq("user_id", id);
  revalidatePath("/admin/comptes");
  redirect(`/admin/comptes/${id}`);
}
