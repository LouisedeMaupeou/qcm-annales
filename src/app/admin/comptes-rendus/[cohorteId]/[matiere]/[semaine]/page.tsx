import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerComptesRendus } from "@/lib/admin";
import { decalerSemaine, libelleSemaine, lundiDe } from "@/lib/compte-rendu";
import { chargerCompteRendu, couplesEcrivables, peutEcrire } from "@/lib/comptes-rendus";
import { cohorteAutorisee, matiereAutorisee } from "@/lib/equipe";
import { FormulaireCompteRendu } from "../../../formulaire-compte-rendu";

export const dynamic = "force-dynamic";

export default async function CompteRendu({
  params,
}: {
  params: Promise<{ cohorteId: string; matiere: string; semaine: string }>;
}) {
  const portee = await exigerComptesRendus();
  const { cohorteId, matiere: brute, semaine: semaineBrute } = await params;
  const matiere = decodeURIComponent(brute);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(semaineBrute)) notFound();
  const semaine = lundiDe(semaineBrute);

  // Le professeur ne lit que ses classes ; le coordinateur, ses cohortes.
  if (!cohorteAutorisee(portee, cohorteId) || !matiereAutorisee(portee, matiere)) notFound();

  const couples = await couplesEcrivables(portee);
  const ecriture = peutEcrire(portee, couples, cohorteId, matiere);
  const donnees = await chargerCompteRendu(cohorteId, matiere, semaine, decalerSemaine(semaine, -1));
  if (!donnees) notFound();
  // Un brouillon ne se lit que par qui peut l'écrire.
  if (!ecriture && donnees.rendu?.statut !== "publie") {
    return (
      <>
        <p className="mb-2 text-sm"><Link href="/admin/comptes-rendus" className="hover:underline">← Comptes rendus</Link></p>
        <h1 className="mb-4 text-3xl font-black">{`${matiere} — ${donnees.cohorte.nom}`}</h1>
        <p className="rounded-carte border border-dashed border-ligne p-6">{`Pas encore publié pour la ${libelleSemaine(semaine)}.`}</p>
      </>
    );
  }

  const base = `/admin/comptes-rendus/${cohorteId}/${encodeURIComponent(matiere)}`;
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3 text-sm">
        <Link href="/admin/comptes-rendus" className="hover:underline">← Comptes rendus</Link>
        <span className="flex gap-2">
          <Link href={`${base}/${decalerSemaine(semaine, -1)}`} className="rounded-full bg-fond-doux px-3 py-1 font-bold text-encre no-underline">← Semaine précédente</Link>
          <Link href={`${base}/${decalerSemaine(semaine, 1)}`} className="rounded-full bg-fond-doux px-3 py-1 font-bold text-encre no-underline">Semaine suivante →</Link>
        </span>
      </div>
      <h1 className="mb-1 text-3xl font-black">{`${matiere} — ${donnees.cohorte.nom}`}</h1>
      <p className="mb-6 text-sm opacity-80">
        {libelleSemaine(semaine)}
        {donnees.rendu
          ? ` · ${donnees.rendu.statut === "publie" ? "publié" : "brouillon"}${donnees.rendu.auteur ? ` par ${donnees.rendu.auteur}` : ""}`
          : " · pas encore rempli"}
        {!ecriture && " · lecture seule"}
      </p>
      <FormulaireCompteRendu
        key={`${cohorteId}-${matiere}-${semaine}`}
        cohorteId={cohorteId}
        matiere={matiere}
        semaine={semaine}
        rendu={donnees.rendu}
        eleves={donnees.eleves}
        lectureSeule={!ecriture}
      />
    </>
  );
}
