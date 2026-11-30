import Link from "next/link";
import { exigerComptesRendus } from "@/lib/admin";
import { aujourdhuiParis, decalerSemaine, libelleSemaine, lundiDe } from "@/lib/compte-rendu";
import { attendusDeLaSemaine, couplesEcrivables, listerComptesRendus } from "@/lib/comptes-rendus";
import { matieresEnseignees } from "@/lib/comptes-equipe";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const lien = (cohorteId: string, matiere: string, semaine: string) =>
  `/admin/comptes-rendus/${cohorteId}/${encodeURIComponent(matiere)}/${semaine}`;

/**
 * Comptes rendus de la semaine (réorganisation du back-office, étape 3).
 *
 * Le professeur y trouve ses classes et remplit la semaine en cours ; la
 * responsable et le coordinateur voient, semaine par semaine, ce qui est
 * publié et ce qui manque.
 */
export default async function ComptesRendus({ searchParams }: { searchParams: Promise<{ semaine?: string }> }) {
  const portee = await exigerComptesRendus();
  const { semaine: brute } = await searchParams;
  const courante = lundiDe(aujourdhuiParis());
  const semaine = brute && /^\d{4}-\d{2}-\d{2}$/.test(brute) ? lundiDe(brute) : courante;

  const [couples, attendus, recents] = await Promise.all([
    couplesEcrivables(portee),
    portee.role === "professeur" ? Promise.resolve([]) : attendusDeLaSemaine(portee.cohortes, semaine),
    listerComptesRendus(portee.cohortes),
  ]);
  const responsable = portee.role === "admin" || portee.role === "responsable_prepa";
  // Un brouillon n'appartient qu'à son auteur et à la responsable.
  const visibles = recents.filter(
    (r) => r.statut === "publie" || responsable || couples.some((c) => c.cohorteId === r.cohorteId && c.matiere === r.matiere),
  );

  return (
    <>
      <h1 className="mb-2 text-3xl font-black">Comptes rendus de la semaine</h1>
      <p className="mb-8 max-w-[70ch]">
        Chaque professeur remplit le sien pour sa matière : séances, chapitres, travail donné, et une
        fiche par élève. Ils restent internes à l&apos;équipe ; seules les fiches cochées « Au bilan »
        remontent dans le bilan de session.
      </p>

      {portee.role === "professeur" && (
        <section className="mb-10">
          <h2 className="mb-3 text-lg font-extrabold">{`Mes classes — ${libelleSemaine(courante)}`}</h2>
          {couples.length === 0 ? (
            <p className="rounded-carte border border-dashed border-ligne p-6">
              Aucune classe ne t&apos;est encore attribuée : la responsable des prépas le fait depuis la page Comptes.
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {couples.map((c) => {
                const fait = recents.find((r) => r.cohorteId === c.cohorteId && r.matiere === c.matiere && r.semaine === courante);
                return (
                  <li key={`${c.cohorteId}-${c.matiere}`}>
                    <Link href={lien(c.cohorteId, c.matiere, courante)} className="block rounded-carte border border-ligne p-5 no-underline hover:border-primaire">
                      <p className="font-extrabold text-encre">{`${c.matiere} — ${c.cohorte}`}</p>
                      <p className={`text-sm font-bold ${fait?.statut === "publie" ? "text-positif" : fait ? "text-encre" : "text-negatif"}`}>
                        {fait?.statut === "publie" ? "Publié" : fait ? "Brouillon en cours" : "À remplir"}
                      </p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {portee.role !== "professeur" && (
        <section className="mb-10">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-extrabold">{libelleSemaine(semaine)}</h2>
            <Link href={`/admin/comptes-rendus?semaine=${decalerSemaine(semaine, -1)}`} className="rounded-full bg-fond-doux px-3 py-1 text-sm font-bold text-encre no-underline">
              ← Précédente
            </Link>
            {semaine < courante && (
              <Link href={`/admin/comptes-rendus?semaine=${decalerSemaine(semaine, 1)}`} className="rounded-full bg-fond-doux px-3 py-1 text-sm font-bold text-encre no-underline">
                Suivante →
              </Link>
            )}
          </div>
          {attendus.length === 0 ? (
            <p className="rounded-carte border border-dashed border-ligne p-6">
              Aucun professeur n&apos;est encore affecté à une cohorte : c&apos;est ce qui dit quels comptes rendus sont attendus.
            </p>
          ) : (
            <ul className="divide-y divide-ligne rounded-carte border border-ligne">
              {attendus.map((a) => (
                <li key={`${a.cohorteId}-${a.matiere}-${a.professeur}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <span>
                    <span className="font-bold text-encre">{`${a.cohorte} · ${a.matiere}`}</span>
                    <span className="ml-2 text-sm opacity-70">{a.professeur}</span>
                  </span>
                  {a.statut === "publie" ? (
                    <Link href={lien(a.cohorteId, a.matiere, semaine)} className="text-sm font-bold text-positif">
                      Publié — lire
                    </Link>
                  ) : (
                    <span className="flex items-center gap-3 text-sm">
                      <span className="font-bold text-negatif">{a.statut === "brouillon" ? "Brouillon, pas encore publié" : "Manquant"}</span>
                      {responsable && (
                        <Link href={lien(a.cohorteId, a.matiere, semaine)} className="font-bold text-primaire">
                          Remplir
                        </Link>
                      )}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {responsable && <RemplirAutre semaine={semaine} />}
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-extrabold">Derniers comptes rendus</h2>
        {visibles.length === 0 ? (
          <p className="text-sm opacity-70">Aucun pour l&apos;instant.</p>
        ) : (
          <ul className="divide-y divide-ligne rounded-carte border border-ligne">
            {visibles.map((r) => (
              <li key={r.id}>
                <Link href={lien(r.cohorteId, r.matiere, r.semaine)} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 no-underline hover:bg-fond-doux/60">
                  <span className="font-bold text-encre">{`${r.matiere} — ${r.cohorte}`}</span>
                  <span className="text-sm opacity-80">
                    {`${libelleSemaine(r.semaine)}${r.auteur ? ` · ${r.auteur}` : ""}`}
                    {r.statut === "brouillon" && <span className="ml-2 font-bold text-negatif">brouillon</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** La responsable peut remplir un compte rendu pour n'importe quelle cohorte et matière. */
async function RemplirAutre({ semaine }: { semaine: string }) {
  const [{ data: cohortes }, matieres] = await Promise.all([
    createAdminClient().from("cohortes").select("id, nom").eq("active", true).order("nom"),
    matieresEnseignees(),
  ]);
  return (
    <form action="/admin/comptes-rendus/ouvrir" className="mt-4 flex flex-wrap items-end gap-3 text-sm">
      <input type="hidden" name="semaine" value={semaine} />
      <label>
        <span className="block font-bold">Cohorte</span>
        <select name="cohorte" className="rounded-[12px] border border-ligne px-3 py-2">
          {(cohortes ?? []).map((c) => <option key={c.id as string} value={c.id as string}>{c.nom as string}</option>)}
        </select>
      </label>
      <label>
        <span className="block font-bold">Matière</span>
        <select name="matiere" className="rounded-[12px] border border-ligne px-3 py-2">
          {matieres.map((m) => <option key={m}>{m}</option>)}
        </select>
      </label>
      <button type="submit" className="rounded-full border-2 border-primaire px-4 py-1.5 font-bold text-primaire">
        Ouvrir un compte rendu
      </button>
    </form>
  );
}
