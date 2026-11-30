"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  copieOuverte,
  enregistrerReponse,
  ouvrirPassage,
  remettre,
  type ReponseEleveCb,
} from "@/lib/passage-cb";
import {
  confirmerDepot,
  lireCopieManuscrite,
  photosDeLaCopie,
  preparerDepot,
  retirerPhoto,
  type PhotoCopie,
} from "@/lib/copie-manuscrite";

/** Actions du passage élève (module concours blancs, §4.3). */

async function exigerEleve() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/connexion?suite=/concours-blancs");
  return user.id;
}

/** Démarre ou reprend la copie, puis ouvre l'écran de composition. */
export async function commencer(formulaire: FormData) {
  const userId = await exigerEleve();
  const epreuveId = String(formulaire.get("epreuveId") ?? "");

  const resultat = await ouvrirPassage(userId, epreuveId);
  if ("refus" in resultat) {
    redirect(`/concours-blancs?refus=${resultat.refus}`);
  }

  redirect(`/concours-blancs/${epreuveId}`);
}

export type EtatSauvegarde = { enregistreLe?: number; refus?: string };

/**
 * Sauvegarde continue : appelée à chaque geste de l'élève.
 *
 * Renvoie un état plutôt que de rediriger — l'écran doit rester en place,
 * c'est tout l'intérêt. Un refus (échéance dépassée) est remonté pour que
 * l'écran bascule de lui-même sur la confirmation de remise.
 */
export async function sauvegarder(
  _precedent: EtatSauvegarde,
  donnees: FormData,
): Promise<EtatSauvegarde> {
  const userId = await exigerEleve();

  const epreuveId = String(donnees.get("epreuveId") ?? "");
  const questionId = String(donnees.get("questionId") ?? "");

  let reponse: ReponseEleveCb;
  try {
    reponse = JSON.parse(String(donnees.get("reponse") ?? "{}")) as ReponseEleveCb;
  } catch {
    return { refus: "illisible" };
  }

  const resultat = await enregistrerReponse(userId, epreuveId, questionId, reponse);
  if ("refus" in resultat) return { refus: resultat.refus };

  return { enregistreLe: Date.now() };
}

/** Remise, par l'élève ou par le chronomètre. */
export async function remettreCopie(formulaire: FormData) {
  const userId = await exigerEleve();
  const epreuveId = String(formulaire.get("epreuveId") ?? "");

  await remettre(userId, epreuveId);

  revalidatePath("/concours-blancs");
  redirect(`/concours-blancs/${epreuveId}?remise=ok`);
}

// --- Copie manuscrite (GEIPI) ------------------------------------------------
// Chaque geste revérifie la copie : ouverte, à l'élève, dans les temps, et
// d'une épreuve qui se compose sur papier.

export type EtatPhotos = { photos?: PhotoCopie[]; refus?: string };

async function copieManuscriteOuverte(epreuveId: string) {
  const userId = await exigerEleve();
  const copie = await copieOuverte(userId, epreuveId);
  if ("refus" in copie) return copie;
  if (!lireCopieManuscrite(copie.regles)) return { refus: "interdit" as const };
  return copie;
}

/** Une URL de dépôt signée pour la prochaine photo. */
export async function preparerPhoto(
  epreuveId: string,
): Promise<{ chemin?: string; jeton?: string; refus?: string }> {
  const copie = await copieManuscriteOuverte(epreuveId);
  if ("refus" in copie) return { refus: copie.refus };
  return preparerDepot(copie.passageId);
}

/** La photo est déposée : on l'inscrit dans la copie. */
export async function confirmerPhoto(epreuveId: string, chemin: string): Promise<EtatPhotos> {
  const copie = await copieManuscriteOuverte(epreuveId);
  if ("refus" in copie) return { refus: copie.refus };
  const resultat = await confirmerDepot(copie.passageId, chemin);
  if ("refus" in resultat) return { refus: resultat.refus };
  return { photos: await photosDeLaCopie(copie.passageId) };
}

/** Retire une photo ratée, tant que la copie n'est pas remise. */
export async function supprimerPhoto(epreuveId: string, photoId: string): Promise<EtatPhotos> {
  const copie = await copieManuscriteOuverte(epreuveId);
  if ("refus" in copie) return { refus: copie.refus };
  const resultat = await retirerPhoto(copie.passageId, photoId);
  if ("refus" in resultat) return { refus: resultat.refus };
  return { photos: await photosDeLaCopie(copie.passageId) };
}
