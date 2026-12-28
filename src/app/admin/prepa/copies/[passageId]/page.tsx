import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerLectureBilans } from "@/lib/admin";
import { cohorteAutorisee, matiereAutorisee } from "@/lib/equipe";
import { chargerCopieDetaillee } from "@/lib/copie-detaillee";
import { garderSelonFiltre, lireFiltre, type FiltreCopie, type VerdictLecture } from "@/lib/lecture-copie";
import { formaterMath } from "@/lib/notation-math";

export const dynamic = "force-dynamic";

const heure = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("fr-FR", {
        timeZone: "Europe/Paris",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

const VERDICTS: Record<VerdictLecture, { libelle: string; classe: string; bord: string }> = {
  juste: { libelle: "✓ juste", classe: "bg-positif/15 text-positif", bord: "border-l-positif" },
  faux: { libelle: "✗ faux", classe: "bg-negatif/10 text-negatif", bord: "border-l-negatif" },
  sans_reponse: { libelle: "— sans réponse", classe: "bg-fond-doux text-encre", bord: "border-l-ligne" },
  a_corriger: { libelle: "à corriger", classe: "bg-soleil/25 text-encre", bord: "border-l-soleil" },
};

const FILTRES: { cle: FiltreCopie; libelle: string }[] = [
  { cle: "toutes", libelle: "Toutes" },
  { cle: "fautes", libelle: "Fautes" },
  { cle: "sans_reponse", libelle: "Sans réponse" },
];

/**
 * Copie détaillée d'un élève sur une épreuve blanche (28/12/2026) : chaque
 * question avec la réponse cochée, la bonne réponse et le verdict. Lecture
 * seule ; la correction manuelle reste dans l'onglet Correction.
 *
 * Mêmes droits que la lecture des bilans : l'équipe Prépa voit tout, le
 * coordinateur ses cohortes, le professeur ses cohortes dans sa matière.
 */
export default async function CopieDetailleePage({
  params,
  searchParams,
}: {
  params: Promise<{ passageId: string }>;
  searchParams: Promise<{ filtre?: string | string[] }>;
}) {
  const portee = await exigerLectureBilans();
  const { passageId } = await params;
  const filtre = lireFiltre((await searchParams).filtre);

  const copie = await chargerCopieDetaillee(passageId);
  if (!copie) notFound();
  if (!cohorteAutorisee(portee, copie.eleve.cohorteId)) notFound();
  if (!matiereAutorisee(portee, copie.epreuve.matiere)) notFound();

  const { passage, eleve, epreuve, questions, photos } = copie;
  const compte = (v: VerdictLecture) => questions.filter((q) => q.verdict === v).length;
  const affichees = questions.filter((q) => garderSelonFiltre(q.verdict, filtre));
  const prepa = portee.cohortes === null;
  const retour = prepa
    ? { href: `/admin/prepa/sessions/${epreuve.sessionId}/copies`, libelle: `← ${epreuve.session}` }
    : eleve.cohorteId
      ? { href: `/admin/prepa/${eleve.cohorteId}/resultats`, libelle: "← Résultats de la cohorte" }
      : { href: "/admin/prepa", libelle: "← Mes cohortes" };

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href={retour.href} className="hover:underline">
          {retour.libelle}
        </Link>
      </p>
      <h1 className="mb-1 text-3xl font-black">
        {eleve.prenom} {eleve.nom}
      </h1>
      <p className="mb-6 text-[1.05rem] font-bold text-encre">{epreuve.libelle}</p>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Case valeur={passage.noteSur20 === null ? "—" : `${passage.noteSur20.toLocaleString("fr-FR")}/20`} libelle="note" />
        <Case valeur={`${compte("juste")} / ${compte("faux")} / ${compte("sans_reponse")}`} libelle="justes / fausses / sans réponse" />
        <Case valeur={passage.tempsPasseMinutes === null ? "—" : `${passage.tempsPasseMinutes} min`} libelle="temps passé" />
        <Case valeur={heure(passage.remise)} libelle={`remise (début ${heure(passage.debut)})`} />
      </div>

      {passage.statut === "en_cours" && (
        <p className="mb-6 rounded-[14px] bg-soleil/15 p-3 text-sm font-bold text-encre">
          Copie en cours : l&apos;élève compose encore, ce que tu vois peut changer.
        </p>
      )}
      {compte("a_corriger") > 0 && (
        <p className="mb-6 rounded-[14px] bg-soleil/15 p-3 text-sm text-encre">
          {compte("a_corriger")} réponse(s) attendent une correction manuelle (onglet Correction).
        </p>
      )}

      {photos.length > 0 && (
        <section className="mb-6 rounded-carte border border-ligne p-5">
          <h2 className="mb-3 font-extrabold text-encre">Copie manuscrite ({photos.length} photo{photos.length > 1 ? "s" : ""})</h2>
          <div className="flex flex-wrap gap-3">
            {photos.map((ph, i) =>
              ph.url ? (
                <a key={ph.id} href={ph.url} target="_blank" rel="noreferrer" className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={ph.url} alt={`Page ${i + 1}`} className="h-40 rounded-[10px] border border-ligne object-cover" />
                </a>
              ) : null,
            )}
          </div>
        </section>
      )}

      <nav aria-label="Filtre" className="mb-5 flex flex-wrap gap-1.5 text-sm font-bold">
        {FILTRES.map((f) => (
          <Link
            key={f.cle}
            href={f.cle === "toutes" ? `?` : `?filtre=${f.cle}`}
            className={`rounded-full px-3.5 py-1.5 no-underline ${
              filtre === f.cle ? "bg-encre text-white" : "text-encre hover:bg-fond-doux"
            }`}
          >
            {f.libelle}
            {f.cle !== "toutes" && (
              <span className="ml-1 tabular-nums opacity-70">
                {f.cle === "fautes" ? compte("faux") : compte("sans_reponse")}
              </span>
            )}
          </Link>
        ))}
      </nav>

      {affichees.length === 0 ? (
        <p className="rounded-carte border border-dashed border-ligne p-8 text-center">
          Aucune question dans ce filtre.
        </p>
      ) : (
        <ol className="space-y-3">
          {affichees.map((q, i) => {
            const v = VERDICTS[q.verdict];
            const nouveauBloc =
              q.enonceCommun && (i === 0 || affichees[i - 1].blocId !== q.blocId);
            return (
              <li key={q.id}>
                {nouveauBloc && (
                  <p className="mb-2 rounded-[14px] bg-fond-doux p-4 text-[0.92rem] whitespace-pre-line">
                    {formaterMath(q.enonceCommun!)}
                  </p>
                )}
                <article className={`rounded-carte border border-ligne border-l-4 ${v.bord} p-4`}>
                  <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
                    <p className="font-bold text-encre whitespace-pre-line">
                      <span className="mr-1.5 tabular-nums opacity-60">{q.numero}.</span>
                      {formaterMath(q.enonce)}
                    </p>
                    <span className="flex items-center gap-2 text-[0.78rem] font-bold whitespace-nowrap">
                      {q.points !== null && <span className="tabular-nums opacity-70">{q.points.toLocaleString("fr-FR")} pt</span>}
                      <span className={`rounded-full px-2.5 py-0.5 ${v.classe}`}>{v.libelle}</span>
                    </span>
                  </div>

                  {q.figureUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={q.figureUrl} alt="" className="mb-3 max-h-64 rounded-[10px] border border-ligne" />
                  )}

                  {q.propositions.length > 0 ? (
                    <ul className="space-y-1 text-[0.92rem]">
                      {q.propositions.map((p) => (
                        <li
                          key={p.lettre}
                          className={`flex gap-2 rounded-[10px] px-3 py-1.5 ${
                            p.estCorrecte ? "bg-positif/10" : p.cochee ? "bg-negatif/10" : ""
                          }`}
                        >
                          <span className="w-5 shrink-0 font-extrabold">{p.lettre}</span>
                          <span className="flex-1">{formaterMath(p.texte)}</span>
                          <span className="shrink-0 text-[0.78rem] font-bold">
                            {p.cochee && (p.estCorrecte ? "✓ cochée" : "✗ cochée")}
                            {!p.cochee && p.estCorrecte && <span className="text-positif">bonne réponse</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-[10px] bg-fond-doux p-3 text-[0.92rem] whitespace-pre-line">
                      {q.texte ?? <span className="opacity-60">Pas de réponse rédigée.</span>}
                    </p>
                  )}

                  {q.annotation && (
                    <p className="mt-2 text-[0.85rem]">
                      <strong>Annotation du correcteur :</strong> {q.annotation}
                    </p>
                  )}
                  {q.correction && q.verdict !== "juste" && (
                    <details className="mt-2 text-[0.85rem]">
                      <summary className="cursor-pointer font-bold text-primaire">Correction</summary>
                      <p className="mt-1 whitespace-pre-line">{formaterMath(q.correction)}</p>
                    </details>
                  )}
                </article>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}

function Case({ valeur, libelle }: { valeur: string; libelle: string }) {
  return (
    <div className="rounded-carte border border-ligne p-4">
      <p className="text-xl font-black text-encre tabular-nums">{valeur}</p>
      <p className="text-[0.85rem]">{libelle}</p>
    </div>
  );
}
