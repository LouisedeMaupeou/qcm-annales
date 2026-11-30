import "server-only";

import {
  CRITERES,
  estNiveau,
  type Critere,
  type FicheEleve,
  type Niveau,
} from "@/lib/compte-rendu";
import { matiereDeBase, type Portee } from "@/lib/equipe";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Comptes rendus de la semaine (réorganisation du back-office, étape 3) :
 * lectures par la clé de service, après le garde du back-office. La portée
 * de la personne connectée décide de ce qu'elle voit et de ce qu'elle écrit.
 */

const comparable = (m: string) =>
  matiereDeBase(m).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const memeMatiere = (a: string, b: string) => comparable(a) === comparable(b);

/** Les couples cohorte × matière qu'une personne peut remplir. */
export async function couplesEcrivables(portee: Portee): Promise<{ cohorteId: string; cohorte: string; matiere: string }[]> {
  const admin = createAdminClient();
  if (portee.role === "professeur") {
    const { data } = await admin
      .from("equipe_affectations")
      .select("cohorte_id, matiere, cohortes(nom, active)")
      .eq("user_id", portee.userId)
      .not("matiere", "is", null);
    return (data ?? [])
      .filter((a) => (a.cohortes as unknown as { active: boolean } | null)?.active)
      .map((a) => ({
        cohorteId: a.cohorte_id as string,
        cohorte: (a.cohortes as unknown as { nom: string }).nom,
        matiere: a.matiere as string,
      }));
  }
  return [];
}

export function peutEcrire(portee: Portee, couples: { cohorteId: string; matiere: string }[], cohorteId: string, matiere: string) {
  if (portee.role === "admin" || portee.role === "responsable_prepa") return true;
  return couples.some((c) => c.cohorteId === cohorteId && memeMatiere(c.matiere, matiere));
}

export type LigneCompteRendu = {
  id: string;
  cohorteId: string;
  cohorte: string;
  matiere: string;
  semaine: string;
  statut: "brouillon" | "publie";
  auteur: string | null;
  majLe: string;
};

export async function listerComptesRendus(cohortes: string[] | null, limite = 60): Promise<LigneCompteRendu[]> {
  let requete = createAdminClient()
    .from("comptes_rendus")
    .select("id, cohorte_id, matiere, semaine, statut, maj_le, cohortes(nom), users!comptes_rendus_auteur_id_fkey(prenom, nom)")
    .order("semaine", { ascending: false })
    .order("matiere")
    .limit(limite);
  if (cohortes !== null) requete = requete.in("cohorte_id", cohortes.length ? cohortes : ["00000000-0000-0000-0000-000000000000"]);
  const { data } = await requete;
  return (data ?? []).map((c) => {
    const auteur = c.users as unknown as { prenom: string; nom: string } | null;
    return {
      id: c.id as string,
      cohorteId: c.cohorte_id as string,
      cohorte: (c.cohortes as unknown as { nom: string } | null)?.nom ?? "—",
      matiere: c.matiere as string,
      semaine: c.semaine as string,
      statut: c.statut as "brouillon" | "publie",
      auteur: auteur ? `${auteur.prenom} ${auteur.nom}` : null,
      majLe: c.maj_le as string,
    };
  });
}

/** Les comptes rendus attendus une semaine : un par professeur, cohorte et matière. */
export async function attendusDeLaSemaine(cohortes: string[] | null, semaine: string) {
  const admin = createAdminClient();
  let requete = admin
    .from("equipe_affectations")
    .select("cohorte_id, matiere, cohortes(nom, active), users!inner(prenom, nom, role, suspendu)")
    .not("matiere", "is", null);
  if (cohortes !== null) requete = requete.in("cohorte_id", cohortes.length ? cohortes : ["00000000-0000-0000-0000-000000000000"]);
  const [{ data: affectations }, rendus] = await Promise.all([requete, listerComptesRendus(cohortes, 500)]);
  const deLaSemaine = rendus.filter((r) => r.semaine === semaine);

  return (affectations ?? [])
    .filter((a) => {
      const u = a.users as unknown as { role: string; suspendu: boolean };
      const c = a.cohortes as unknown as { active: boolean } | null;
      return u.role === "professeur" && !u.suspendu && c?.active;
    })
    .map((a) => {
      const u = a.users as unknown as { prenom: string; nom: string };
      const rendu = deLaSemaine.find((r) => r.cohorteId === a.cohorte_id && memeMatiere(r.matiere, a.matiere as string));
      return {
        cohorteId: a.cohorte_id as string,
        cohorte: (a.cohortes as unknown as { nom: string }).nom,
        matiere: a.matiere as string,
        professeur: `${u.prenom} ${u.nom}`,
        statut: rendu?.statut ?? null,
      };
    })
    .sort((x, y) => x.cohorte.localeCompare(y.cohorte, "fr") || x.matiere.localeCompare(y.matiere, "fr"));
}

type LigneFiche = Record<string, unknown>;

function versFiche(f: LigneFiche): FicheEleve {
  const criteres: Partial<Record<Critere, Niveau | null>> = {};
  for (const c of CRITERES) {
    const v = f[c.cle];
    criteres[c.cle] = estNiveau(v) ? v : null;
  }
  return {
    userId: f.user_id as string,
    criteres,
    absences: Number(f.absences ?? 0),
    retards: Number(f.retards ?? 0),
    pointFort: (f.point_fort as string | null) ?? null,
    aTravailler: (f.a_travailler as string | null) ?? null,
    objectif: (f.objectif as string | null) ?? null,
    auBilan: Boolean(f.au_bilan),
  };
}

