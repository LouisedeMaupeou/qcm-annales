"use server";

import { revalidatePath } from "next/cache";
import { exigerPrepa, exigerSuivi } from "@/lib/admin";
import type { Portee } from "@/lib/equipe";
import { eleveAutorise } from "@/lib/portee-eleves";
import { createAdminClient } from "@/lib/supabase/admin";
import { assemblerBilan, elevesDeLaSession } from "@/lib/bilans-generation";
import { ramasserCopiesEchues } from "@/lib/passage-cb";
import { emailBilan, envoyerEmail } from "@/lib/emails";
import { bilanEnPdf, nomFichierBilan } from "@/lib/bilan-pdf";
import { urlSite } from "@/lib/site";
import { CHAMPS_COLONNE, type ChampColonne, type Retouches } from "@/lib/bilan-cb";

/**
 * Les retouches saisies dans la fiche du bilan. Noms de champs :
 * `rc|<épreuve>|<champ>` (chiffres du tableau), `rs|<section>` (commentaire
 * de section), `rp|<point>|<libelle|fautes|commentaire|masque>` (points du
 * plan), `rf` (fautes masquées, une valeur par case cochée). Les intitulés
 * sont encodés (encodeURIComponent) : ils contiennent des « | ».
 */
function lireRetouches(donnees: FormData): Retouches {
  const nombre = (v: FormDataEntryValue) => {
    const brut = String(v).trim().replace(",", ".");
    if (!brut) return undefined;
    const n = Number(brut);
    return Number.isFinite(n) ? n : undefined;
  };
  const r: Required<Retouches> = { colonnes: {}, sections: {}, points: {}, fautesMasquees: [], suivi: {} };
  for (const [cle, valeur] of donnees.entries()) {
    const morceaux = cle.split("|");
    if (morceaux[0] === "rc" && morceaux.length === 3) {
      const champ = morceaux[2] as ChampColonne;
      const n = nombre(valeur);
      if (!CHAMPS_COLONNE.includes(champ) || n === undefined) continue;
      (r.colonnes[morceaux[1]] ??= {})[champ] = n;
    } else if (morceaux[0] === "rs" && morceaux.length === 2) {
      const texte = String(valeur).trim();
      if (texte) r.sections[decodeURIComponent(morceaux[1])] = { commentaire: texte };
    } else if (morceaux[0] === "rp" && morceaux.length === 3) {
      const point = decodeURIComponent(morceaux[1]);
      const champ = morceaux[2];
      const texte = String(valeur).trim();
      if (champ === "masque" && valeur === "on") (r.points[point] ??= {}).masque = true;
      else if (champ === "fautes" && nombre(valeur) !== undefined) (r.points[point] ??= {}).fautes = nombre(valeur);
      else if ((champ === "libelle" || champ === "commentaire") && texte) (r.points[point] ??= {})[champ] = texte;
    } else if (morceaux[0] === "ru" && morceaux.length === 3) {
      // Suivi en classe : un texte n'est retenu que s'il diffère de la fiche
      // du professeur, pour qu'une correction ultérieure de sa part passe.
      const matiere = decodeURIComponent(morceaux[1]);
      const champ = morceaux[2];
      if (champ === "masque" && valeur === "on") (r.suivi[matiere] ??= {}).masque = true;
      else if (champ === "pointFort" || champ === "aTravailler" || champ === "objectif") {
        const origine = String(donnees.get(`ruo|${morceaux[1]}|${champ}`) ?? "").trim();
        const texte = String(valeur).trim();
        if (texte !== origine) (r.suivi[matiere] ??= {})[champ] = texte;
      }
    } else if (cle === "rf") {
      r.fautesMasquees.push(decodeURIComponent(String(valeur)));
    }
  }
  return r;
}

/** Workflow des bilans : généré → en relecture → validé → envoyé (§5.4). */

export type EtatBilan = { message?: string; succes?: string };

/**
 * Crée les lignes manquantes. Les chiffres, eux, se recalculent à la lecture.
 *
 * Avant tout, les copies laissées « en cours » dont l'échéance est passée sont
 * ramassées (remises et corrigées) : sinon le bilan les compterait absentes
 * alors qu'elles portent des réponses. Rappuyer sur « Générer » après coup
 * rattrape celles qui seraient restées ouvertes.
 */
export async function genererBilans(formulaire: FormData) {
  await exigerPrepa();
  const sessionCbId = String(formulaire.get("sessionId") ?? "");

  await ramasserCopiesEchues(sessionCbId);

  const admin = createAdminClient();
  const eleves = await elevesDeLaSession(sessionCbId);

  const { data: existants } = await admin
    .from("bilans")
    .select("user_id")
    .eq("session_cb_id", sessionCbId);
  const deja = new Set((existants ?? []).map((b) => b.user_id as string));

  const aCreer = eleves
    .filter((e) => !deja.has(e.id as string))
    .map((e) => ({ session_cb_id: sessionCbId, user_id: e.id as string }));

  if (aCreer.length > 0) await admin.from("bilans").insert(aCreer);

  revalidatePath(`/admin/prepa/sessions/${sessionCbId}/bilans`);
}

