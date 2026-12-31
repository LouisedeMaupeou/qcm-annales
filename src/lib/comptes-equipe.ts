import "server-only";

import { matiereDeBase, type RoleEquipe } from "@/lib/equipe";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Comptes de l'équipe pédagogique (réorganisation du back-office, étape 2) :
 * lecture des membres, de leurs affectations, et des listes de choix
 * (cohortes, matières).
 */

export type MembreEquipe = {
  id: string;
  prenom: string;
  nom: string;
  email: string;
  role: RoleEquipe;
  suspendu: boolean;
  inviteLe: string | null;
  affectations: { cohorteId: string; cohorte: string; matiere: string | null }[];
};

const ROLES: RoleEquipe[] = [
  "admin",
  "responsable_prepa",
  "coordinateur",
  "professeur",
  "jury_oral",
  "contributeur",
];

export async function listerEquipe(): Promise<MembreEquipe[]> {
  const admin = createAdminClient();
  const [{ data: membres }, { data: affectations }] = await Promise.all([
    admin
      .from("users")
      .select("id, prenom, nom, email, role, suspendu, invite_le")
      .in("role", ROLES)
      .order("nom"),
    admin.from("equipe_affectations").select("user_id, cohorte_id, matiere, cohortes(nom)"),
  ]);

  const parMembre = new Map<string, MembreEquipe["affectations"]>();
  for (const a of affectations ?? []) {
    const id = a.user_id as string;
    if (!parMembre.has(id)) parMembre.set(id, []);
    parMembre.get(id)!.push({
      cohorteId: a.cohorte_id as string,
      cohorte: (a.cohortes as unknown as { nom: string } | null)?.nom ?? "—",
      matiere: (a.matiere as string | null) ?? null,
    });
  }

  return (membres ?? []).map((m) => ({
    id: m.id as string,
    prenom: m.prenom as string,
    nom: m.nom as string,
    email: m.email as string,
    role: m.role as RoleEquipe,
    suspendu: Boolean(m.suspendu),
    inviteLe: (m.invite_le as string | null) ?? null,
    affectations: parMembre.get(m.id as string) ?? [],
  }));
}

export async function chargerMembre(id: string): Promise<MembreEquipe | null> {
  return (await listerEquipe()).find((m) => m.id === id) ?? null;
}

export async function cohortesActives(): Promise<{ id: string; nom: string }[]> {
  const { data } = await createAdminClient()
    .from("cohortes")
    .select("id, nom")
    .eq("active", true)
    .order("nom");
  return (data ?? []).map((c) => ({ id: c.id as string, nom: c.nom as string }));
}

/**
 * Les enseignements qui n'ont pas d'épreuve écrite de concours blanc : un
 * professeur d'oral doit pouvoir être affecté à sa matière et rédiger ses
 * comptes rendus, même si aucune épreuve ne porte ce nom.
 */
const MATIERES_SANS_EPREUVE = ["Oral"];

/**
 * Les matières enseignées : celles des épreuves de concours blancs, ramenées à
 * leur base, plus les enseignements sans épreuve écrite.
 */
export async function matieresEnseignees(): Promise<string[]> {
  const { data } = await createAdminClient().from("epreuves_cb").select("matiere");
  const matieres = new Set([
    ...(data ?? []).map((e) => matiereDeBase(e.matiere as string)),
    ...MATIERES_SANS_EPREUVE,
  ]);
  return [...matieres].sort((a, b) => a.localeCompare(b, "fr"));
}
