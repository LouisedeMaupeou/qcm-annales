import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerComptes } from "@/lib/admin";
import { chargerMembre, cohortesActives, matieresEnseignees } from "@/lib/comptes-equipe";
import { libelleRole, rolesAttribuables } from "@/lib/equipe";
import { basculerAcces, modifierMembre, renvoyerInvitation } from "../actions";
import { FormulaireMembre } from "../formulaire-membre";

export const dynamic = "force-dynamic";

const jour = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" })
    : null;

export default async function FicheMembre({ params }: { params: Promise<{ id: string }> }) {
  const { role: par, userId } = await exigerComptes();
  const { id } = await params;
  const [membre, cohortes, matieres] = await Promise.all([
    chargerMembre(id),
    cohortesActives(),
    matieresEnseignees(),
  ]);
  if (!membre) notFound();

  const soiMeme = id === userId;
  const protege = membre.role === "admin" && par !== "admin";

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/comptes" className="hover:underline">
          ← Comptes de l&apos;équipe
        </Link>
      </p>
      <h1 className="mb-1 text-3xl font-black">{`${membre.prenom} ${membre.nom}`}</h1>
      <p className="mb-8 text-sm opacity-80">
        {`${membre.email} · ${libelleRole(membre.role)}`}
        {membre.inviteLe && ` · invitation envoyée le ${jour(membre.inviteLe)}`}
      </p>

      {soiMeme || protege ? (
        <p className="rounded-carte border border-dashed border-ligne p-6">
          {soiMeme
            ? "C'est ton propre compte : un autre administrateur ou la responsable des prépas peut le modifier."
            : "Seul un administrateur modifie un administrateur."}
        </p>
      ) : membre.suspendu ? (
        <div className="rounded-carte border-2 border-negatif bg-negatif/5 p-6">
          <p className="mb-4 font-bold text-negatif">Accès retiré : cette personne ne peut plus se connecter.</p>
          <form action={basculerAcces}>
            <input type="hidden" name="id" value={membre.id} />
            <button type="submit" className="rounded-full bg-primaire px-5 py-2.5 font-extrabold text-white">
              Rétablir l&apos;accès
            </button>
          </form>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,560px)_1fr]">
          <section className="rounded-carte border border-ligne p-5">
            <FormulaireMembre
              action={modifierMembre}
              roles={rolesAttribuables(par)}
              cohortes={cohortes}
              matieres={matieres}
              membre={{
                id: membre.id,
                role: membre.role,
                cohortes: [...new Set(membre.affectations.map((a) => a.cohorteId))],
                matieres: [...new Set(membre.affectations.map((a) => a.matiere).filter((m): m is string => Boolean(m)))],
              }}
            />
          </section>
          <section className="space-y-4">
            <form action={renvoyerInvitation} className="rounded-carte border border-ligne p-5">
              <input type="hidden" name="id" value={membre.id} />
              <p className="mb-3 text-sm">Lien perdu ou expiré : un nouvel email pour choisir le mot de passe.</p>
              <button type="submit" className="rounded-full border-2 border-primaire px-4 py-1.5 text-sm font-bold text-primaire">
                Renvoyer l&apos;invitation
              </button>
            </form>
            <form action={basculerAcces} className="rounded-carte border border-ligne p-5">
              <input type="hidden" name="id" value={membre.id} />
              <p className="mb-3 text-sm">
                La personne ne peut plus se connecter ; ses notes, corrections et modifications gardent son nom.
              </p>
              <button type="submit" className="rounded-full border-2 border-negatif px-4 py-1.5 text-sm font-bold text-negatif">
                Retirer l&apos;accès
              </button>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