async function journaliser(
  bilanId: string,
  auteurId: string,
  champ: string,
  avant: string | null,
  apres: string | null,
) {
  if ((avant ?? "") === (apres ?? "")) return;
  const admin = createAdminClient();
  await admin
    .from("bilan_journal")
    .insert({ bilan_id: bilanId, auteur_id: auteurId, champ, avant, apres });
}

/**
 * Enregistre les textes relus. Les chiffres ne sont jamais écrits ici : ils
 * se recalculent depuis les copies (§5.4, « les chiffres sont calculés »).
 */
/** Retoucher, valider ou envoyer un bilan : la responsable, ou le coordinateur de l'élève. */
async function bilanDansLaPortee(portee: Portee, bilanId: string): Promise<boolean> {
  if (portee.cohortes === null) return true;
  const { data } = await createAdminClient()
    .from("bilans")
    .select("user_id")
    .eq("id", bilanId)
    .maybeSingle();
  return Boolean(data) && (await eleveAutorise(portee, data!.user_id as string));
}

export async function enregistrerBilan(
  _precedent: EtatBilan,
  donnees: FormData,
): Promise<EtatBilan> {
  const portee = await exigerSuivi();
  const { userId } = portee;

  const bilanId = String(donnees.get("bilanId") ?? "");
  if (!(await bilanDansLaPortee(portee, bilanId))) return { message: "Bilan hors de tes cohortes." };
  const admin = createAdminClient();

  const { data: avant } = await admin
    .from("bilans")
    .select("en_quelques_mots, commentaire_profs, avis_concours, retouches, analyse_epreuves, statut, session_cb_id")
    .eq("id", bilanId)
    .maybeSingle();
  if (!avant) return { message: "Bilan introuvable." };

  // Un texte inchangé n'est pas une réécriture : l'enregistrer le figerait,
  // et il ne suivrait plus les chiffres (retouches, recorrection). On ne garde
  // que ce que la responsable a vraiment changé.
  const normaliser = (t: string) => t.replace(/\r\n/g, "\n").trim();
  const saisi = normaliser(String(donnees.get("enQuelquesMots") ?? ""));
  const calcule = normaliser(String(donnees.get("enQuelquesMotsCalcule") ?? ""));
  const enQuelquesMots = saisi === calcule ? "" : saisi;
  const commentaireProfs = String(donnees.get("commentaireProfs") ?? "").trim();
  const avisBrut = String(donnees.get("avis") ?? "");
  // Vide : la suggestion calculée s'affiche.
  const avis = ["pret", "presque_pret", "pas_encore_pret"].includes(avisBrut) ? avisBrut : null;
  const retouches = lireRetouches(donnees);

  // Textes par épreuve : le formulaire envoie un champ par couple épreuve ×
  // rubrique, on les regroupe.
  const analyse: Record<string, Record<string, string>> = {};
  for (const [cle, valeur] of donnees.entries()) {
    const m = cle.match(/^texte-([0-9a-f-]{36})-(forces|ameliorations|methode|conseils)$/);
    if (!m) continue;
    const texte = String(valeur).trim();
    if (!texte) continue;
    analyse[m[1]] ??= {};
    analyse[m[1]][m[2]] = texte;
  }

  const { error } = await admin
    .from("bilans")
    .update({
      en_quelques_mots: enQuelquesMots || null,
      commentaire_profs: commentaireProfs || null,
      avis_concours: avis,
      retouches,
      analyse_epreuves: analyse,
      // Dès qu'un humain y touche, le bilan quitte l'état « généré ».
      statut: avant.statut === "genere" ? "en_relecture" : avant.statut,
    })
    .eq("id", bilanId);
  if (error) return { message: error.message };

  await journaliser(
    bilanId,
    userId,
    "en_quelques_mots",
    (avant.en_quelques_mots as string | null) ?? null,
    enQuelquesMots || null,
  );
  await journaliser(
    bilanId,
    userId,
    "commentaire_profs",
    (avant.commentaire_profs as string | null) ?? null,
    commentaireProfs || null,
  );
  await journaliser(
    bilanId,
    userId,
    "avis_concours",
    (avant.avis_concours as string | null) ?? null,
    avis,
  );
  await journaliser(
    bilanId,
    userId,
    "retouches",
    JSON.stringify(avant.retouches ?? {}),
    JSON.stringify(retouches),
  );
  await journaliser(
    bilanId,
    userId,
    "analyse_epreuves",
    JSON.stringify(avant.analyse_epreuves ?? {}),
    JSON.stringify(analyse),
  );

  revalidatePath(`/admin/prepa/bilans/${bilanId}`);
  return { succes: "Bilan enregistré." };
}

