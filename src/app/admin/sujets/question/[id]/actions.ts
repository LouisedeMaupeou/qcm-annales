"use server";

import { revalidatePath } from "next/cache";
import { exigerSujets } from "@/lib/admin";
import { corrigerPassage } from "@/lib/correction-cb-execution";
import {
  comparerQuestion,
  normaliser,
  type QuestionEditable,
} from "@/lib/modifications-question";
import { chargerQuestionSujet, questionAutorisee } from "@/lib/sujets-cb";
import { createAdminClient } from "@/lib/supabase/admin";

export type EtatSujet = { message?: string; succes?: string };

const STATUTS = ["brouillon", "a_verifier", "publie", "depubliee"];
const TYPES_ERREUR = ["cours", "methode", "calcul", "lecture"];
const FORMATS_FIGURE: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};
const FIGURE_MAX_OCTETS = 5 * 1024 * 1024;

/**
 * Enregistre une question depuis l'espace Sujets.
 *
 * Tout ce que l'élève voit ou lira dans sa correction se modifie ici. Trois
 * garde-fous :
 * - chaque champ changé laisse une ligne dans l'historique de la question ;
 * - une bonne réponse changée recorrige aussitôt toutes les copies remises
 *   des épreuves qui contiennent la question (la correction est idempotente
 *   et garde les points attribués à la main) ;
 * - les bilans déjà envoyés ne sont pas renvoyés : on dit combien sont
 *   concernés, la responsable décide.
 */
