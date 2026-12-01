import Link from "next/link";
import { redirect } from "next/navigation";
import { EnteteEleve } from "@/components/entete-eleve";
import { PiedDePage } from "@/components/pied-de-page";
import { PlanningMois } from "@/components/planning-mois";
import { PlanningSemaine } from "@/components/planning-semaine";
import { chargerMesConcoursBlancs, type StatutEpreuveEleve } from "@/lib/mes-concours-blancs";
import {
  decalerJours,
  disposer,
  familleDe,
  heureParis,
  joursDeLaSemaine,
  libelleHeure,
  libelleJour,
  lundiDe,
  plageHoraire,
  semaineParDefaut,
  type Creneau,
  type EtatCreneau,
  type Famille,
} from "@/lib/planning";
import { chargerExtrasPlanningEleve } from "@/lib/planning-donnees";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const ETAT: Record<StatutEpreuveEleve, EtatCreneau> = {
  a_venir: "a_venir",
  a_composer: "ouvert",
  terminee: "remis",
  fermee: "ferme",
};

/**
 * « Mon planning » : la semaine de prépa de l'élève, épreuve par épreuve, sur
 * leurs créneaux officiels, avec le mois en vignette et ce qui vient.
 */
export default async function MonPlanning({ searchParams }: { searchParams: Promise<{ semaine?: string }> }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/connexion?suite=/concours-blancs/planning");

  const { cohorte, epreuves } = await chargerMesConcoursBlancs(user.id);
  if (!cohorte) redirect("/tableau-de-bord");
  const extras = await chargerExtrasPlanningEleve(user.id, [...new Set(epreuves.map((e) => e.sessionId))]);

  const creneaux: Creneau[] = [
    ...epreuves
      .filter((e) => e.creneauDebut && e.creneauFin)
      .map((e) => ({
        id: e.id,
        titre: `${e.concours} ${e.matiere}`,
        detail: e.fenetreFin !== e.creneauFin && e.statut !== "terminee" ? "dérogation : ta fenêtre est différente" : `${e.dureeMinutes} min`,
        debut: e.creneauDebut!,
        fin: e.creneauFin!,
        famille: familleDe(e.matiere),
        href: e.statut === "a_composer" ? `/concours-blancs/${e.id}` : e.statut === "terminee" ? "/concours-blancs" : null,
        etat: ETAT[e.statut],
      })),
    ...extras.oraux,
  ];

  const instant = new Date();
  const maintenant = heureParis(instant.toISOString());
  const { semaine } = await searchParams;
  const lundi = semaine && /^\d{4}-\d{2}-\d{2}$/.test(semaine) ? lundiDe(semaine) : semaineParDefaut(creneaux, maintenant.jour);
  const jours = joursDeLaSemaine(lundi);
  const places = disposer(creneaux, jours);
  const joursAffiches = (places.get(jours[6]) ?? []).length ? jours : jours.slice(0, 6);
  const points: Record<string, Famille[]> = {};
  for (const c of creneaux) (points[heureParis(c.debut).jour] ??= []).push(c.famille);
  const lien = (j: string) => `/concours-blancs/planning?semaine=${j}`;

  // Ce qui vient : les créneaux pas encore terminés, dans l'ordre.
  const aVenir = creneaux
    .filter((c) => new Date(c.fin) > instant && c.etat !== "remis")
    .sort((a, b) => a.debut.localeCompare(b.debut))
    .slice(0, 6);

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col px-4 sm:px-6">
      <EnteteEleve />
      <main className="flex-1 pb-16">
        <h1 className="mb-1 text-3xl font-black">Mon planning</h1>
        <p className="mb-6 text-sm opacity-80">
          {`${cohorte} · les concours blancs de ta semaine de prépa, à l'heure de Paris. Un créneau ouvert se compose d'un clic.`}
        </p>

        {creneaux.length === 0 ? (
          <p className="rounded-carte border border-dashed border-ligne p-8 text-center">
            Aucun concours blanc n&apos;est encore programmé pour toi.
          </p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
            <section>
              <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
                <Link href={lien(decalerJours(lundi, -7))} className="rounded-full bg-fond-doux px-3 py-1 font-bold text-encre no-underline">
                  ←
                </Link>
                <span className="font-bold">{`Semaine du ${libelleJour(lundi, "long")}`}</span>
                <Link href={lien(decalerJours(lundi, 7))} className="rounded-full bg-fond-doux px-3 py-1 font-bold text-encre no-underline">
                  →
                </Link>
              </div>
              <PlanningSemaine
                jours={joursAffiches}
                places={Object.fromEntries(places)}
                plage={plageHoraire(places.values())}
                maintenant={maintenant}
                joursPrepa={extras.joursPrepa.length ? extras.joursPrepa : jours}
              />
            </section>
            <aside className="space-y-4">
              <PlanningMois
                annee={Number(decalerJours(lundi, 3).slice(0, 4))}
                mois={Number(decalerJours(lundi, 3).slice(5, 7))}
                points={points}
                joursPrepa={extras.joursPrepa}
                aujourdhui={maintenant.jour}
                lienJour={lien}
                compact
              />
              <div>
                <h2 className="mb-2 text-sm font-extrabold tracking-[.06em] text-primaire-fonce uppercase">À venir</h2>
                {aVenir.length === 0 ? (
                  <p className="text-sm opacity-70">Rien de programmé.</p>
                ) : (
                  <ul className="space-y-2">
                    {aVenir.map((c) => {
                      const d = heureParis(c.debut);
                      const f = heureParis(c.fin);
                      return (
                        <li key={c.id} className="rounded-r-[8px] border-l-4 bg-fond-doux/60 px-3 py-2 text-sm" style={{ borderColor: "#1F3A63" }}>
                          <span className="block font-bold">{c.titre}</span>
                          <span className="block text-[0.8rem] opacity-75">
                            {c.etat === "ouvert"
                              ? `ouvert · ferme à ${libelleHeure(f.minutes)}`
                              : `${libelleJour(d.jour)} · ${libelleHeure(d.minutes)} – ${libelleHeure(f.minutes)}`}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </aside>
          </div>
        )}
      </main>
      <PiedDePage />
    </div>
  );
}
