import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerSujets } from "@/lib/admin";
import { libelleEpreuveImportee } from "@/lib/epreuves-cb";
import { chargerQuestionSujet, questionAutorisee } from "@/lib/sujets-cb";
import { FormulaireSujet } from "./formulaire";
import { matiereAffichee } from "@/lib/epreuves-cb";

export const dynamic = "force-dynamic";

/**
 * Fiche d'une question de concours blanc (espace Sujets) : tous ses champs,
 * l'aperçu élève à côté, les épreuves qui l'utilisent et son historique.
 */
export default async function QuestionDuSujet({ params }: { params: Promise<{ id: string }> }) {
  const portee = await exigerSujets();
  const { id } = await params;
  const q = await chargerQuestionSujet(id);
  if (!q || !questionAutorisee(portee, q)) notFound();

  const retour = q.epreuveIdExterne
    ? `/admin/sujets/${encodeURIComponent(q.epreuveIdExterne)}`
    : "/admin/sujets";
  const copies = q.epreuves.reduce((s, e) => s + e.copiesRemises, 0);

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3 text-sm">
        <Link href={retour} className="hover:underline">
          {`← ${q.epreuveIdExterne ? (libelleEpreuveImportee(q.epreuveIdExterne) ?? q.epreuveIdExterne) : "Sujets"}`}
        </Link>
        <span className="flex gap-2">
          {q.precedente && (
            <Link href={`/admin/sujets/question/${q.precedente}`} className="rounded-full bg-fond-doux px-3.5 py-1.5 font-bold text-encre no-underline">
              ← Précédente
            </Link>
          )}
          {q.suivante && (
            <Link href={`/admin/sujets/question/${q.suivante}`} className="rounded-full bg-fond-doux px-3.5 py-1.5 font-bold text-encre no-underline">
              Suivante →
            </Link>
          )}
        </span>
      </div>

      <h1 className="mb-1 text-3xl font-black">{`Question ${q.ordre ?? ""}`.trim()}</h1>
      <p className="mb-6 text-sm opacity-80">
        {q.type === "choix_unique"
          ? "Choix unique"
          : q.type === "choix_multiple"
            ? "Choix multiple"
            : q.type === "vrai_faux"
              ? "Vrai / faux"
              : "Réponse rédigée"}
        {q.epreuves.length > 0
          ? ` · utilisée dans ${q.epreuves.map((e) => `${e.session} (${matiereAffichee(e.matiere)})`).join(", ")}`
          : " · utilisée dans aucune session"}
        {` · ${copies} copie${copies > 1 ? "s" : ""} remise${copies > 1 ? "s" : ""}`}
      </p>

      <FormulaireSujet question={q} copiesRemises={copies} />

      <section className="mt-10">
        <h2 className="mb-3 text-lg font-extrabold">Historique</h2>
        {q.historique.length === 0 ? (
          <p className="text-sm opacity-70">Aucune modification depuis l&apos;import.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {q.historique.map((h, n) => (
              <li key={n} className="rounded-carte border border-ligne p-3">
                <p className="font-bold text-encre">
                  {`${h.champ} — ${new Date(h.le).toLocaleString("fr-FR", {
                    timeZone: "Europe/Paris",
                    dateStyle: "short",
                    timeStyle: "short",
                  })}${h.auteur ? ` par ${h.auteur}` : ""}`}
                  {h.copiesRecorrigees !== null &&
                    ` · ${h.copiesRecorrigees} copie${h.copiesRecorrigees > 1 ? "s" : ""} recorrigée${h.copiesRecorrigees > 1 ? "s" : ""}`}
                </p>
                <details className="mt-1">
                  <summary className="cursor-pointer opacity-70">Avant / après</summary>
                  <div className="mt-2 grid gap-3 md:grid-cols-2">
                    <p className="whitespace-pre-line rounded-[10px] bg-negatif/5 p-2.5">{h.avant ?? "(vide)"}</p>
                    <p className="whitespace-pre-line rounded-[10px] bg-positif/5 p-2.5">{h.apres ?? "(vide)"}</p>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
