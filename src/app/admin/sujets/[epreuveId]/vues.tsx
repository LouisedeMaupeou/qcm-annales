import Link from "next/link";
import { libellePiece, rassemblerDossier } from "@/lib/dossier-passage";
import type { QuestionImportee } from "@/lib/epreuves-importees";
import { LETTRES } from "@/lib/modifications-question";
import { formaterMath } from "@/lib/notation-math";

/** Les trois lectures d'une épreuve de l'espace Sujets, partagées avec les pages de contrôle. */

const ETIQUETTE_STATUT: Record<string, { libelle: string; classe: string }> = {
  publie: { libelle: "validée", classe: "bg-positif/15 text-positif" },
  a_verifier: { libelle: "à vérifier", classe: "bg-soleil/25 text-encre" },
  brouillon: { libelle: "brouillon", classe: "bg-fond-doux text-encre" },
  depubliee: { libelle: "dépubliée", classe: "bg-negatif/10 text-negatif" },
};

const fiche = (id: string) => `/admin/sujets/question/${id}`;

export function Liste({ questions }: { questions: QuestionImportee[] }) {
  return (
    <ul className="space-y-2.5">
      {questions.map((q, rang) => {
        const etiquette = ETIQUETTE_STATUT[q.statut] ?? {
          libelle: q.statut,
          classe: "bg-fond-doux text-encre",
        };
        const cle = q.propositions
          .map((p, i) => (p.correcte ? LETTRES[i] : ""))
          .filter(Boolean)
          .join("+");
        return (
          <li key={q.id}>
            <div className="flex flex-wrap items-start gap-4 rounded-carte border border-ligne p-4">
              <span className="w-12 shrink-0 text-center font-black text-primaire-fonce tabular-nums">
                Q{q.ordre ?? rang + 1}
              </span>
              <div className="min-w-0 flex-1">
                <Link
                  href={fiche(q.id)}
                  className="block font-bold text-encre no-underline hover:text-primaire"
                >
                  {q.enonce?.trim() ? (
                    <span className="line-clamp-2">{formaterMath(q.enonce)}</span>
                  ) : (
                    <span className="opacity-70">(énoncé en image)</span>
                  )}
                </Link>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[0.78rem]">
                  <span className={`rounded-full px-2.5 py-0.5 font-bold ${etiquette.classe}`}>
                    {etiquette.libelle}
                  </span>
                  {q.chapitre && (
                    <span className="rounded-full bg-fond-doux px-2.5 py-0.5 font-bold">
                      {q.chapitre}
                    </span>
                  )}
                  {cle && <span className="font-bold text-positif">{`réponse ${cle}`}</span>}
                  {q.type === "redaction" && <span className="opacity-60">rédigée</span>}
                  {!q.correction && q.type !== "redaction" && (
                    <span className="font-bold text-negatif">sans correction</span>
                  )}
                  {q.figureUrl && <span className="opacity-60">figure</span>}
                </div>
              </div>
              <Link
                href={fiche(q.id)}
                className="shrink-0 rounded-full border-2 border-ligne px-4 py-1.5 text-sm font-bold text-encre no-underline transition hover:bg-fond-doux"
              >
                Modifier
              </Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function Apercu({ questions, corrige }: { questions: QuestionImportee[]; corrige: boolean }) {
  const pieces = rassemblerDossier(questions);
  const passages = [...new Set(questions.map((q) => q.enonceCommun).filter(Boolean))] as string[];
  const aDossier = passages.length > 0 || pieces.length > 0;

  return (
    <div
      className={
        aDossier ? "lg:grid lg:grid-cols-[minmax(0,46%)_minmax(0,1fr)] lg:items-start lg:gap-9" : ""
      }
    >
      {aDossier && (
        <aside
          aria-label="Dossier documentaire"
          className="mb-8 max-h-[70vh] overflow-y-auto rounded-carte border border-ligne bg-fond-doux/40 p-5 lg:sticky lg:top-6 lg:mb-0 lg:max-h-[calc(100dvh-6rem)]"
        >
          <h2 className="mb-4 text-sm font-extrabold tracking-[.08em] text-primaire-fonce uppercase">
            Dossier
          </h2>
          {passages.map((texte, n) => (
            <p key={`passage-${n}`} className="mb-6 leading-relaxed whitespace-pre-line">
              {formaterMath(texte)}
            </p>
          ))}
          {pieces.map((d, n) => (
            <figure key={`doc-${n}`} className="mb-7 last:mb-0">
              {libellePiece(d.titre) && (
                <figcaption className="mb-1.5 text-sm font-extrabold text-encre">
                  {libellePiece(d.titre)}
                </figcaption>
              )}
              {d.url && (
                // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire
                <img
                  src={d.url}
                  alt={libellePiece(d.titre) ?? "Document"}
                  className="w-full rounded-[10px] border border-ligne bg-white"
                />
              )}
            </figure>
          ))}
        </aside>
      )}

      <ol className="space-y-9">
        {questions.map((q, rang) => (
          <li key={q.id}>
            <p className="mb-2 flex items-baseline justify-between gap-3 text-sm font-extrabold tracking-[.08em] text-primaire-fonce uppercase">
              <span>Question {q.ordre ?? rang + 1}</span>
              <Link href={fiche(q.id)} className="text-[0.8rem] tracking-normal normal-case">
                Modifier
              </Link>
            </p>

            {q.enonce?.trim() && (
              <p className="mb-4 text-[1.05rem] whitespace-pre-line">{formaterMath(q.enonce)}</p>
            )}
            {q.figureUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire
              <img
                src={q.figureUrl}
                alt={`Figure de la question ${q.ordre ?? rang + 1}`}
                className="mb-4 max-h-[28rem] rounded-carte border border-ligne bg-white"
              />
            )}

            {q.type === "redaction" ? (
              <p className="rounded-carte border-2 border-dashed border-ligne p-4 text-sm opacity-75">
                Réponse rédigée par l&apos;élève.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {q.propositions.map((p, n) => {
                  const bonne = corrige && p.correcte;
                  return (
                    <li
                      key={p.id}
                      className={`rounded-carte border-2 p-3.5 ${
                        bonne ? "border-positif bg-positif/5" : "border-ligne bg-white"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <strong className="text-encre">{LETTRES[n]}.</strong>
                        <span className="min-w-0 flex-1">{formaterMath(p.texte)}</span>
                        {bonne && (
                          <span className="shrink-0 text-sm font-extrabold text-positif">
                            bonne réponse
                          </span>
                        )}
                      </div>
                      {corrige && !p.correcte && p.retroaction && (
                        <p className="mt-2 border-t border-ligne pt-2 text-[0.88rem]">
                          <strong className="text-negatif">Ton erreur : </strong>
                          {formaterMath(p.retroaction)}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {corrige && (
              <dl className="mt-4 space-y-2.5 rounded-carte bg-fond-doux/60 p-4 text-[0.92rem]">
                <Rubrique titre="Correction" texte={q.correction} manquant />
                <Rubrique titre="Méthode" texte={q.methode} />
                <Rubrique titre="À reprendre" texte={q.aReprendre} />
                <div className="text-[0.8rem] opacity-70">
                  {[q.chapitre, q.sousChapitre].filter(Boolean).join(" › ") || "Sans chapitre"}
                </div>
              </dl>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Rubrique({
  titre,
  texte,
  manquant = false,
}: {
  titre: string;
  texte: string | null;
  manquant?: boolean;
}) {
  if (!texte && !manquant) return null;
  return (
    <div>
      <dt className="font-extrabold text-encre">{titre}</dt>
      <dd className={`whitespace-pre-line ${texte ? "" : "text-negatif"}`}>
        {texte ? formaterMath(texte) : "Aucune — à rédiger."}
      </dd>
    </div>
  );
}
