import "server-only";

import type { Portee } from "@/lib/equipe";
import { decalerJours, familleDe, type Creneau } from "@/lib/planning";
import { createAdminClient } from "@/lib/supabase/admin";
import { matiereAffichee } from "@/lib/epreuves-cb";

/**
 * Données du planning de la semaine de prépa : les créneaux des épreuves
 * (leur fenêtre), ceux des oraux blancs, et les jours de prépa des sessions.
 *
 * Une fenêtre de plus de douze heures n'est pas un créneau : c'est l'ancienne
 * façon d'ouvrir une épreuve (plusieurs jours, voire un mois). Elle n'est pas
 * dessinée dans la semaine, mais listée à part pour être placée.
 *
 * Une épreuve qu'on vient d'ajouter à une session n'a encore aucune cohorte :
 * elles s'assignent ensuite, depuis sa fiche dans la session. Pour l'équipe qui
 * voit toutes les cohortes, elle figure quand même au planning, quel que soit
 * le filtre, signalée comme telle : sinon elle ne pourrait pas être placée, et
 * le menu « Placer une épreuve » resterait vide sans dire pourquoi.
 */

const SANS_COHORTE = "aucune cohorte assignée";

const CRENEAU_MAX_MS = 12 * 3600 * 1000;

export type EpreuveAPlacer = {
  id: string;
  libelle: string;
  session: string;
  dureeMinutes: number;
  cohortes: string;
  raison: "sans_fenetre" | "fenetre_longue";
  /** Aucune cohorte assignée : aucun élève ne la verra tant que ce n'est pas fait. */
  sansCohorte: boolean;
};

export type OralAPlacer = { id: string; libelle: string; session: string };

export type PlanningEquipe = {
  creneaux: Creneau[];
  aPlacer: EpreuveAPlacer[];
  orauxAPlacer: OralAPlacer[];
  joursPrepa: string[];
  sessions: { id: string; nom: string; prepaDebut: string | null; prepaFin: string | null }[];
  cohortes: { id: string; nom: string }[];
};

function joursEntre(debut: string | null, fin: string | null): string[] {
  if (!debut || !fin) return [];
  const jours: string[] = [];
  for (let j = debut; j <= fin && jours.length < 31; j = decalerJours(j, 1)) jours.push(j);
  return jours;
}

