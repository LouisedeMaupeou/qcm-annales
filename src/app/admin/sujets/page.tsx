import Link from "next/link";
import { exigerSujets } from "@/lib/admin";
import { matiereAutorisee } from "@/lib/equipe";
import { listerSujets, type EpreuveDuSujet } from "@/lib/sujets-cb";
import { matiereAffichee } from "@/lib/epreuves-cb";

export const dynamic = "force-dynamic";

/**
 * Sujets (module concours blancs, back-office).
 *
 * Toutes les épreuves de concours blancs, rangées par session puis par
 * matière. Chacune s'ouvre en trois lectures : la liste des questions (pour
 * en modifier une), la vue élève (le sujet tel qu'il est servi), la vue
 * corrigé (bonnes réponses, corrections, erreurs, méthode).
 */

const STATUT_SESSION: Record<string, string> = {
  preparation: "en préparation",
  ouverte: "ouverte",
  correction: "en correction",
  cloturee: "clôturée",
};

export default async function Sujets() {
  const portee = await exigerSujets();
  const tout = await listerSujets();
  // Un professeur ne voit que sa matière.
  const sessions = tout.sessions
    .map((s) => ({ ...s, epreuves: s.epreuves.filter((e) => matiereAutorisee(portee, e.matiere)) }))
    .filter((s) => portee.matieres === null || s.epreuves.length > 0);
  const horsSession = tout.horsSession.filter((e) => matiereAutorisee(portee, e.matiere));

  return (
    <>
      <h1 className="mb-2 text-3xl font-black">Sujets</h1>
      <p className="mb-8 max-w-[70ch]">
        Les épreuves des concours blancs, question par question. Modifier une
        question la change pour toutes les sessions qui l&apos;utilisent ; si
        la bonne réponse change, les copies déjà remises sont recorrigées.
      </p>

      {sessions.map((s) => (
        <section key={s.id} className="mb-10">
          <h2 className="mb-1 text-xl font-black text-encre">{s.nom}</h2>
          <p className="mb-4 text-sm opacity-70">
            {STATUT_SESSION[s.statut] ?? s.statut} · {s.epreuves.length} épreuve
            {s.epreuves.length > 1 ? "s" : ""}
          </p>
          {s.epreuves.length === 0 ? (
            <p className="text-sm opacity-70">Aucune épreuve dans cette session.</p>
          ) : (
            <ListeEpreuves epreuves={s.epreuves} />
          )}
        </section>
      ))}

      {horsSession.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-1 text-xl font-black text-encre">Hors session</h2>
          <p className="mb-4 text-sm opacity-70">
            Sujets importés en banque, rangés dans aucune session pour le moment.
          </p>
          <ListeEpreuves epreuves={horsSession} />
        </section>
      )}
    </>
  );
}

function ListeEpreuves({ epreuves }: { epreuves: EpreuveDuSujet[] }) {
  return (
    <ul className="divide-y divide-ligne rounded-carte border border-ligne">
      {epreuves.map((e) => {
        const base = `/admin/sujets/${encodeURIComponent(e.epreuveIdExterne)}`;
        return (
          <li
            key={`${e.epreuveCbId ?? "banque"}-${e.epreuveIdExterne}`}
            className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3"
          >
            <div className="min-w-[16rem] flex-1">
              <Link href={base} className="font-bold text-encre no-underline hover:text-primaire">
                {e.libelle}
              </Link>
              <p className="text-[0.8rem] opacity-70">
                <span className="capitalize">{matiereAffichee(e.matiere)}</span>
                {` · ${e.nbQuestions} question${e.nbQuestions > 1 ? "s" : ""}`}
                {e.aVerifier > 0 && (
                  <span className="font-bold text-negatif">{` · ${e.aVerifier} à vérifier`}</span>
                )}
              </p>
            </div>
            <nav className="flex flex-wrap gap-2 text-sm" aria-label={`Vues de ${e.libelle}`}>
              <Link href={base} className="rounded-full bg-fond-doux px-3.5 py-1.5 font-bold text-encre no-underline">
                Questions
              </Link>
              <Link href={`${base}?vue=eleve`} className="rounded-full bg-fond-doux px-3.5 py-1.5 font-bold text-encre no-underline">
                Vue élève
              </Link>
              <Link href={`${base}?vue=corrige`} className="rounded-full bg-fond-doux px-3.5 py-1.5 font-bold text-encre no-underline">
                Vue corrigé
              </Link>
            </nav>
          </li>
        );
      })}
    </ul>
  );
}
