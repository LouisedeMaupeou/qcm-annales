"use server";

import { revalidatePath } from "next/cache";
import { exigerSuivi } from "@/lib/admin";
import { eleveAutorise } from "@/lib/portee-eleves";
import { createAdminClient } from "@/lib/supabase/admin";
import { corrigerPassage } from "@/lib/correction-cb-execution";
import { instantDepuisHeureParis } from "@/lib/heure-paris";
import { tiersTemps } from "@/lib/derogation-cb";
import { COMPARTIMENT_COPIES } from "@/lib/copie-manuscrite";

/**
 * Dérogations par élève (retour de test de Noël 2026, sur le modèle de
 * Moodle) : tiers-temps, fenêtre propre, réponses comptées, nouvelle
 * tentative.
 */

export type EtatDerogation = { succes?: string; message?: string };

/** Recorrige les copies remises d'un élève : sa dérogation a pu changer le barème. */
async function recorriger(userId: string, epreuveIds: string[]) {
  const { data: copies } = await createAdminClient()
    .from("passages")
    .select("id")
    .eq("user_id", userId)
    .in("epreuve_cb_id", epreuveIds)
    .in("statut", ["remis", "corrige"]);
  for (const c of copies ?? []) await corrigerPassage(c.id as string);
  return copies?.length ?? 0;
}

export async function enregistrerDerogation(
  _precedent: EtatDerogation,
  donnees: FormData,
): Promise<EtatDerogation> {
  const portee = await exigerSuivi();
  const sessionId = String(donnees.get("sessionId") ?? "");
  const userId = String(donnees.get("userId") ?? "");
  if (userId && !(await eleveAutorise(portee, userId))) return { message: "Élève hors de tes cohortes." };
  const cible = String(donnees.get("epreuveId") ?? "");
  if (!userId) return { message: "Choisis un élève." };
  if (!cible) return { message: "Choisis une épreuve, ou toutes." };

  const admin = createAdminClient();
  const { data: epreuves } = await admin
    .from("epreuves_cb")
    .select("id, duree_minutes")
    .eq("session_cb_id", sessionId);
  const visees = (epreuves ?? []).filter((e) => cible === "toutes" || e.id === cible);
  if (visees.length === 0) return { message: "Épreuve introuvable dans cette session." };

  const entier = (cle: string) => {
    const brut = String(donnees.get(cle) ?? "").trim();
    return brut ? Number(brut) : null;
  };
  const duree = entier("dureeMinutes");
  const maximum = entier("reponsesMaximum");
  if (duree !== null && (!Number.isInteger(duree) || duree < 5 || duree > 720)) {
    return { message: "Durée : un nombre de minutes entre 5 et 720, ou vide." };
  }
  if (maximum !== null && (!Number.isInteger(maximum) || maximum < 1)) {
    return { message: "Réponses comptées : un nombre entier, ou vide." };
  }
  const debut = instantDepuisHeureParis(String(donnees.get("fenetreDebut") ?? ""));
  const fin = instantDepuisHeureParis(String(donnees.get("fenetreFin") ?? ""));
  if (debut && fin && debut >= fin) return { message: "La fenêtre se termine avant de commencer." };
  const tiers = donnees.get("tiersTemps") === "on";
  if (!tiers && duree === null && maximum === null && !debut && !fin) {
    return { message: "Rien à déroger : indique une durée, un tiers-temps, une fenêtre ou un nombre de réponses." };
  }
  const commentaire = String(donnees.get("commentaire") ?? "").trim() || null;

  const lignes = visees.map((e) => ({
    epreuve_cb_id: e.id as string,
    user_id: userId,
    // Tiers-temps : calculé sur la durée de chaque épreuve.
    duree_minutes: tiers ? tiersTemps(Number(e.duree_minutes)) : duree,
    fenetre_debut: debut,
    fenetre_fin: fin,
    reponses_maximum: maximum,
    commentaire,
    updated_at: new Date().toISOString(),
  }));
  const { error } = await admin
    .from("derogations_cb")
    .upsert(lignes, { onConflict: "epreuve_cb_id,user_id" });
  if (error) return { message: error.message };

  const recorrigees = await recorriger(userId, lignes.map((l) => l.epreuve_cb_id));
  revalidatePath(`/admin/prepa/sessions/${sessionId}/derogations`);
  return {
    succes:
      `Dérogation enregistrée sur ${lignes.length} épreuve${lignes.length > 1 ? "s" : ""}` +
      (recorrigees ? ` ; ${recorrigees} copie(s) recorrigée(s).` : "."),
  };
}

export async function retirerDerogation(formulaire: FormData) {
  const portee = await exigerSuivi();
  const sessionId = String(formulaire.get("sessionId") ?? "");
  const id = String(formulaire.get("derogationId") ?? "");
  const admin = createAdminClient();
  const { data: ligne } = await admin
    .from("derogations_cb")
    .select("user_id, epreuve_cb_id")
    .eq("id", id)
    .maybeSingle();
  if (!ligne || !(await eleveAutorise(portee, ligne.user_id as string))) return;
  await admin.from("derogations_cb").delete().eq("id", id);
  await recorriger(ligne.user_id as string, [ligne.epreuve_cb_id as string]);
  revalidatePath(`/admin/prepa/sessions/${sessionId}/derogations`);
}

/**
 * Nouvelle tentative : la copie remise est effacée (réponses et photos), et
 * l'élève recompose comme la première fois. La dérogation garde la trace du
 * nombre de tentatives accordées.
 */
export async function accorderNouvelleTentative(formulaire: FormData) {
  const portee = await exigerSuivi();
  const sessionId = String(formulaire.get("sessionId") ?? "");
  const userId = String(formulaire.get("userId") ?? "");
  if (!(await eleveAutorise(portee, userId))) return;
  const epreuveId = String(formulaire.get("epreuveId") ?? "");
  const admin = createAdminClient();

  const { data: copie } = await admin
    .from("passages")
    .select("id")
    .eq("user_id", userId)
    .eq("epreuve_cb_id", epreuveId)
    .maybeSingle();
  if (!copie) return;

  const { data: photos } = await admin
    .from("passage_photos")
    .select("chemin")
    .eq("passage_id", copie.id);
  if (photos && photos.length > 0) {
    await admin.storage.from(COMPARTIMENT_COPIES).remove(photos.map((p) => p.chemin as string));
  }
  // Les réponses et les photos suivent la copie (on delete cascade).
  await admin.from("passages").delete().eq("id", copie.id);

  const { data: existante } = await admin
    .from("derogations_cb")
    .select("id, tentatives_accordees")
    .eq("user_id", userId)
    .eq("epreuve_cb_id", epreuveId)
    .maybeSingle();
  if (existante) {
    await admin
      .from("derogations_cb")
      .update({
        tentatives_accordees: Number(existante.tentatives_accordees ?? 0) + 1,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existante.id);
  } else {
    await admin
      .from("derogations_cb")
      .insert({ user_id: userId, epreuve_cb_id: epreuveId, tentatives_accordees: 1 });
  }
  revalidatePath(`/admin/prepa/sessions/${sessionId}/derogations`);
}
