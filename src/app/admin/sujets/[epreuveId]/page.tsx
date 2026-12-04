import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerSujets } from "@/lib/admin";
import { matiereAutorisee } from "@/lib/equipe";
import { libelleEpreuveImportee } from "@/lib/epreuves-cb";
import { chargerEpreuveImportee } from "@/lib/epreuves-importees";
import { Apercu, Liste } from "./vues";
import { matiereAffichee } from "@/lib/epreuves-cb";

export const dynamic = "force-dynamic";

/**
 * Une épreuve de concours blanc, en trois lectures (espace Sujets).
 *
 * - Questions : la liste, pour retrouver une question et l'ouvrir.
 * - Vue élève : le sujet tel qu'il est servi, dossier compris, sans rien
 *   qui trahisse la réponse.
 * - Vue corrigé : bonnes réponses, correction, erreur de chaque mauvaise
 *   proposition, méthode et travail à reprendre — ce que l'élève lira dans sa
 *   copie corrigée et son bilan.
 */

const VUES = [
  { cle: "questions", libelle: "Questions" },
  { cle: "eleve", libelle: "Vue élève" },
  { cle: "corrige", libelle: "Vue corrigé" },
] as const;

type Vue = (typeof VUES)[number]["cle"];

export default async function EpreuveDuSujet({
  params,
  searchParams,
}: {
  params: Promise<{ epreuveId: string }>;
  searchParams: Promise<{ vue?: string }>;
}) {
  const portee = await exigerSujets();

  const { epreuveId } = await params;
  const { vue: vueBrute } = await searchParams;
  const vue = (VUES.find((v) => v.cle === vueBrute)?.cle ?? "questions") as Vue;

  const epreuve = await chargerEpreuveImportee(decodeURIComponent(epreuveId));
  if (!epreuve) notFound();
  const { entete, questions } = epreuve;
  if (!matiereAutorisee(portee, entete.matiere)) notFound();
  const base = `/admin/sujets/${encodeURIComponent(entete.epreuveIdExterne)}`;

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/sujets" className="hover:underline">
          ← Sujets
        </Link>
      </p>

      <h1 className="mb-2 text-3xl font-black">
        {libelleEpreuveImportee(entete.epreuveIdExterne) ??
          `${entete.concours} — ${matiereAffichee(entete.matiere)}`}
      </h1>
      <p className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
        <code className="rounded-full bg-fond-doux px-2.5 py-0.5 font-bold">
          {entete.epreuveIdExterne}
        </code>
        <span className="font-bold text-encre">{entete.total} questions</span>
        {entete.enRelecture > 0 && (
          <span className="font-bold text-negatif">{entete.enRelecture} à vérifier</span>
        )}
      </p>

      <div className="mb-7 flex flex-wrap gap-2 text-sm">
        {VUES.map((v) => (
          <Link
            key={v.cle}
            href={v.cle === "questions" ? base : `${base}?vue=${v.cle}`}
            className={`rounded-full px-4 py-2 font-bold no-underline ${
              vue === v.cle ? "bg-primaire text-white" : "bg-fond-doux text-encre"
            }`}
          >
            {v.libelle}
          </Link>
        ))}
      </div>

      {vue === "questions" ? (
        <Liste questions={questions} />
      ) : (
        <Apercu questions={questions} corrige={vue === "corrige"} />
      )}
    </>
  );
}
