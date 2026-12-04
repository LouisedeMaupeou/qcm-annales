import "server-only";

import { aujourdhuiParis, lundiDe } from "@/lib/compte-rendu";
import { attendusDeLaSemaine } from "@/lib/comptes-rendus";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Tableau de bord « À faire » (réorganisation du back-office, étape 4).
 *
 * Rien ne signalait ce qui attend une action : copies à corriger, bilans à
 * relire ou à envoyer, épreuves restées en brouillon, élèves qui n'ont pas
 * composé, comptes rendus manquants, questions en relecture. Chaque compte
 * mène à l'endroit où agir.
 */

export type ActionAFaire = {
  cle: string;
  nombre: number;
  libelle: string;
  detail?: string;
  href: string;
  urgent?: boolean;
};

export type AvancementSession = {
  id: string;
  nom: string;
  statut: string;
  attendues: number;
  composees: number;
  corrigees: number;
  bilans: number;
  bilansEnvoyes: number;
};

const pluriel = (n: number, un: string, plusieurs: string) => (n > 1 ? plusieurs : un);

export async function chargerAFaire(): Promise<{ actions: ActionAFaire[]; sessions: AvancementSession[] }> {
  const admin = createAdminClient();

  const [{ data: sessions }, { data: epreuves }, { data: liens }, { data: eleves }, { data: passages }, { data: bilans }, { data: aCorriger }, { count: enRelecture }] =
    await Promise.all([
      admin.from("sessions_cb").select("id, nom, statut, created_at").neq("statut", "cloturee").order("created_at", { ascending: false }),
      admin.from("epreuves_cb").select("id, session_cb_id, matiere, statut, fenetre_debut, fenetre_fin, concours(nom)"),
      admin.from("epreuve_cb_cohortes").select("epreuve_cb_id, cohorte_id"),
      admin.from("users").select("id, cohorte_id").eq("role", "eleve").not("cohorte_id", "is", null),
      admin.from("passages").select("epreuve_cb_id, user_id, statut"),
      admin.from("bilans").select("session_cb_id, statut"),
      // Une réponse rédigée garde le statut « a_corriger » une fois notée :
      // seule une réponse sans points attend encore le correcteur.
      admin.from("passage_reponses").select("passage_id").eq("statut", "a_corriger").is("points", null).limit(5000),
      admin
        .from("questions")
        .select("id", { count: "exact", head: true })
        .not("epreuve_id_externe", "is", null)
        .in("statut", ["a_verifier", "brouillon"]),
    ]);

  const actives = new Set((sessions ?? []).map((s) => s.id as string));
  const epreuvesActives = (epreuves ?? []).filter((e) => actives.has(e.session_cb_id as string));
  const cohortesDe = new Map<string, string[]>();
  for (const l of liens ?? []) {
    const liste = cohortesDe.get(l.epreuve_cb_id as string) ?? [];
    liste.push(l.cohorte_id as string);
    cohortesDe.set(l.epreuve_cb_id as string, liste);
  }
  const elevesDe = (cohortes: string[]) => (eleves ?? []).filter((e) => cohortes.includes(e.cohorte_id as string));
  const passagesDe = new Map<string, { user_id: string; statut: string }[]>();
  for (const p of passages ?? []) {
    const liste = passagesDe.get(p.epreuve_cb_id as string) ?? [];
    liste.push({ user_id: p.user_id as string, statut: p.statut as string });
    passagesDe.set(p.epreuve_cb_id as string, liste);
  }

  const actions: ActionAFaire[] = [];

  // Copies : chaque copie qui a au moins une réponse en attente d'une note.
  const copiesACorriger = new Set((aCorriger ?? []).map((r) => r.passage_id as string)).size;
  if (copiesACorriger > 0) {
    actions.push({
      cle: "copies",
      nombre: copiesACorriger,
      libelle: pluriel(copiesACorriger, "copie à corriger", "copies à corriger"),
      detail: "réponses rédigées ou manuscrites qui attendent une note",
      href: "/admin/prepa/correction",
      urgent: true,
    });
  }

  // Bilans, session par session.
  for (const s of sessions ?? []) {
    const siens = (bilans ?? []).filter((b) => b.session_cb_id === s.id);
    const aRelire = siens.filter((b) => b.statut === "genere" || b.statut === "en_relecture").length;
    const aEnvoyer = siens.filter((b) => b.statut === "valide").length;
    if (aRelire > 0) {
      actions.push({
        cle: `relire-${s.id}`,
        nombre: aRelire,
        libelle: pluriel(aRelire, "bilan à relire et valider", "bilans à relire et valider"),
        detail: s.nom as string,
        href: `/admin/prepa/sessions/${s.id}/bilans`,
      });
    }
    if (aEnvoyer > 0) {
      actions.push({
        cle: `envoyer-${s.id}`,
        nombre: aEnvoyer,
        libelle: pluriel(aEnvoyer, "bilan validé à envoyer", "bilans validés à envoyer"),
        detail: s.nom as string,
        href: `/admin/prepa/sessions/${s.id}/bilans`,
        urgent: true,
      });
    }
  }

  // Épreuves en brouillon dans une session en cours.
  const brouillons = epreuvesActives.filter((e) => e.statut === "brouillon");
  if (brouillons.length > 0) {
    const parSession = new Map<string, number>();
    for (const e of brouillons) parSession.set(e.session_cb_id as string, (parSession.get(e.session_cb_id as string) ?? 0) + 1);
    for (const [sessionId, n] of parSession) {
      actions.push({
        cle: `brouillons-${sessionId}`,
        nombre: n,
        libelle: pluriel(n, "épreuve en brouillon", "épreuves en brouillon"),
        detail: (sessions ?? []).find((s) => s.id === sessionId)?.nom as string,
        href: `/admin/prepa/sessions/${sessionId}`,
      });
    }
  }

  // Élèves qui n'ont pas composé : épreuves publiées dont la fenêtre est
  // ouverte ou fermée depuis moins de sept jours, regroupées par session.
  const maintenant = Date.now();
  const absents = new Map<string, { eleves: Set<string>; copies: number; fermees: number }>();
  for (const e of epreuvesActives) {
    if (e.statut !== "publiee" || !e.fenetre_debut) continue;
    const debut = new Date(e.fenetre_debut as string).getTime();
    const fin = e.fenetre_fin ? new Date(e.fenetre_fin as string).getTime() : Infinity;
    if (debut > maintenant || fin < maintenant - 7 * 86400000) continue;
    const convoques = elevesDe(cohortesDe.get(e.id as string) ?? []);
    const remis = new Set((passagesDe.get(e.id as string) ?? []).filter((p) => p.statut !== "en_cours").map((p) => p.user_id));
    const manquants = convoques.filter((u) => !remis.has(u.id as string));
    if (manquants.length === 0) continue;
    const s = absents.get(e.session_cb_id as string) ?? { eleves: new Set<string>(), copies: 0, fermees: 0 };
    for (const u of manquants) s.eleves.add(u.id as string);
    s.copies += manquants.length;
    if (fin < maintenant) s.fermees += manquants.length;
    absents.set(e.session_cb_id as string, s);
  }
  for (const [sessionId, a] of absents) {
    const n = a.eleves.size;
    actions.push({
      cle: `absents-${sessionId}`,
      nombre: n,
      libelle: pluriel(n, "élève n'a pas tout composé", "élèves n'ont pas tout composé"),
      detail: `${(sessions ?? []).find((s) => s.id === sessionId)?.nom ?? ""} — ${a.copies} copie${a.copies > 1 ? "s" : ""} manquante${a.copies > 1 ? "s" : ""}${a.fermees ? `, dont ${a.fermees} fenêtre fermée` : ""}`,
      href: `/admin/prepa/sessions/${sessionId}`,
      urgent: a.fermees > 0,
    });
  }

  // Comptes rendus de la semaine non publiés.
  const semaine = lundiDe(aujourdhuiParis());
  const attendus = await attendusDeLaSemaine(null, semaine);
  const manquants = attendus.filter((a) => a.statut !== "publie").length;
  if (manquants > 0) {
    actions.push({
      cle: "comptes-rendus",
      nombre: manquants,
      libelle: pluriel(manquants, "compte rendu de la semaine pas encore publié", "comptes rendus de la semaine pas encore publiés"),
      detail: [...new Set(attendus.filter((a) => a.statut !== "publie").map((a) => a.professeur))].join(", "),
      href: "/admin/comptes-rendus",
    });
  }

  if ((enRelecture ?? 0) > 0) {
    actions.push({
      cle: "relecture",
      nombre: enRelecture ?? 0,
      libelle: pluriel(enRelecture ?? 0, "question de concours blanc à vérifier", "questions de concours blanc à vérifier"),
      href: "/admin/relecture",
    });
  }

  const avancement: AvancementSession[] = (sessions ?? []).map((s) => {
    const siennes = epreuvesActives.filter((e) => e.session_cb_id === s.id && e.statut === "publiee");
    let attendues = 0;
    let composees = 0;
    let corrigees = 0;
    for (const e of siennes) {
      const convoques = new Set(elevesDe(cohortesDe.get(e.id as string) ?? []).map((u) => u.id as string));
      attendues += convoques.size;
      // Seules les copies des élèves convoqués : un élève sorti de la cohorte
      // garde sa copie, mais ne compte plus dans l'avancement.
      const ps = (passagesDe.get(e.id as string) ?? []).filter((p) => convoques.has(p.user_id));
      composees += ps.filter((p) => p.statut !== "en_cours").length;
      corrigees += ps.filter((p) => p.statut === "corrige").length;
    }
    const siens = (bilans ?? []).filter((b) => b.session_cb_id === s.id);
    return {
      id: s.id as string,
      nom: s.nom as string,
      statut: s.statut as string,
      attendues,
      composees,
      corrigees,
      bilans: siens.length,
      bilansEnvoyes: siens.filter((b) => b.statut === "envoye").length,
    };
  });

  // Les urgences d'abord, puis l'ordre de découverte.
  actions.sort((a, b) => Number(Boolean(b.urgent)) - Number(Boolean(a.urgent)));
  return { actions, sessions: avancement };
}

/** Les deux pastilles du menu : copies à corriger, bilans validés à envoyer ou à relire. */
export async function compteursMenu(): Promise<{ copies: number; bilans: number }> {
  const admin = createAdminClient();
  const [{ data: aCorriger }, { count: bilans }] = await Promise.all([
    // Une réponse rédigée garde le statut « a_corriger » une fois notée :
    // seule une réponse sans points attend encore le correcteur.
    admin.from("passage_reponses").select("passage_id").eq("statut", "a_corriger").is("points", null).limit(5000),
    admin
      .from("bilans")
      .select("id, sessions_cb!inner(statut)", { count: "exact", head: true })
      .in("statut", ["genere", "en_relecture", "valide"])
      .neq("sessions_cb.statut", "cloturee"),
  ]);
  return { copies: new Set((aCorriger ?? []).map((r) => r.passage_id as string)).size, bilans: bilans ?? 0 };
}
