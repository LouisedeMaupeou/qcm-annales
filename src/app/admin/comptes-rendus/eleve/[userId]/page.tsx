import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerComptesRendus } from "@/lib/admin";
import { CRITERES, libelleNiveau, libelleSemaine, tendance } from "@/lib/compte-rendu";
import { fichesDeLEleve } from "@/lib/comptes-rendus";
import { exigerEleve } from "@/lib/portee-eleves";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const TEINTE: Record<string, string> = {
  "Très bien": "bg-positif/20",
  Bien: "bg-positif/10",
  Fragile: "bg-soleil/30",
  Insuffisant: "bg-negatif/15 text-negatif",
};

/**
 * Le suivi d'un élève dans le temps : ses fiches de compte rendu, semaine
 * après semaine, toutes matières confondues. Réservé à l'équipe.
 */
export default async function SuiviEleve({ params }: { params: Promise<{ userId: string }> }) {
  const portee = await exigerComptesRendus();
  const { userId } = await params;
  await exigerEleve(portee, userId);

  const [{ data: eleve }, fiches] = await Promise.all([
    createAdminClient().from("users").select("prenom, nom, cohortes(nom)").eq("id", userId).maybeSingle(),
    fichesDeLEleve(userId),
  ]);
  if (!eleve) notFound();

  const semaines = [...new Set(fiches.map((f) => f.semaine))];
  const absences = fiches.reduce((s, f) => s + f.absences, 0);
  const retards = fiches.reduce((s, f) => s + f.retards, 0);

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/comptes-rendus" className="hover:underline">← Comptes rendus</Link>
      </p>
      <h1 className="mb-1 text-3xl font-black">{`Suivi de ${eleve.prenom} ${eleve.nom}`}</h1>
      <p className="mb-8 text-sm opacity-80">
        {`${(eleve.cohortes as unknown as { nom: string } | null)?.nom ?? "Sans cohorte"} · ${fiches.length} fiche${fiches.length > 1 ? "s" : ""} · ${absences} absence${absences > 1 ? "s" : ""}, ${retards} retard${retards > 1 ? "s" : ""}`}
      </p>

      {semaines.length === 0 && (
        <p className="rounded-carte border border-dashed border-ligne p-6">Aucune fiche publiée pour cet élève.</p>
      )}

      {semaines.map((semaine) => (
        <section key={semaine} className="mb-8">
          <h2 className="mb-3 text-sm font-extrabold tracking-[.08em] text-primaire-fonce uppercase">{libelleSemaine(semaine)}</h2>
          <ul className="space-y-3">
            {fiches
              .filter((f) => f.semaine === semaine)
              .map((f) => {
                const precedente = fiches.find((p) => p.matiere === f.matiere && p.semaine < f.semaine);
                return (
                  <li key={`${f.matiere}-${semaine}`} className="rounded-carte border border-ligne p-4">
                    <p className="mb-2 flex flex-wrap items-baseline gap-x-3">
                      <span className="font-extrabold text-encre">{f.matiere}</span>
                      {f.professeur && <span className="text-sm opacity-70">{f.professeur}</span>}
                      {f.auBilan && <span className="rounded-full bg-primaire/10 px-2 py-0.5 text-[0.75rem] font-bold text-primaire-fonce">au bilan</span>}
                    </p>
                    <div className="mb-2 flex flex-wrap gap-2 text-[0.8rem]">
                      {CRITERES.map((c) => {
                        const niveau = libelleNiveau(f.criteres[c.cle]);
                        if (!niveau) return null;
                        const sens = tendance(precedente?.criteres[c.cle], f.criteres[c.cle]);
                        return (
                          <span key={c.cle} className={`rounded-full px-2.5 py-0.5 font-bold ${TEINTE[niveau]}`}>
                            {`${c.libelle} : ${niveau}${sens === 1 ? " ↗" : sens === -1 ? " ↘" : ""}`}
                          </span>
                        );
                      })}
                      {(f.absences > 0 || f.retards > 0) && (
                        <span className="rounded-full bg-fond-doux px-2.5 py-0.5 font-bold">
                          {`${f.absences} abs. · ${f.retards} retard${f.retards > 1 ? "s" : ""}`}
                        </span>
                      )}
                    </div>
                    <dl className="grid gap-x-6 gap-y-1 text-sm md:grid-cols-3">
                      {[
                        ["Point fort", f.pointFort],
                        ["À travailler", f.aTravailler],
                        ["Objectif", f.objectif],
                      ].map(([t, v]) =>
                        v ? (
                          <div key={t}>
                            <dt className="font-bold">{t}</dt>
                            <dd>{v}</dd>
                          </div>
                        ) : null,
                      )}
                    </dl>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </>
  );
}
