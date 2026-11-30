import "server-only";

import { redirect } from "next/navigation";
import { construirePortee, type Portee, type RoleEquipe } from "@/lib/equipe";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type RoleStaff = RoleEquipe;

const ROLES_STAFF: readonly string[] = [
  "admin",
  "contributeur",
  "responsable_prepa",
  // Les rôles à cohortes franchissent la porte du back-office ; chaque page
  // les renvoie ou les restreint par sa propre garde (étape 2 de la
  // réorganisation : comptes et rôles).
  "coordinateur",
  "professeur",
  "jury_oral",
];

/**
 * Garde du back-office (§4). Renvoie le rôle, ou redirige.
 *
 * Les pages du back-office lisent ensuite avec le client authentifié, pas avec
 * le service_role : la RLS reste donc la barrière réelle, et ce garde ne fait
 * qu'éviter d'afficher une page vide à un élève égaré.
 */
export async function exigerStaff(): Promise<{
  role: RoleStaff;
  userId: string;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/connexion?suite=/admin");

  const { data: profil } = await supabase
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profil || !ROLES_STAFF.includes(profil.role)) {
    redirect("/tableau-de-bord");
  }

  return { role: profil.role as RoleStaff, userId: user.id };
}

/**
 * Section Oraux (module concours blancs, §5.5) : tous les rôles sauf le
 * contributeur, qui ne voit pas les élèves. Coordinateur, professeur et jury
 * d'oral n'y voient que les élèves de leurs cohortes : appliquer la portée.
 */
export async function exigerOraux(): Promise<Portee> {
  const { role, userId } = await exigerStaff();
  if (role === "contributeur") redirect("/admin");
  return porteeDe(role, userId);
}

/** Sections réservées à l'admin : les barèmes engagent la note des élèves. */
export async function exigerAdmin() {
  const { role, userId } = await exigerStaff();
  if (role !== "admin") redirect("/admin");
  return { role, userId };
}

/**
 * Section Prépa (module concours blancs, §5) : admin et responsable des
 * prépas. Le contributeur en est exclu — il relit du contenu, il n'a pas à
 * voir les listes d'élèves de la prépa, qui sont des données personnelles de
 * mineurs.
 */
export async function exigerPrepa() {
  const { role, userId } = await exigerStaff();
  if (role !== "admin" && role !== "responsable_prepa") redirect("/admin");
  return { role, userId };
}

/**
 * Contenu (annales, relecture, banque de questions) : admin, responsable des
 * prépas, contributeur. Les rôles à cohortes passent par l'espace Sujets.
 */
export async function exigerContenu() {
  const { role, userId } = await exigerStaff();
  if (role !== "admin" && role !== "responsable_prepa" && role !== "contributeur") {
    redirect("/admin");
  }
  return { role, userId };
}

/**
 * Espace Sujets (module concours blancs) : relire et corriger les questions.
 * Le professeur n'y voit que sa matière : appliquer la portée.
 */
export async function exigerSujets(): Promise<Portee> {
  const { role, userId } = await exigerStaff();
  if (role === "jury_oral") redirect("/admin");
  return porteeDe(role, userId);
}

/**
 * Suivi des cohortes (bilans, dérogations, correction) : admin, responsable
 * des prépas et coordinateur, celui-ci pour ses seules cohortes.
 */
export async function exigerSuivi(): Promise<Portee> {
  const { role, userId } = await exigerStaff();
  if (role !== "admin" && role !== "responsable_prepa" && role !== "coordinateur") {
    redirect("/admin");
  }
  return porteeDe(role, userId);
}

/** Lecture des bilans : le suivi, plus le professeur pour ses élèves. */
export async function exigerLectureBilans(): Promise<Portee> {
  const { role, userId } = await exigerStaff();
  if (role === "contributeur" || role === "jury_oral") redirect("/admin");
  return porteeDe(role, userId);
}

/**
 * Comptes rendus de la semaine : le professeur écrit les siens, le
 * coordinateur lit ceux de ses cohortes, la responsable lit tout et peut
 * remplir à la place d'un professeur. Le contributeur et le jury d'oral n'y
 * ont pas accès.
 */
export async function exigerComptesRendus(): Promise<Portee> {
  const { role, userId } = await exigerStaff();
  if (role === "contributeur" || role === "jury_oral") redirect("/admin");
  return porteeDe(role, userId);
}

/** Comptes de l'équipe : admin et responsable des prépas. */
export async function exigerComptes() {
  return exigerPrepa();
}

/** La portée d'un membre de l'équipe : ses cohortes et, s'il enseigne, sa matière. */
export async function porteeDe(role: RoleStaff, userId: string): Promise<Portee> {
  const { data } = await createAdminClient()
    .from("equipe_affectations")
    .select("cohorte_id, matiere")
    .eq("user_id", userId);
  return construirePortee(
    role,
    userId,
    (data ?? []).map((a) => ({
      cohorteId: a.cohorte_id as string,
      matiere: (a.matiere as string | null) ?? null,
    })),
  );
}
