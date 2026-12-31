import "server-only";

import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Copie manuscrite : les photos des feuilles d'un élève (retour de test de
 * Noël 2026, GEIPI).
 *
 * Les problèmes rédigés se composent sur papier, dans les cadres du
 * document-réponse : formules, schémas, courbe à tracer. L'élève photographie
 * ses feuilles et les dépose dans sa copie avant la remise ; la correctrice
 * les lit dans la file de correction manuelle.
 *
 * Ce module ne vérifie pas l'accès : l'appelant s'assure d'abord que la copie
 * est ouverte, à l'élève, et dans les temps (`copieOuverte` de passage-cb).
 * Le navigateur dépose le fichier directement dans le stockage, par une URL
 * signée à usage unique : une photo ne transite pas par le serveur, dont le
 * corps de requête est limité.
 */

export const COMPARTIMENT_COPIES = "copies-manuscrites";
const COMPARTIMENT_SUJETS = "concours-blancs";
/** Une copie GEIPI tient en trois pages ; de quoi recommencer quelques photos. */
export const PHOTOS_MAXIMUM = 20;

export type PhotoCopie = { id: string; url: string | null; ordre: number };

/** L'épreuve se compose-t-elle sur papier, photographié ? */
export function lireCopieManuscrite(regles: Record<string, unknown> | null | undefined) {
  if (regles?.copie_manuscrite !== true) return null;
  const doc = regles.document_reponse;
  // Le sujet entier en un PDF, pour qui compose sur papier et préfère
  // l'avoir sous les yeux ou l'imprimer plutôt que de le lire à l'écran.
  const sujet = regles.sujet_pdf;
  return {
    documentReponse: typeof doc === "string" && doc.trim() ? doc.trim() : null,
    sujet: typeof sujet === "string" && sujet.trim() ? sujet.trim() : null,
  };
}

/** Les photos d'une copie, dans l'ordre de dépôt, avec des URL signées. */
export async function photosDeLaCopie(passageId: string, secondes = 3600): Promise<PhotoCopie[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("passage_photos")
    .select("id, chemin, ordre")
    .eq("passage_id", passageId)
    .order("ordre");
  const lignes = data ?? [];
  if (lignes.length === 0) return [];

  const { data: signees } = await admin.storage
    .from(COMPARTIMENT_COPIES)
    .createSignedUrls(lignes.map((l) => l.chemin as string), secondes);
  const urls = new Map((signees ?? []).map((s) => [s.path, s.signedUrl]));
  return lignes.map((l) => ({
    id: l.id as string,
    url: urls.get(l.chemin as string) ?? null,
    ordre: l.ordre as number,
  }));
}

/** URL signée du document-réponse à imprimer, s'il y en a un. */
export async function urlDocumentReponse(
  chemin: string | null,
  secondes = 3600,
  nomFichier = "document-reponse.pdf",
) {
  if (!chemin) return null;
  const { data } = await createAdminClient()
    .storage.from(COMPARTIMENT_SUJETS)
    .createSignedUrl(chemin, secondes, { download: nomFichier });
  return data?.signedUrl ?? null;
}

/** Prépare le dépôt d'une photo : un chemin neuf et son URL de dépôt signée. */
export async function preparerDepot(passageId: string) {
  const admin = createAdminClient();
  const { count } = await admin
    .from("passage_photos")
    .select("id", { count: "exact", head: true })
    .eq("passage_id", passageId);
  if ((count ?? 0) >= PHOTOS_MAXIMUM) return { refus: "trop_de_photos" as const };

  const chemin = `${passageId}/${randomUUID()}.jpg`;
  const { data, error } = await admin.storage
    .from(COMPARTIMENT_COPIES)
    .createSignedUploadUrl(chemin);
  if (error || !data) return { refus: "stockage" as const };
  return { chemin, jeton: data.token };
}

/**
 * Enregistre la photo déposée. Le chemin doit appartenir à la copie, et le
 * fichier exister : un chemin inventé ne s'inscrit pas.
 */
export async function confirmerDepot(passageId: string, chemin: string) {
  if (!chemin.startsWith(`${passageId}/`) || chemin.includes("..")) {
    return { refus: "interdit" as const };
  }
  const admin = createAdminClient();
  const nom = chemin.slice(passageId.length + 1);
  const { data: fichiers } = await admin.storage
    .from(COMPARTIMENT_COPIES)
    .list(passageId, { search: nom, limit: 1 });
  if (!fichiers?.some((f) => f.name === nom)) return { refus: "absente" as const };

  const { data: derniere } = await admin
    .from("passage_photos")
    .select("ordre")
    .eq("passage_id", passageId)
    .order("ordre", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await admin.from("passage_photos").upsert(
    { passage_id: passageId, chemin, ordre: ((derniere?.ordre as number | undefined) ?? 0) + 1 },
    { onConflict: "chemin" },
  );
  if (error) return { refus: "stockage" as const };
  return { ok: true as const };
}

/** Retire une photo de la copie : la ligne et le fichier. */
export async function retirerPhoto(passageId: string, photoId: string) {
  const admin = createAdminClient();
  const { data: photo } = await admin
    .from("passage_photos")
    .select("id, chemin")
    .eq("id", photoId)
    .eq("passage_id", passageId)
    .maybeSingle();
  if (!photo) return { refus: "interdit" as const };
  await admin.storage.from(COMPARTIMENT_COPIES).remove([photo.chemin as string]);
  await admin.from("passage_photos").delete().eq("id", photo.id);
  return { ok: true as const };
}
