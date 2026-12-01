"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigerPrepa } from "@/lib/admin";
import { instantDepuisHeureParis } from "@/lib/heure-paris";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Planning de la semaine de prépa : placer une épreuve sur un créneau, placer
 * les oraux, fixer les dates de la semaine de prépa d'une session. Réservé à
 * l'admin et à la responsable des prépas, comme les réglages des sessions.
 */

const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const HEURE = /^\d{2}:\d{2}$/;

function retour(donnees: FormData, message?: string) {
  const base = String(donnees.get("retour") ?? "/admin/planning");
  const sur = base.startsWith("/admin/planning") ? base : "/admin/planning";
  revalidatePath("/admin/planning");
  revalidatePath("/concours-blancs/planning");
  redirect(message ? `${sur}${sur.includes("?") ? "&" : "?"}message=${encodeURIComponent(message)}` : sur);
}

/**
 * Une épreuve sur un créneau : ouverture à l'heure choisie, fermeture à la fin
 * de la durée. Un élève qui commence en retard a moins de temps, comme en
 * conditions réelles ; un tiers-temps recule la fermeture pour lui seul.
 */
export async function placerEpreuve(donnees: FormData) {
  await exigerPrepa();
  const id = String(donnees.get("epreuveId") ?? "");
  const jour = String(donnees.get("jour") ?? "");
  const heure = String(donnees.get("heure") ?? "");
  if (!id || !JOUR.test(jour) || !HEURE.test(heure)) return retour(donnees, "Choisis une épreuve, un jour et une heure.");

  const admin = createAdminClient();
  const { data: epreuve } = await admin.from("epreuves_cb").select("duree_minutes, regles").eq("id", id).maybeSingle();
  if (!epreuve) return retour(donnees, "Épreuve introuvable.");
  const debut = instantDepuisHeureParis(`${jour}T${heure}`);
  if (!debut) return retour(donnees, "Heure illisible.");
  const fin = new Date(new Date(debut).getTime() + Number(epreuve.duree_minutes) * 60_000).toISOString();

  // Chronomètre partagé (GEIPI) : les épreuves qui partagent leur temps
  // partagent aussi leur créneau.
  const code = (epreuve.regles as Record<string, unknown> | null)?.chrono_partage;
  let ids = [id];
  if (typeof code === "string" && code) {
    const { data: ligne } = await admin.from("epreuves_cb").select("session_cb_id").eq("id", id).single();
    const { data: soeurs } = await admin
      .from("epreuves_cb")
      .select("id, regles")
      .eq("session_cb_id", ligne!.session_cb_id as string);
    ids = (soeurs ?? [])
      .filter((s) => (s.regles as Record<string, unknown> | null)?.chrono_partage === code)
      .map((s) => s.id as string);
  }
  const { error } = await admin.from("epreuves_cb").update({ fenetre_debut: debut, fenetre_fin: fin }).in("id", ids);
  if (error) return retour(donnees, `Créneau non enregistré : ${error.message}`);
  retour(donnees, ids.length > 1 ? `Créneau enregistré pour ${ids.length} épreuves au chronomètre partagé.` : "Créneau enregistré.");
}

export async function placerOral(donnees: FormData) {
  await exigerPrepa();
  const id = String(donnees.get("oralId") ?? "");
  const jour = String(donnees.get("jour") ?? "");
  const de = String(donnees.get("debut") ?? "");
  const a = String(donnees.get("fin") ?? "");
  if (!id || !JOUR.test(jour) || !HEURE.test(de) || !HEURE.test(a) || a <= de) {
    return retour(donnees, "Choisis un oral, un jour, une heure de début et une heure de fin.");
  }
  const { error } = await createAdminClient()
    .from("epreuves_orales")
    .update({ creneau_debut: instantDepuisHeureParis(`${jour}T${de}`), creneau_fin: instantDepuisHeureParis(`${jour}T${a}`) })
    .eq("id", id);
  if (error) return retour(donnees, `Créneau non enregistré : ${error.message}`);
  retour(donnees, "Oraux placés.");
}

export async function fixerSemainePrepa(donnees: FormData) {
  await exigerPrepa();
  const id = String(donnees.get("sessionId") ?? "");
  const debut = String(donnees.get("debut") ?? "");
  const fin = String(donnees.get("fin") ?? "");
  const vide = !debut && !fin;
  if (!id || (!vide && (!JOUR.test(debut) || !JOUR.test(fin) || fin < debut))) {
    return retour(donnees, "Donne le premier et le dernier jour de la semaine de prépa.");
  }
  const { error } = await createAdminClient()
    .from("sessions_cb")
    .update({ prepa_debut: vide ? null : debut, prepa_fin: vide ? null : fin })
    .eq("id", id);
  if (error) return retour(donnees, `Dates non enregistrées : ${error.message}`);
  retour(donnees, "Semaine de prépa enregistrée.");
}
