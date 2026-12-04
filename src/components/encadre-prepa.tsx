import Link from "next/link";
import { chargerMesConcoursBlancs } from "@/lib/mes-concours-blancs";
import { rappelConcoursBlancs, type RappelConcoursBlancs } from "@/lib/rappel-concours-blancs";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * En tête de « Ma progression », pour un élève de cohorte qui a des concours
 * blancs à passer : il est de la prépa Parkours, voici où il en est et par où
 * commencer (demande de la responsable des prépas, 04/12/2026). Rien pour un
 * inscrit libre, ni une fois toutes les épreuves passées.
 */

const quand = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("fr-FR", {
        timeZone: "Europe/Paris",
        weekday: "long",
        day: "numeric",
        month: "long",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

const jour = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("fr-FR", {
    timeZone: "Europe/Paris",
    weekday: "short",
    day: "numeric",
    month: "short",
  });

export async function EncadrePrepa({ userId }: { userId: string }) {
  const { cohorte, epreuves } = await chargerMesConcoursBlancs(userId);
  if (!cohorte) return null;
  const rappel = rappelConcoursBlancs(epreuves);
  if (!rappel) return null;

  // `sessions_cb` est fermée aux élèves : on ne lit que le nom et la semaine
  // de prépa des sessions dont l'élève voit déjà les épreuves.
  const { data: sessions } = await createAdminClient()
    .from("sessions_cb")
    .select("nom, prepa_debut, prepa_fin")
    .in("id", rappel.sessions);
  const semaine = (sessions ?? []).find((s) => s.prepa_debut && s.prepa_fin);

  return (
    <VueEncadrePrepa
      cohorte={cohorte}
      rappel={rappel}
      semaine={semaine ? { debut: semaine.prepa_debut as string, fin: semaine.prepa_fin as string } : null}
    />
  );
}

/** L'encadré lui-même, sans chargement. */
export function VueEncadrePrepa({
  cohorte,
  rappel,
  semaine,
}: {
  cohorte: string;
  rappel: RappelConcoursBlancs;
  semaine: { debut: string; fin: string } | null;
}) {
  const libelle = (e: { concours: string; matiere: string }) => `${e.matiere} ${e.concours}`;
  const part = rappel.total > 0 ? (rappel.passees / rappel.total) * 100 : 0;

  return (
    <section className="mb-8 rounded-carte bg-[#1F3A63] p-5 text-white sm:p-6">
      <p className="text-[0.72rem] font-bold tracking-[.14em] uppercase opacity-80">
        Prépa Parkours · {cohorte}
      </p>
      <h2 className="mt-1 text-xl font-extrabold text-white">Tes concours blancs</h2>
      {semaine && (
        <p className="text-[0.95rem] opacity-90">
          {`Semaine de prépa du ${jour(semaine.debut)} au ${jour(semaine.fin)}`}
        </p>
      )}

      <div className="mt-4 flex items-center gap-3">
        <div className="h-2 flex-1 rounded-full bg-white/20">
          <div className="h-2 rounded-full bg-soleil" style={{ width: `${part}%` }} />
        </div>
        <p className="shrink-0 text-[0.9rem] font-bold">
          {`${rappel.passees} épreuve${rappel.passees > 1 ? "s" : ""} passée${rappel.passees > 1 ? "s" : ""} sur ${rappel.total}`}
        </p>
      </div>

      {rappel.ouvertes.length > 0 ? (
        <div className="mt-3 text-[0.95rem]">
          <p className="font-bold">
            {rappel.ouvertes.length > 1
              ? `${rappel.ouvertes.length} épreuves à passer maintenant :`
              : "À passer maintenant :"}
          </p>
          <ul className="mt-1 space-y-0.5">
            {rappel.ouvertes.slice(0, 4).map((e) => (
              <li key={e.id}>
                {`• ${libelle(e)}`}
                {e.enCours && " (commencée)"}
                {e.fenetreFin && <span className="opacity-80">{`, jusqu'au ${quand(e.fenetreFin)}`}</span>}
              </li>
            ))}
            {rappel.ouvertes.length > 4 && <li className="opacity-80">{`… et ${rappel.ouvertes.length - 4} autres`}</li>}
          </ul>
        </div>
      ) : (
        rappel.prochaine && (
          <p className="mt-3 text-[0.95rem]">
            <strong>Prochaine épreuve :</strong> {libelle(rappel.prochaine)}
            {rappel.prochaine.fenetreDebut && `, ${quand(rappel.prochaine.fenetreDebut)}`}
          </p>
        )
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <Link
          href="/concours-blancs"
          className="inline-flex min-h-11 items-center rounded-full bg-white px-6 font-extrabold text-[#1F3A63] no-underline hover:bg-fond-doux"
        >
          {rappel.ouvertes.length > 0 ? "Passer mes concours blancs →" : "Voir mes concours blancs →"}
        </Link>
        <Link href="/concours-blancs/planning" className="font-bold text-white underline">
          Mon planning
        </Link>
      </div>
    </section>
  );
}
