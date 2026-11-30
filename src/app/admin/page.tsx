import Link from "next/link";
import { redirect } from "next/navigation";
import { exigerStaff } from "@/lib/admin";
import { chargerAFaire } from "@/lib/a-faire";

export const dynamic = "force-dynamic";

/**
 * Accueil du back-office : le tableau de bord « À faire » (réorganisation,
 * étape 4). Ce qui attend une action, avec un lien vers l'endroit où agir,
 * puis l'avancement de chaque session en cours.
 */
export default async function AdminAccueil() {
  // Chaque rôle arrive là où il travaille.
  const { role } = await exigerStaff();
  if (role === "jury_oral") redirect("/admin/oraux");
  if (role === "professeur" || role === "coordinateur") redirect("/admin/prepa");
  if (role === "contributeur") redirect("/admin/entrainement");

  const { actions, sessions } = await chargerAFaire();

  return (
    <>
      <h1 className="mb-2 text-3xl font-black">À faire</h1>
      <p className="mb-8 max-w-[70ch]">
        Ce qui attend une action dans les concours blancs. Un clic mène à l&apos;endroit où la faire.
      </p>

      {actions.length === 0 ? (
        <p className="mb-10 rounded-carte border border-positif/40 bg-positif/5 p-6 font-bold text-encre">
          Rien en attente : tout est corrigé, relu et envoyé.
        </p>
      ) : (
        <ul className="mb-10 grid gap-3 md:grid-cols-2">
          {actions.map((a) => (
            <li key={a.cle}>
              <Link
                href={a.href}
                className={`flex items-center gap-4 rounded-carte border p-4 no-underline transition hover:border-primaire ${
                  a.urgent ? "border-negatif/40 bg-negatif/5" : "border-ligne"
                }`}
              >
                <span className={`w-14 shrink-0 text-center text-3xl font-black tabular-nums ${a.urgent ? "text-negatif" : "text-encre"}`}>
                  {a.nombre}
                </span>
                <span className="min-w-0">
                  <span className="block font-bold text-encre">{a.libelle}</span>
                  {a.detail && <span className="block truncate text-[0.82rem] opacity-70">{a.detail}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mb-3 text-lg font-extrabold">Sessions en cours</h2>
      {sessions.length === 0 ? (
        <p className="text-sm opacity-70">Aucune session en cours.</p>
      ) : (
        <ul className="space-y-3">
          {sessions.map((s) => (
            <li key={s.id}>
              <Link
                href={`/admin/prepa/sessions/${s.id}`}
                className="block rounded-carte border border-ligne p-4 no-underline transition hover:border-primaire"
              >
                <p className="mb-2 font-bold text-encre">{s.nom}</p>
                <div className="grid gap-3 text-sm sm:grid-cols-3">
                  <Jauge libelle="copies remises" valeur={s.composees} total={s.attendues} />
                  <Jauge libelle="copies corrigées" valeur={s.corrigees} total={s.composees} />
                  <Jauge libelle="bilans envoyés" valeur={s.bilansEnvoyes} total={s.bilans} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Jauge({ libelle, valeur, total }: { libelle: string; valeur: number; total: number }) {
  const part = total > 0 ? Math.min(1, valeur / total) : 0;
  return (
    <div>
      <p className="mb-1">
        <strong className="tabular-nums text-encre">{`${valeur}/${total}`}</strong>
        {` ${libelle}`}
      </p>
      <div className="h-1.5 rounded-full bg-fond-doux">
        <div className="h-1.5 rounded-full bg-primaire" style={{ width: `${part * 100}%` }} />
      </div>
    </div>
  );
}
