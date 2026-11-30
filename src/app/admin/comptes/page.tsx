import Link from "next/link";
import { exigerComptes } from "@/lib/admin";
import { cohortesActives, listerEquipe, matieresEnseignees } from "@/lib/comptes-equipe";
import { DROITS, libelleRole, ROLES_EQUIPE, rolesAttribuables } from "@/lib/equipe";
import { inviterMembre } from "./actions";
import { FormulaireMembre } from "./formulaire-membre";

export const dynamic = "force-dynamic";

/**
 * Comptes de l'équipe (réorganisation du back-office, étape 2) : qui a accès
 * au back-office, avec quel rôle, sur quelles cohortes et quelle matière.
 */
export default async function Comptes() {
  const { role } = await exigerComptes();
  const [equipe, cohortes, matieres] = await Promise.all([
    listerEquipe(),
    cohortesActives(),
    matieresEnseignees(),
  ]);

  return (
    <>
      <h1 className="mb-2 text-3xl font-black">Comptes de l&apos;équipe</h1>
      <p className="mb-8 max-w-[70ch]">
        Les personnes qui ont accès au back-office. Un professeur agit sur sa
        matière dans ses cohortes ; un coordinateur sur ses cohortes ; un jury
        d&apos;oral note les oraux de ses cohortes.
      </p>

      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <section>
          <ul className="divide-y divide-ligne rounded-carte border border-ligne">
            {equipe.map((m) => {
              const cohortesDuMembre = [...new Set(m.affectations.map((a) => a.cohorte))];
              const matieresDuMembre = [...new Set(m.affectations.map((a) => a.matiere).filter(Boolean))];
              return (
                <li key={m.id}>
                  <Link
                    href={`/admin/comptes/${m.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 no-underline hover:bg-fond-doux/60"
                  >
                    <span className="min-w-[14rem]">
                      <span className="block font-bold text-encre">{`${m.prenom} ${m.nom}`}</span>
                      <span className="block text-[0.8rem] opacity-70">{m.email}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2 text-[0.8rem]">
                      <span className="rounded-full bg-primaire/10 px-2.5 py-0.5 font-bold text-primaire-fonce">
                        {libelleRole(m.role)}
                      </span>
                      {matieresDuMembre.length > 0 && (
                        <span className="rounded-full bg-fond-doux px-2.5 py-0.5 font-bold">
                          {matieresDuMembre.join(", ")}
                        </span>
                      )}
                      {cohortesDuMembre.length > 0 && <span className="opacity-70">{cohortesDuMembre.join(", ")}</span>}
                      {m.suspendu && (
                        <span className="rounded-full bg-negatif/10 px-2.5 py-0.5 font-bold text-negatif">accès retiré</span>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>

          <h2 className="mt-10 mb-3 text-lg font-extrabold">Qui peut faire quoi</h2>
          <div className="overflow-x-auto rounded-carte border border-ligne">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-fond-doux">
                <tr>
                  <th className="p-3">Action</th>
                  {ROLES_EQUIPE.map((r) => (
                    <th key={r.role} className="p-3 text-center">{r.libelle}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DROITS.map((d) => (
                  <tr key={d.action} className="border-t border-ligne">
                    <td className="p-3 font-bold">{d.action}</td>
                    {ROLES_EQUIPE.map((r) => (
                      <td key={r.role} className="p-3 text-center">
                        {d.roles[r.role] ?? <span className="opacity-30">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="rounded-carte border border-ligne p-5 lg:self-start">
          <h2 className="mb-1 text-lg font-extrabold">Inviter une personne</h2>
          <p className="mb-4 text-[0.85rem] opacity-75">
            Elle reçoit un email pour choisir son mot de passe.
          </p>
          <FormulaireMembre
            action={inviterMembre}
            roles={rolesAttribuables(role)}
            cohortes={cohortes}
            matieres={matieres}
          />
        </aside>
      </div>
    </>
  );
}