export type EleveDuCompteRendu = {
  id: string;
  prenom: string;
  nom: string;
  fiche: FicheEleve | null;
  /** La fiche de la semaine précédente dans la même matière, pour la tendance. */
  precedente: FicheEleve | null;
  /** Ses dernières notes de concours blanc dans la matière. */
  resultats: { epreuve: string; session: string; note: number }[];
};

export async function chargerCompteRendu(cohorteId: string, matiere: string, semaine: string, semainePrecedente: string) {
  const admin = createAdminClient();

  const [{ data: cohorte }, { data: eleves }, { data: rendus }] = await Promise.all([
    admin.from("cohortes").select("id, nom").eq("id", cohorteId).maybeSingle(),
    admin.from("users").select("id, prenom, nom").eq("cohorte_id", cohorteId).eq("role", "eleve").order("nom").order("prenom"),
    admin
      .from("comptes_rendus")
      .select("id, matiere, semaine, seances, chapitres, travail_donne, remarques, statut, publie_le, maj_le, users!comptes_rendus_auteur_id_fkey(prenom, nom)")
      .eq("cohorte_id", cohorteId)
      .in("semaine", [semaine, semainePrecedente]),
  ]);
  if (!cohorte) return null;

  const rendu = (rendus ?? []).find((r) => r.semaine === semaine && memeMatiere(r.matiere as string, matiere)) ?? null;
  const precedent = (rendus ?? []).find((r) => r.semaine === semainePrecedente && memeMatiere(r.matiere as string, matiere)) ?? null;

  const ids = [rendu?.id, precedent?.id].filter(Boolean) as string[];
  const { data: fiches } = ids.length
    ? await admin.from("compte_rendu_eleves").select("*").in("compte_rendu_id", ids)
    : { data: [] as LigneFiche[] };

  // Résultats de concours blanc dans la matière, copies corrigées.
  const idsEleves = (eleves ?? []).map((e) => e.id as string);
  const { data: passages } = idsEleves.length
    ? await admin
        .from("passages")
        .select("user_id, note_sur_20, remis_at, epreuves_cb(matiere, concours(nom), sessions_cb(nom))")
        .in("user_id", idsEleves)
        .eq("statut", "corrige")
        .order("remis_at", { ascending: false })
    : { data: [] };

  const resultatsDe = new Map<string, EleveDuCompteRendu["resultats"]>();
  for (const p of passages ?? []) {
    const e = p.epreuves_cb as unknown as { matiere: string; concours: { nom: string } | null; sessions_cb: { nom: string } | null } | null;
    if (!e || !memeMatiere(e.matiere, matiere) || p.note_sur_20 === null) continue;
    const liste = resultatsDe.get(p.user_id as string) ?? [];
    if (liste.length < 3) {
      liste.push({ epreuve: `${e.concours?.nom ?? ""} ${e.matiere}`.trim(), session: e.sessions_cb?.nom ?? "", note: Number(p.note_sur_20) });
    }
    resultatsDe.set(p.user_id as string, liste);
  }

  const ficheDe = (crId: string | undefined, userId: string) => {
    const f = (fiches ?? []).find((x) => x.compte_rendu_id === crId && x.user_id === userId);
    return f ? versFiche(f) : null;
  };

  const auteur = rendu?.users as unknown as { prenom: string; nom: string } | null;
  return {
    cohorte: { id: cohorte.id as string, nom: cohorte.nom as string },
    rendu: rendu
      ? {
          id: rendu.id as string,
          seances: (rendu.seances as number | null) ?? null,
          chapitres: (rendu.chapitres as string | null) ?? "",
          travailDonne: (rendu.travail_donne as string | null) ?? "",
          remarques: (rendu.remarques as string | null) ?? "",
          statut: rendu.statut as "brouillon" | "publie",
          auteur: auteur ? `${auteur.prenom} ${auteur.nom}` : null,
          majLe: rendu.maj_le as string,
        }
      : null,
    eleves: (eleves ?? []).map((e) => ({
      id: e.id as string,
      prenom: e.prenom as string,
      nom: e.nom as string,
      fiche: ficheDe(rendu?.id as string | undefined, e.id as string),
      precedente: ficheDe(precedent?.id as string | undefined, e.id as string),
      resultats: resultatsDe.get(e.id as string) ?? [],
    })) as EleveDuCompteRendu[],
  };
}

/** Toutes les fiches d'un élève, toutes matières, des comptes rendus publiés. */
export async function fichesDeLEleve(userId: string, depuis?: string, jusqua?: string) {
  const { data } = await createAdminClient()
    .from("compte_rendu_eleves")
    .select("*, comptes_rendus!inner(matiere, semaine, statut, chapitres, users!comptes_rendus_auteur_id_fkey(prenom, nom))")
    .eq("user_id", userId)
    .eq("comptes_rendus.statut", "publie");
  return (data ?? [])
    .map((f) => {
      const cr = f.comptes_rendus as unknown as {
        matiere: string;
        semaine: string;
        chapitres: string | null;
        users: { prenom: string; nom: string } | null;
      };
      return {
        ...versFiche(f),
        matiere: cr.matiere,
        semaine: cr.semaine,
        chapitres: cr.chapitres,
        professeur: cr.users ? `${cr.users.prenom} ${cr.users.nom}` : null,
      };
    })
    .filter((f) => (!depuis || f.semaine >= depuis) && (!jusqua || f.semaine <= jusqua))
    .sort((a, b) => b.semaine.localeCompare(a.semaine) || a.matiere.localeCompare(b.matiere, "fr"));
}