export async function validerBilan(formulaire: FormData) {
  const portee = await exigerSuivi();
  const { userId } = portee;
  const bilanId = String(formulaire.get("bilanId") ?? "");
  if (!(await bilanDansLaPortee(portee, bilanId))) return;

  const admin = createAdminClient();
  await admin
    .from("bilans")
    .update({ statut: "valide", valide_par: userId, valide_le: new Date().toISOString() })
    .eq("id", bilanId);

  await journaliser(bilanId, userId, "statut", null, "valide");
  revalidatePath(`/admin/prepa/bilans/${bilanId}`);
}

/**
 * Envoie le bilan à l'élève (et au parent si la case a été cochée), et le
 * publie dans l'espace élève.
 *
 * L'envoi est ce qui lève l'embargo : la RLS ne laisse l'élève lire son bilan
 * qu'à l'état « envoyé » (§4.4). Un échec d'email est consigné sans bloquer
 * les autres destinataires — mieux vaut un parent servi qu'aucun.
 */
export async function envoyerBilan(formulaire: FormData) {
  const portee = await exigerSuivi();
  const { userId } = portee;
  const bilanId = String(formulaire.get("bilanId") ?? "");
  if (!(await bilanDansLaPortee(portee, bilanId))) return;
  // Le parent ne reçoit le bilan que si la case a été cochée et l'envoi
  // confirmé : un oubli n'envoie qu'à l'élève, jamais l'inverse.
  const avecParent = formulaire.get("avecParent") === "oui";

  const admin = createAdminClient();
  const { data: bilan } = await admin
    .from("bilans")
    .select("id, session_cb_id, user_id, statut, log_envoi")
    .eq("id", bilanId)
    .maybeSingle();
  // Un bilan déjà parti peut repartir : une correction d'après-coup — une
  // note rectifiée, un commentaire revu — doit pouvoir atteindre la famille,
  // et le journal d'envoi garde trace de chaque expédition.
  if (!bilan || (bilan.statut !== "valide" && bilan.statut !== "envoye")) return;

  const assemble = await assemblerBilan(
    bilan.session_cb_id as string,
    bilan.user_id as string,
  );
  if (!assemble) return;

  const lien = `${urlSite()}/concours-blancs/bilan/${bilanId}`;

  // §5.4 : « bilan en PDF joint + lien de consultation ». Le PDF est rendu
  // une fois et joint aux deux messages ; s'il échoue, le mail part quand
  // même avec son lien — un bilan reçu sans pièce jointe vaut mieux qu'un
  // bilan non reçu.
  let pieces;
  try {
    pieces = [
      { nom: `${nomFichierBilan(assemble)}.pdf`, contenu: await bilanEnPdf(assemble) },
    ];
  } catch (e) {
    console.error(`PDF du bilan ${bilanId} non généré :`, e);
  }
  const journal: { destinataire: string; le: string; ok: boolean; erreur?: string }[] = [];

  const destinataires = [
    { email: assemble.eleve.email, prenom: assemble.eleve.prenom },
    ...(assemble.eleve.emailParent && avecParent
      ? [{ email: assemble.eleve.emailParent, prenom: "" }]
      : []),
  ];

  for (const d of destinataires) {
    try {
      await envoyerEmail(
        d.email,
        emailBilan(
          d.prenom || "Madame, Monsieur",
          assemble.eleve.prenom,
          assemble.session,
          lien,
        ),
        pieces,
      );
      journal.push({ destinataire: d.email, le: new Date().toISOString(), ok: true });
    } catch (e) {
      journal.push({
        destinataire: d.email,
        le: new Date().toISOString(),
        ok: false,
        erreur: e instanceof Error ? e.message : String(e),
      });
    }
  }

  await admin
    .from("bilans")
    .update({
      statut: "envoye",
      envoye_le: new Date().toISOString(),
      destinataires: destinataires.map((d) => d.email),
      // Cumulatif : un renvoi s'ajoute aux expéditions précédentes plutôt
      // que de les effacer, sans quoi on ne saurait plus ce qu'une famille a
      // déjà reçu.
      log_envoi: [
        ...(Array.isArray(bilan.log_envoi) ? bilan.log_envoi : []),
        ...journal,
      ],
    })
    .eq("id", bilanId);

  await journaliser(bilanId, userId, "statut", bilan.statut as string, "envoye");

  revalidatePath(`/admin/prepa/bilans/${bilanId}`);
  revalidatePath("/concours-blancs");
  // L'envoi se déclenche aussi depuis la fiche de cohorte, où la ligne de
  // l'élève doit passer de « Envoyer » à la date d'envoi.
  revalidatePath("/admin/prepa", "layout");
}
