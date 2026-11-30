import Link from "next/link";
import { exigerLectureBilans } from "@/lib/admin";
import { LIBELLE_GRAVITE, nomMatiere, PROGRAMME } from "@/lib/bilan-cb";
import { FICHES_CHAPITRE } from "@/lib/fiches-chapitre";

/**
 * Consultation des fiches « marche à suivre » par chapitre du programme
 * (retour de test de Noël 2026). Lecture seule : décision de la responsable,
 * les fiches se modifient dans le code (`src/lib/fiches-chapitre.ts`).
 */
export default async function FichesChapitre() {
  await exigerLectureBilans();

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/prepa" className="hover:underline">
          ← Prépa
        </Link>
      </p>
      <h1 className="mb-2 text-3xl font-black">Fiches de chapitre</h1>
      <p className="mb-3 max-w-[75ch]">
        Le plan de travail des bilans regroupe les fautes par chapitre du programme de
        terminale, tous concours confondus, et les classe par nombre de fautes × gravité.
        Chaque chapitre a sa fiche : ce qu&apos;il faut savoir, une méthode, le piège, un plan
        et un test pour savoir si c&apos;est acquis.
      </p>
      <p className="mb-8 max-w-[75ch] rounded-[10px] border-l-4 border-soleil bg-soleil/10 p-3 text-sm">
        Consultation seulement : pour corriger une fiche, transmettre la correction à
        l&apos;équipe technique (les fiches vivent dans le code de l&apos;application).
      </p>

      <nav className="mb-8 flex flex-wrap gap-2 text-sm">
        {Object.entries(PROGRAMME).flatMap(([code, chapitres]) =>
          chapitres.map((c) => (
            <a
              key={c.libelle}
              href={`#${encodeURIComponent(c.libelle)}`}
              className="rounded-full border border-ligne px-3 py-1 font-bold text-encre hover:border-primaire"
            >
              {nomMatiere(code)} · {c.libelle}
            </a>
          )),
        )}
      </nav>

      {Object.entries(PROGRAMME).map(([code, chapitres]) => (
        <section key={code} className="mb-10">
          <h2 className="mb-4 rounded-[8px] bg-encre px-4 py-2 font-bold text-white">
            {nomMatiere(code)}
          </h2>
          <div className="space-y-5">
            {chapitres.map((c) => {
              const f = FICHES_CHAPITRE[c.libelle];
              return (
                <article
                  key={c.libelle}
                  id={encodeURIComponent(c.libelle)}
                  className="scroll-mt-24 rounded-carte border border-ligne bg-white p-5"
                >
                  <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-lg font-extrabold text-encre">{c.libelle}</h3>
                    <span className="rounded-full bg-fond-doux px-3 py-0.5 text-[0.8rem] font-bold">
                      {LIBELLE_GRAVITE[c.gravite]}
                    </span>
                  </div>
                  <p className="mb-3 text-[0.82rem] opacity-70">
                    Regroupe les libellés des concours : {c.alias.join(", ")}.
                  </p>
                  {!f ? (
                    <p className="text-sm text-negatif">Pas encore de fiche pour ce chapitre.</p>
                  ) : (
                    <dl className="space-y-2.5 text-[0.95rem]">
                      <Rubrique libelle="À savoir" couleur="text-primaire">
                        <ul className="list-disc space-y-1 pl-5">
                          {f.savoir.map((x) => (
                            <li key={x}>{x}</li>
                          ))}
                        </ul>
                      </Rubrique>
                      <Rubrique libelle="Méthode" couleur="text-positif">
                        <ol className="list-decimal space-y-1 pl-5">
                          {f.methode.map((x) => (
                            <li key={x}>{x}</li>
                          ))}
                        </ol>
                      </Rubrique>
                      <Rubrique libelle="Piège" couleur="text-negatif">
                        {f.piege}
                      </Rubrique>
                      <Rubrique libelle="Plan" couleur="text-soleil">
                        {f.plan}
                      </Rubrique>
                      <div className="rounded-[10px] bg-positif/10 p-3">
                        <strong>Test pour savoir si c&apos;est acquis : </strong>
                        {f.test}
                      </div>
                    </dl>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

function Rubrique({
  libelle,
  couleur,
  children,
}: {
  libelle: string;
  couleur: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:gap-3">
      <dt className={`w-24 shrink-0 pt-0.5 text-[0.75rem] font-extrabold tracking-[.04em] uppercase ${couleur}`}>
        {libelle}
      </dt>
      <dd className="flex-1">{children}</dd>
    </div>
  );
}
