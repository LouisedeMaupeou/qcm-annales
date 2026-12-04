import Link from "next/link";
import { exigerOraux } from "@/lib/admin";
import { PlanningMois } from "@/components/planning-mois";
import { PlanningSemaine } from "@/components/planning-semaine";
import {
  chevauchements,
  decalerJours,
  disposer,
  heureParis,
  joursDeLaSemaine,
  libelleJour,
  lundiDe,
  plageHoraire,
  semaineParDefaut,
  type Famille,
} from "@/lib/planning";
import { chargerPlanningEquipe } from "@/lib/planning-donnees";
import { fixerSemainePrepa, placerEpreuve, placerOral } from "./actions";

export const dynamic = "force-dynamic";

const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const champ = "rounded-[10px] border border-ligne bg-white px-2.5 py-1.5 text-sm";

/**
 * Planning de la semaine de prépa, côté équipe : les créneaux des épreuves
 * et des oraux de toutes les cohortes (ou des siennes), en semaine ou en
 * mois, avec ce qui reste à placer. La responsable place les épreuves ici
 * plutôt que de saisir les fenêtres une à une.
 */
export default async function PlanningEquipe({
  searchParams,
}: {
  searchParams: Promise<{ semaine?: string; cohorte?: string; vue?: string; mois?: string; message?: string }>;
}) {
  const portee = await exigerOraux();
  const p = await searchParams;
  const prepa = portee.role === "admin" || portee.role === "responsable_prepa";
  const cohorte = p.cohorte ?? null;
  const donnees = await chargerPlanningEquipe(portee, cohorte);

  const maintenant = heureParis(new Date().toISOString());
  const lundi = p.semaine && JOUR.test(p.semaine) ? lundiDe(p.semaine) : semaineParDefaut(donnees.creneaux, maintenant.jour);
  const vueMois = p.vue === "mois";
  const [anneeMois, numMois] = (p.mois && /^\d{4}-\d{2}$/.test(p.mois) ? p.mois : decalerJours(lundi, 3).slice(0, 7)).split("-").map(Number);

  const lien = (changes: Record<string, string | null>) => {
    const q = new URLSearchParams();
    const base = { semaine: lundi, cohorte, vue: vueMois ? "mois" : null, mois: null as string | null, ...changes };
    for (const [k, v] of Object.entries(base)) if (v) q.set(k, v);
    const s = q.toString();
    return `/admin/planning${s ? `?${s}` : ""}`;
  };
  const retour = lien({});

  const jours = joursDeLaSemaine(lundi);
  const places = disposer(donnees.creneaux, jours);
  // Le dimanche ne s'affiche que s'il porte un créneau.
  const joursAffiches = (places.get(jours[6]) ?? []).length ? jours : jours.slice(0, 6);
  const points: Record<string, Famille[]> = {};
  for (const c of donnees.creneaux) (points[heureParis(c.debut).jour] ??= []).push(c.famille);
  const conflits = chevauchements(donnees.creneaux.filter((c) => c.famille !== "oral"));

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-black">Planning</h1>
        <div className="flex gap-1.5 text-sm font-bold">
          <Link href={lien({ vue: null })} className={`rounded-full px-3.5 py-1.5 no-underline ${!vueMois ? "bg-encre text-white" : "bg-fond-doux text-encre"}`}>
            Semaine
          </Link>
          <Link href={lien({ vue: "mois" })} className={`rounded-full px-3.5 py-1.5 no-underline ${vueMois ? "bg-encre text-white" : "bg-fond-doux text-encre"}`}>
            Mois
          </Link>
        </div>
      </div>
      <p className="mb-4 max-w-[75ch] text-sm opacity-80">
        Les concours blancs ont lieu pendant la semaine de prépa, chaque épreuve sur son créneau. Un élève avec
        tiers-temps voit sa fermeture reculer d&apos;autant ; une dérogation de fenêtre (testeurs) s&apos;applique à lui seul.
      </p>

      {p.message && (
        <p role="status" className="mb-4 rounded-carte bg-primaire/10 p-3 text-sm font-bold text-encre">
          {p.message}
        </p>
      )}

      <div className="mb-4 flex flex-wrap gap-1.5 text-sm">
        <Link href={lien({ cohorte: null })} className={`rounded-full border px-3 py-1 font-bold no-underline ${!cohorte ? "border-encre bg-encre text-white" : "border-ligne text-encre"}`}>
          {portee.cohortes === null ? "Toutes les cohortes" : "Mes cohortes"}
        </Link>
        {donnees.cohortes.map((c) => (
          <Link key={c.id} href={lien({ cohorte: c.id })} className={`rounded-full border px-3 py-1 font-bold no-underline ${cohorte === c.id ? "border-encre bg-encre text-white" : "border-ligne text-encre"}`}>
            {c.nom}
          </Link>
        ))}
      </div>

      {vueMois ? (
        <div className="max-w-[640px]">
          <PlanningMois
            annee={anneeMois}
            mois={numMois}
            points={points}
            joursPrepa={donnees.joursPrepa}
            aujourdhui={maintenant.jour}
            lienJour={(j) => lien({ vue: null, semaine: j })}
            lienMois={(a, m) => lien({ mois: `${a}-${String(m).padStart(2, "0")}` })}
          />
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <section>
            <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
              <Link href={lien({ semaine: decalerJours(lundi, -7) })} className="rounded-full bg-fond-doux px-3 py-1 font-bold text-encre no-underline">
                ← Semaine précédente
              </Link>
              <span className="font-bold">{`Semaine du ${libelleJour(lundi, "long")}`}</span>
              <Link href={lien({ semaine: decalerJours(lundi, 7) })} className="rounded-full bg-fond-doux px-3 py-1 font-bold text-encre no-underline">
                Semaine suivante →
              </Link>
            </div>
            <PlanningSemaine
              jours={joursAffiches}
              places={Object.fromEntries(places)}
              plage={plageHoraire(places.values())}
              maintenant={maintenant}
              joursPrepa={donnees.joursPrepa.length ? donnees.joursPrepa : jours}
            />
          </section>

          <aside className="space-y-4">
            <PlanningMois
              annee={Number(decalerJours(lundi, 3).slice(0, 4))}
              mois={Number(decalerJours(lundi, 3).slice(5, 7))}
              points={points}
              joursPrepa={donnees.joursPrepa}
              aujourdhui={maintenant.jour}
              lienJour={(j) => lien({ semaine: j })}
              compact
            />

            {conflits.length > 0 && (
              <div className="rounded-carte border border-negatif/40 bg-negatif/5 p-3 text-sm">
                <p className="mb-1 font-bold text-negatif">{`${conflits.length} chevauchement${conflits.length > 1 ? "s" : ""}`}</p>
                <ul className="space-y-1">
                  {conflits.slice(0, 6).map(([a, b]) => (
                    <li key={`${a.id}-${b.id}`}>{`${a.titre} et ${b.titre}, pour la même cohorte`}</li>
                  ))}
                </ul>
              </div>
            )}

            {donnees.aPlacer.length > 0 && (
              <div className="rounded-carte border border-ligne p-3 text-sm">
                <p className="mb-1 font-bold">{`${donnees.aPlacer.length} épreuve${donnees.aPlacer.length > 1 ? "s" : ""} hors créneau`}</p>
                <ul className="mb-3 space-y-1">
                  {donnees.aPlacer.slice(0, 8).map((e) => (
                    <li key={e.id}>
                      <span className="font-bold">{e.libelle}</span>
                      <span className="block text-[0.78rem] opacity-70">
                        {`${e.session} · ${e.cohortes} · ${e.raison === "sans_fenetre" ? "aucune fenêtre" : "fenêtre de plusieurs jours"}`}
                      </span>
                    </li>
                  ))}
                </ul>
                {donnees.aPlacer.some((e) => e.sansCohorte) && (
                  <p className="text-[0.78rem] text-negatif">
                    Une épreuve sans cohorte n&apos;est proposée à aucun élève : assigne-lui ses cohortes depuis sa fiche, dans
                    la session.
                  </p>
                )}
              </div>
            )}

            {prepa && (
              <form action={placerEpreuve} className="space-y-2 rounded-carte border border-ligne p-3 text-sm">
                <input type="hidden" name="retour" value={retour} />
                <p className="font-bold">Placer une épreuve</p>
                <select name="epreuveId" className={`${champ} w-full`} defaultValue="" required>
                  <option value="" disabled>
                    Choisir l&apos;épreuve…
                  </option>
                  {[...donnees.aPlacer.map((e) => ({ id: e.id, libelle: `${e.libelle} — ${e.session} · ${e.cohortes} (hors créneau)` })),
                    ...donnees.creneaux.filter((c) => c.famille !== "oral").map((c) => ({ id: c.id, libelle: `${c.titre} — ${c.detail?.split(" · ")[0] ?? ""}` }))].map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.libelle}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input type="date" name="jour" defaultValue={lundi} className={champ} />
                  <input type="time" name="heure" defaultValue="13:30" step={300} className={champ} />
                </div>
                {donnees.aPlacer.length + donnees.creneaux.filter((c) => c.famille !== "oral").length === 0 && (
                  <p className="text-[0.78rem] text-negatif">
                    Aucune épreuve dans les sessions ouvertes pour cette sélection : ajoute d&apos;abord les épreuves à la
                    session (onglet Sessions).
                  </p>
                )}
                <p className="text-[0.78rem] opacity-70">La fermeture est calculée avec la durée de l&apos;épreuve.</p>
                <button type="submit" className="rounded-full bg-primaire px-4 py-1.5 font-bold text-white">
                  Placer
                </button>
              </form>
            )}

            {prepa && donnees.orauxAPlacer.length + donnees.creneaux.filter((c) => c.famille === "oral").length > 0 && (
              <form action={placerOral} className="space-y-2 rounded-carte border border-ligne p-3 text-sm">
                <input type="hidden" name="retour" value={retour} />
                <p className="font-bold">Placer les oraux</p>
                <select name="oralId" className={`${champ} w-full`} defaultValue="" required>
                  <option value="" disabled>
                    Choisir l&apos;oral…
                  </option>
                  {[...donnees.orauxAPlacer.map((o) => ({ id: o.id, libelle: `${o.libelle} — ${o.session}` })),
                    ...donnees.creneaux.filter((c) => c.famille === "oral").map((c) => ({ id: c.id, libelle: `${c.titre} (déjà placé)` }))].map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.libelle}
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap gap-2">
                  <input type="date" name="jour" defaultValue={lundi} className={champ} />
                  <input type="time" name="debut" defaultValue="09:00" step={300} className={champ} />
                  <input type="time" name="fin" defaultValue="12:00" step={300} className={champ} />
                </div>
                <button type="submit" className="rounded-full bg-primaire px-4 py-1.5 font-bold text-white">
                  Placer
                </button>
              </form>
            )}

            {prepa && (
              <div className="space-y-2 rounded-carte border border-ligne p-3 text-sm">
                <p className="font-bold">Semaines de prépa</p>
                {donnees.sessions.map((s) => (
                  <form key={s.id} action={fixerSemainePrepa} className="space-y-1">
                    <input type="hidden" name="retour" value={retour} />
                    <input type="hidden" name="sessionId" value={s.id} />
                    <p className="text-[0.8rem]">{s.nom}</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input type="date" name="debut" defaultValue={s.prepaDebut ?? ""} className={champ} />
                      <span>→</span>
                      <input type="date" name="fin" defaultValue={s.prepaFin ?? ""} className={champ} />
                      <button type="submit" className="rounded-full border-2 border-primaire px-3 py-1 font-bold text-primaire">
                        OK
                      </button>
                    </div>
                  </form>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