export async function chargerPlanningEquipe(portee: Portee, cohorteChoisie: string | null): Promise<PlanningEquipe> {
  const admin = createAdminClient();

  const [{ data: sessions }, { data: cohortesBrutes }, { data: eleves }] = await Promise.all([
    admin.from("sessions_cb").select("id, nom, statut, prepa_debut, prepa_fin, created_at").neq("statut", "cloturee").order("created_at", { ascending: false }),
    admin.from("cohortes").select("id, nom, filiere").eq("active", true).order("nom"),
    admin.from("users").select("cohorte_id").eq("role", "eleve").not("cohorte_id", "is", null),
  ]);
  const sessionIds = (sessions ?? []).map((s) => s.id as string);
  const nomSession = new Map((sessions ?? []).map((s) => [s.id as string, s.nom as string]));

  const visibles = (cohortesBrutes ?? []).filter((c) => portee.cohortes === null || portee.cohortes.includes(c.id as string));
  const retenues = new Set(
    visibles.filter((c) => !cohorteChoisie || c.id === cohorteChoisie).map((c) => c.id as string),
  );
  const nomCohorte = new Map((cohortesBrutes ?? []).map((c) => [c.id as string, c.nom as string]));
  const effectif = new Map<string, number>();
  for (const e of eleves ?? []) effectif.set(e.cohorte_id as string, (effectif.get(e.cohorte_id as string) ?? 0) + 1);

  const [{ data: epreuves }, { data: oraux }] = await Promise.all([
    sessionIds.length
      ? admin
          .from("epreuves_cb")
          .select("id, session_cb_id, matiere, statut, duree_minutes, fenetre_debut, fenetre_fin, regles, concours(nom), epreuve_cb_cohortes(cohorte_id)")
          .in("session_cb_id", sessionIds)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    sessionIds.length
      ? admin.from("epreuves_orales").select("id, session_cb_id, nom, filiere, creneau_debut, creneau_fin").in("session_cb_id", sessionIds).order("ordre")
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
  ]);

  const ids = (epreuves ?? []).map((e) => e.id as string);
  const { data: passages } = ids.length
    ? await admin.from("passages").select("epreuve_cb_id, statut").in("epreuve_cb_id", ids)
    : { data: [] as Record<string, unknown>[] };
  const remises = new Map<string, number>();
  for (const p of passages ?? []) {
    if (p.statut === "en_cours") continue;
    remises.set(p.epreuve_cb_id as string, (remises.get(p.epreuve_cb_id as string) ?? 0) + 1);
  }

  const prepa = portee.role === "admin" || portee.role === "responsable_prepa";
  const creneaux: Creneau[] = [];
  const aPlacer: EpreuveAPlacer[] = [];
  // Épreuves au chronomètre partagé (GEIPI maths + physique) : un seul bloc.
  const partagees = new Map<string, Creneau>();
  const cohortesParSession = new Map<string, Set<string>>();

  for (const e of epreuves ?? []) {
    const cohortes = ((e.epreuve_cb_cohortes ?? []) as { cohorte_id: string }[]).map((c) => c.cohorte_id);
    const sessionId = e.session_cb_id as string;
    for (const c of cohortes) {
      if (!cohortesParSession.has(sessionId)) cohortesParSession.set(sessionId, new Set());
      cohortesParSession.get(sessionId)!.add(c);
    }
    const siennes = cohortes.filter((c) => retenues.has(c));
    const sansCohorte = cohortes.length === 0;
    if (siennes.length === 0 && !(sansCohorte && portee.cohortes === null)) continue;

    const concours = (e.concours as unknown as { nom: string } | null)?.nom ?? "";
    const libelle = `${concours} ${matiereAffichee(e.matiere as string)}`.trim();
    const debut = e.fenetre_debut as string | null;
    const fin = e.fenetre_fin as string | null;
    const nomsCohortes = sansCohorte ? SANS_COHORTE : siennes.map((c) => nomCohorte.get(c) ?? "—").join(", ");

    if (!debut || !fin || new Date(fin).getTime() - new Date(debut).getTime() > CRENEAU_MAX_MS) {
      aPlacer.push({
        id: e.id as string,
        libelle,
        session: nomSession.get(sessionId) ?? "",
        dureeMinutes: e.duree_minutes as number,
        cohortes: nomsCohortes,
        raison: debut && fin ? "fenetre_longue" : "sans_fenetre",
        sansCohorte,
      });
      continue;
    }
    const attendus = siennes.reduce((s, c) => s + (effectif.get(c) ?? 0), 0);
    const code = (e.regles as Record<string, unknown> | null)?.chrono_partage;
    const cle = typeof code === "string" && code ? `${sessionId}|${code}|${debut}|${fin}` : null;
    if (cle && partagees.has(cle)) {
      const deja = partagees.get(cle)!;
      deja.titre = `${deja.titre} + ${matiereAffichee(e.matiere as string).toLowerCase()}`;
      deja.detail = `${nomsCohortes} · temps partagé`;
      continue;
    }
    const creneau: Creneau = {
      id: e.id as string,
      titre: libelle,
      detail: `${nomsCohortes} · ${remises.get(e.id as string) ?? 0}/${attendus} remises${e.statut === "brouillon" ? " · brouillon" : ""}`,
      debut,
      fin,
      famille: familleDe(e.matiere as string),
      href: prepa ? `/admin/prepa/sessions/${sessionId}` : null,
      cohortes: siennes,
      voie: nomsCohortes,
    };
    creneaux.push(creneau);
    if (cle) partagees.set(cle, creneau);
  }

  // Les oraux d'une session concernent les cohortes de sa filière.
  const orauxAPlacer: OralAPlacer[] = [];
  for (const o of oraux ?? []) {
    const sessionId = o.session_cb_id as string;
    const cohortes = [...(cohortesParSession.get(sessionId) ?? [])].filter(
      (c) => retenues.has(c) && (cohortesBrutes ?? []).find((x) => x.id === c)?.filiere === o.filiere,
    );
    if (cohortes.length === 0) continue;
    if (!o.creneau_debut || !o.creneau_fin) {
      orauxAPlacer.push({ id: o.id as string, libelle: `Oral : ${o.nom as string}`, session: nomSession.get(sessionId) ?? "" });
      continue;
    }
    creneaux.push({
      id: o.id as string,
      titre: `Oral : ${o.nom as string}`,
      detail: cohortes.map((c) => nomCohorte.get(c) ?? "—").join(", "),
      debut: o.creneau_debut as string,
      fin: o.creneau_fin as string,
      famille: "oral",
      href: "/admin/oraux",
      cohortes,
      voie: cohortes.map((c) => nomCohorte.get(c) ?? "—").join(", "),
    });
  }

  return {
    creneaux,
    aPlacer,
    orauxAPlacer,
    joursPrepa: [...new Set((sessions ?? []).flatMap((s) => joursEntre(s.prepa_debut as string | null, s.prepa_fin as string | null)))],
    sessions: (sessions ?? []).map((s) => ({
      id: s.id as string,
      nom: s.nom as string,
      prepaDebut: (s.prepa_debut as string | null) ?? null,
      prepaFin: (s.prepa_fin as string | null) ?? null,
    })),
    cohortes: visibles.map((c) => ({ id: c.id as string, nom: c.nom as string })),
  };
}

/**
 * Le planning d'un élève : les créneaux officiels de ses épreuves (pas la
 * fenêtre d'une dérogation), les oraux de sa filière, et ses jours de prépa.
 * Les états (à venir, ouvert, remis, fermé) viennent de « Mes concours
 * blancs », qui tient compte de sa dérogation.
 */
export async function chargerExtrasPlanningEleve(userId: string, sessionIds: string[]) {
  const admin = createAdminClient();
  if (sessionIds.length === 0) return { oraux: [] as Creneau[], joursPrepa: [] as string[] };
  const [{ data: eleve }, { data: sessions }, { data: oraux }] = await Promise.all([
    admin.from("users").select("cohortes(filiere)").eq("id", userId).maybeSingle(),
    admin.from("sessions_cb").select("id, prepa_debut, prepa_fin").in("id", sessionIds),
    admin.from("epreuves_orales").select("id, nom, filiere, creneau_debut, creneau_fin").in("session_cb_id", sessionIds).not("creneau_debut", "is", null),
  ]);
  const filiere = (eleve?.cohortes as unknown as { filiere: string } | null)?.filiere ?? null;
  return {
    oraux: (oraux ?? [])
      .filter((o) => o.filiere === filiere && o.creneau_fin)
      .map((o) => ({
        id: o.id as string,
        titre: `Oral blanc : ${o.nom as string}`,
        detail: "convocation précise donnée par la prépa",
        debut: o.creneau_debut as string,
        fin: o.creneau_fin as string,
        famille: "oral" as const,
      })),
    joursPrepa: [...new Set((sessions ?? []).flatMap((s) => joursEntre(s.prepa_debut as string | null, s.prepa_fin as string | null)))],
  };
}
