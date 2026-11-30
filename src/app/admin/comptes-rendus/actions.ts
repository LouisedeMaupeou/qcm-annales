"use server";

import { revalidatePath } from "next/cache";
import { exigerComptesRendus } from "@/lib/admin";
import { CRITERES, estNiveau, lundiDe } from "@/lib/compte-rendu";
import { couplesEcrivables, peutEcrire } from "@/lib/comptes-rendus";
import { createAdminClient } from "@/lib/supabase/admin";

export type EtatCompteRendu = { message?: string; succes?: string };

const texte = (v: FormDataEntryValue | null) => {
  const t = String(v ?? "").trim();
  return t === "" ? null : t;
};
const entier = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? "").trim() || 0);
  return Number.isInteger(n) && n >= 0 && n <= 30 ? n : 0;
};

/**
 * Enregistre (brouillon) ou publie le compte rendu d'une semaine.
 *
 * Le compte rendu est unique par cohorte, matière et semaine : un second
 * enregistrement le remplace. Les fiches élèves sont réécrites en bloc, et
 * une fiche vide n'est pas conservée. Seule la publication rend les fiches
 * « Au bilan » visibles du bilan de session.
 */
export async function enregistrerCompteRendu(
  _precedent: EtatCompteRendu,
  donnees: FormData,
): Promise<EtatCompteRendu> {
  const portee = await exigerComptesRendus();
  const cohorteId = String(donnees.get("cohorteId") ?? "");
  const matiere = String(donnees.get("matiere") ?? "").trim();
  const semaine = lundiDe(String(donnees.get("semaine") ?? ""));
  const publier = donnees.get("publier") === "oui";

  if (!cohorteId || !matiere) return { message: "Cohorte et matière manquantes." };
  const couples = await couplesEcrivables(portee);
  if (!peutEcrire(portee, couples, cohorteId, matiere)) {
    return { message: "Ce compte rendu n'est pas le tien : seule la personne qui enseigne la matière le remplit." };
  }

  const admin = createAdminClient();
  const { data: eleves } = await admin
    .from("users")
    .select("id")
    .eq("cohorte_id", cohorteId)
    .eq("role", "eleve");

  const seances = texte(donnees.get("seances"));
  const { data: rendu, error } = await admin
    .from("comptes_rendus")
    .upsert(
      {
        cohorte_id: cohorteId,
        matiere,
        semaine,
        auteur_id: portee.userId,
        seances: seances === null ? null : entier(seances),
        chapitres: texte(donnees.get("chapitres")),
        travail_donne: texte(donnees.get("travailDonne")),
        remarques: texte(donnees.get("remarques")),
        ...(publier ? { statut: "publie", publie_le: new Date().toISOString() } : {}),
      },
      { onConflict: "cohorte_id,matiere,semaine" },
    )
    .select("id, statut")
    .single();
  if (error || !rendu) return { message: `Enregistrement impossible : ${error?.message ?? "inconnu"}` };

  const fiches = (eleves ?? []).flatMap((e) => {
    const id = e.id as string;
    const criteres = Object.fromEntries(
      CRITERES.map((c) => {
        const v = donnees.get(`${c.cle}-${id}`);
        return [c.cle, estNiveau(v) ? v : null];
      }),
    );
    const ligne = {
      compte_rendu_id: rendu.id as string,
      user_id: id,
      ...criteres,
      absences: entier(donnees.get(`absences-${id}`)),
      retards: entier(donnees.get(`retards-${id}`)),
      point_fort: texte(donnees.get(`fort-${id}`)),
      a_travailler: texte(donnees.get(`travailler-${id}`)),
      objectif: texte(donnees.get(`objectif-${id}`)),
      au_bilan: donnees.get(`bilan-${id}`) === "on",
    };
    const vide =
      Object.values(criteres).every((v) => v === null) &&
      !ligne.absences && !ligne.retards && !ligne.point_fort && !ligne.a_travailler && !ligne.objectif;
    return vide ? [] : [ligne];
  });

  await admin.from("compte_rendu_eleves").delete().eq("compte_rendu_id", rendu.id);
  if (fiches.length) {
    const { error: e } = await admin.from("compte_rendu_eleves").insert(fiches);
    if (e) return { message: `Fiches élèves non enregistrées : ${e.message}` };
  }

  revalidatePath("/admin/comptes-rendus");
  return {
    succes:
      rendu.statut === "publie"
        ? `Compte rendu ${publier ? "publié" : "mis à jour (déjà publié)"} : ${fiches.length} fiche${fiches.length > 1 ? "s" : ""} élève.`
        : `Brouillon enregistré : ${fiches.length} fiche${fiches.length > 1 ? "s" : ""} élève. Publie-le pour que l'équipe le voie.`,
  };
}
