import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { lireDerogation, type Derogation } from "@/lib/derogation-cb";

/**
 * Lecture des dérogations d'un élève. La table n'a pas de politique élève :
 * seul le serveur la lit, au moment d'autoriser, de minuter et de corriger.
 */

/** Les dérogations d'un élève sur plusieurs épreuves, par épreuve. */
export async function derogationsDeLEleve(
  userId: string,
  epreuveIds: string[],
): Promise<Map<string, Derogation>> {
  if (epreuveIds.length === 0) return new Map();
  const { data } = await createAdminClient()
    .from("derogations_cb")
    .select("epreuve_cb_id, duree_minutes, fenetre_debut, fenetre_fin, reponses_maximum")
    .eq("user_id", userId)
    .in("epreuve_cb_id", epreuveIds);
  const parEpreuve = new Map<string, Derogation>();
  for (const ligne of data ?? []) {
    const d = lireDerogation(ligne);
    if (d) parEpreuve.set(ligne.epreuve_cb_id as string, d);
  }
  return parEpreuve;
}

export async function derogationDe(userId: string, epreuveCbId: string): Promise<Derogation | null> {
  return (await derogationsDeLEleve(userId, [epreuveCbId])).get(epreuveCbId) ?? null;
}