export async function enregistrerSujet(
  _precedent: EtatSujet,
  donnees: FormData,
): Promise<EtatSujet> {
  const portee = await exigerSujets();
  const { userId } = portee;
  const admin = createAdminClient();

  const id = String(donnees.get("id") ?? "");
  const actuelle = await chargerQuestionSujet(id);
  if (!actuelle) return { message: "Question introuvable." };
  if (!questionAutorisee(portee, actuelle)) {
    return { message: "Cette question n'est pas dans ta matière." };
  }

  const lire = (nom: string) => String(donnees.get(nom) ?? "");
  const statut = lire("statut");
  if (!STATUTS.includes(statut)) return { message: "Statut inconnu." };

  const envoyee: QuestionEditable = {
    enonce: lire("enonce"),
    enonceCommun: normaliser(lire("enonceCommun")),
    chapitre: lire("chapitre").trim(),
    sousChapitre: normaliser(lire("sousChapitre")),
    correction: normaliser(lire("correction")),
    aReprendre: normaliser(lire("aReprendre")),
    methode: normaliser(lire("methode")),
    statut,
    imageUrl: actuelle.imageUrl,
    // L'ordre et l'identité des propositions viennent de la base : le
    // formulaire ne peut ni en ajouter ni en réordonner.
    propositions: actuelle.propositions.map((p) => ({
      id: p.id,
      texte: lire(`texte-${p.id}`),
      correcte: donnees.get(`correcte-${p.id}`) === "on",
      retroaction: normaliser(lire(`erreur-${p.id}`)),
      typeErreur: TYPES_ERREUR.includes(lire(`type-${p.id}`)) ? lire(`type-${p.id}`) : null,
    })),
  };

  if (!envoyee.chapitre) return { message: "Le chapitre est obligatoire." };
  if (actuelle.type !== "redaction") {
    if (envoyee.propositions.some((p) => !normaliser(p.texte))) {
      return { message: "Une proposition ne peut pas être vide." };
    }
    const nb = envoyee.propositions.filter((p) => p.correcte).length;
    if (actuelle.type === "choix_unique" && nb !== 1) {
      return { message: `Un choix unique a exactement une bonne réponse (${nb} cochée·s).` };
    }
    if (actuelle.type === "choix_multiple" && nb === 0) {
      return { message: "Coche au moins une bonne réponse." };
    }
  }
  if (!normaliser(envoyee.enonce) && !actuelle.imageUrl && !normaliser(envoyee.enonceCommun)) {
    return { message: "Sans énoncé ni figure, la question serait servie vide." };
  }

  // --- Figure ---------------------------------------------------------------
  const fichier = donnees.get("figure");
  if (donnees.get("retirerFigure") === "on") {
    envoyee.imageUrl = null;
  } else if (fichier instanceof File && fichier.size > 0) {
    const extension = FORMATS_FIGURE[fichier.type];
    if (!extension) return { message: "Figure : PNG, JPEG ou WebP uniquement." };
    if (fichier.size > FIGURE_MAX_OCTETS) return { message: "Figure : 5 Mo au plus." };
    // Nouveau nom à chaque dépôt : l'ancien fichier reste, l'historique peut y renvoyer.
    const chemin = `${actuelle.epreuveIdExterne ?? "sans-epreuve"}/${id}-${Date.now()}.${extension}`;
    const { error } = await admin.storage
      .from("concours-blancs")
      .upload(chemin, fichier, { contentType: fichier.type });
    if (error) return { message: `Figure non déposée : ${error.message}` };
    envoyee.imageUrl = chemin;
  }

  const { lignes, cleChangee } = comparerQuestion(actuelle, envoyee);
  if (lignes.length === 0) return { succes: "Aucun changement." };

  // --- Écriture ---------------------------------------------------------------
  const { error: eQuestion } = await admin
    .from("questions")
    .update({
      enonce: envoyee.enonce.trim(),
      chapitre: envoyee.chapitre,
      sous_chapitre: envoyee.sousChapitre,
      // La copie corrigée lit retroaction_ciblee, la file de correction lit
      // explication : l'import écrit les deux, on les garde alignées.
      retroaction_ciblee: envoyee.correction,
      explication: envoyee.correction,
      explication_origine: envoyee.correction ? "humaine" : null,
      explication_relue: Boolean(envoyee.correction),
      travail_a_realiser: envoyee.aReprendre,
      methode: envoyee.methode,
      statut: envoyee.statut as "brouillon" | "a_verifier" | "publie" | "depubliee",
      image_url: envoyee.imageUrl,
    })
    .eq("id", id);
  if (eQuestion) return { message: `Enregistrement impossible : ${eQuestion.message}` };

  if (normaliser(actuelle.enonceCommun) !== envoyee.enonceCommun) {
    const { error } = await admin
      .from("blocs")
      .update({ enonce_commun: envoyee.enonceCommun })
      .eq("id", actuelle.blocId);
    if (error) return { message: `Énoncé commun non enregistré : ${error.message}` };
  }

  for (const p of envoyee.propositions) {
    const { error } = await admin
      .from("reponses_possibles")
      .update({
        texte: p.texte.trim(),
        est_correcte: p.correcte,
        retroaction: p.retroaction,
        // Une bonne réponse n'a pas d'erreur à typer.
        type_erreur: p.correcte ? null : (p.typeErreur ?? null),
      })
      .eq("id", p.id)
      .eq("question_id", id);
    if (error) return { message: `Proposition non enregistrée : ${error.message}` };
  }

  // --- Recorrection -----------------------------------------------------------
  let recorrigees = 0;
  let bilansEnvoyes = 0;
  if (cleChangee) {
    const epreuveCbIds = actuelle.epreuves.map((e) => e.epreuveCbId);
    const { data: copies } = epreuveCbIds.length
      ? await admin
          .from("passages")
          .select("id, user_id, epreuves_cb(session_cb_id)")
          .in("epreuve_cb_id", epreuveCbIds)
          .in("statut", ["remis", "corrige"])
      : { data: [] };
    for (const c of copies ?? []) {
      await corrigerPassage(c.id as string);
      recorrigees += 1;
    }

    // Un bilan envoyé a figé ses chiffres dans le PDF de l'email : la page en
    // ligne se recalcule, la pièce jointe non.
    const sessions = [
      ...new Set(
        (copies ?? [])
          .map((c) => (c.epreuves_cb as unknown as { session_cb_id: string } | null)?.session_cb_id)
          .filter(Boolean) as string[],
      ),
    ];
    const eleves = [...new Set((copies ?? []).map((c) => c.user_id as string))];
    if (sessions.length && eleves.length) {
      const { count } = await admin
        .from("bilans")
        .select("id", { count: "exact", head: true })
        .in("session_cb_id", sessions)
        .in("user_id", eleves)
        .eq("statut", "envoye");
      bilansEnvoyes = count ?? 0;
    }
  }

  const { error: eJournal } = await admin.from("question_modifications").insert(
    lignes.map((l) => ({
      question_id: id,
      auteur_id: userId,
      champ: l.champ,
      avant: l.avant,
      apres: l.apres,
      copies_recorrigees: l.champ === "bonne réponse" ? recorrigees : null,
    })),
  );
  // L'enregistrement a eu lieu : un historique manquant ne doit pas le faire croire raté.
  if (eJournal) console.error(`Historique de la question ${id} non écrit : ${eJournal.message}`);

  revalidatePath(`/admin/sujets/question/${id}`);
  if (actuelle.epreuveIdExterne) {
    revalidatePath(`/admin/sujets/${encodeURIComponent(actuelle.epreuveIdExterne)}`);
  }

  const morceaux = [
    `Enregistré : ${lignes.length} modification${lignes.length > 1 ? "s" : ""}.`,
  ];
  if (cleChangee) {
    morceaux.push(
      recorrigees > 0
        ? `Bonne réponse changée : ${recorrigees} copie${recorrigees > 1 ? "s" : ""} recorrigée${recorrigees > 1 ? "s" : ""}.`
        : "Bonne réponse changée : aucune copie remise à recorriger.",
    );
    if (bilansEnvoyes > 0) {
      morceaux.push(
        `${bilansEnvoyes} bilan${bilansEnvoyes > 1 ? "s" : ""} déjà envoyé${bilansEnvoyes > 1 ? "s" : ""} : le PDF reçu par email garde l'ancienne note, la page en ligne est à jour.`,
      );
    }
  }
  return { succes: morceaux.join(" ") };
}
