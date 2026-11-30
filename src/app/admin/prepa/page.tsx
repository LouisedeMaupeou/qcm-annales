import Link from "next/link";
import { exigerLectureBilans } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Portee } from "@/lib/equipe";
import { chargerCohortes } from "@/lib/cohortes";
import { FormulaireCohorte } from "./formulaire-cohorte";

export const dynamic = "force-dynamic";

/** §5.1 : CRUD cohortes et vue des rattachés avec statut d'invitation. */
export default async function SectionPrepa() {
  const portee = await exigerLectureBilans();
  if (portee.cohortes !== null) return <MesCohortes portee={portee} />;
  const cohortes = await chargerCohortes();

  const total = cohortes.reduce((s, c) => s + c.nbEleves, 0);
  const enAttente = cohortes.reduce((s, c) => s + c.nbEnAttente, 0);

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-black">Prépa</h1>
        <nav className="flex gap-4 text-sm font-bold">
          <Link href="/admin/prepa/sessions" className="text-primaire hover:underline">
            Sessions de concours blancs
          </Link>
          <Link href="/admin/prepa/correction" className="text-primaire hover:underline">
            Correction manuelle
          </Link>
          <Link href="/admin/prepa/import" className="text-primaire hover:underline">
            Import de questions
          </Link>
          <Link href="/admin/prepa/fiches" className="text-primaire hover:underline">
            Fiches de chapitre
          </Link>
        </nav>
      </div>
      <p className="mb-8 max-w-[70ch]">
        Cohortes de la prépa Parkours. Un élève appartient à une cohorte au
        plus ; rattaché, il garde son compte et son accès à l&apos;entraînement
        libre.
      </p>

      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <Compteur valeur={cohortes.length} libelle="cohortes" />
        <Compteur valeur={total} libelle="élèves rattachés" />
        <Compteur
          valeur={enAttente}
          libelle="invitations en attente"
          alerte={enAttente > 0}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section>
          {cohortes.length === 0 ? (
            <p className="rounded-carte border border-dashed border-ligne p-8 text-center">
              Aucune cohorte. Crée la première pour importer sa liste
              d&apos;élèves.
            </p>
          ) : (
            <ul className="space-y-3">
              {cohortes.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/admin/prepa/${c.id}`}
                    className="block rounded-carte border border-ligne p-5 no-underline transition hover:border-primaire"
                  >
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-encre">{c.nom}</span>
                      {!c.active && (
                        <span className="rounded-full bg-ligne px-2.5 py-0.5 text-[0.75rem] font-bold">
                          archivée
                        </span>
                      )}
                      {c.nbEnAttente > 0 && (
                        <span className="rounded-full bg-soleil/20 px-2.5 py-0.5 text-[0.75rem] font-bold">
                          {c.nbEnAttente} invitation
                          {c.nbEnAttente > 1 ? "s" : ""} en attente
                        </span>
                      )}
                    </div>
                    <p className="text-sm">
                      {c.filiere === "commerce" ? "Commerce" : "Ingénieurs"} ·{" "}
                      {c.millesime} ·{" "}
                      <span className="tabular-nums">{c.nbEleves}</span> élève
                      {c.nbEleves > 1 ? "s" : ""}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside>
          <FormulaireCohorte />
        </aside>
      </div>
    </>
  );
}

function Compteur({
  valeur,
  libelle,
  alerte = false,
}: {
  valeur: number;
  libelle: string;
  alerte?: boolean;
}) {
  return (
    <div
      className={`rounded-carte border p-5 ${
        alerte ? "border-soleil bg-soleil/10" : "border-ligne"
      }`}
    >
      <p className="text-3xl font-black text-encre">{valeur}</p>
      <p className="text-[0.95rem]">{libelle}</p>
    </div>
  );
}

/**
 * Coordinateur et professeur : leurs cohortes seulement, avec ce qu'ils y
 * font — lire (ou retoucher et envoyer) les bilans, voir les résultats, et
 * pour le coordinateur la correction manuelle et les dérogations.
 */
async function MesCohortes({ portee }: { portee: Portee }) {
  const cohortes = (await chargerCohortes()).filter((c) => portee.cohortes!.includes(c.id));
  const coordinateur = portee.role === "coordinateur";

  // Sessions où sont convoquées ses cohortes : l'entrée des dérogations.
  const { data: liens } = coordinateur && cohortes.length
    ? await createAdminClient()
        .from("epreuve_cb_cohortes")
        .select("epreuves_cb(session_cb_id, sessions_cb(nom, statut))")
        .in("cohorte_id", cohortes.map((c) => c.id))
    : { data: [] };
  const sessions = new Map<string, string>();
  for (const l of liens ?? []) {
    const e = l.epreuves_cb as unknown as { session_cb_id: string; sessions_cb: { nom: string; statut: string } | null } | null;
    if (e && e.sessions_cb?.statut !== "cloturee") sessions.set(e.session_cb_id, e.sessions_cb?.nom ?? "—");
  }

  return (
    <>
      <h1 className="mb-2 text-3xl font-black">Mes cohortes</h1>
      <p className="mb-8 max-w-[70ch]">
        {portee.role === "professeur"
          ? "Les cohortes où tu enseignes : les bilans de tes élèves et leurs résultats aux concours blancs."
          : "Les cohortes de ton site : bilans à relire et envoyer, résultats, correction manuelle et dérogations."}
      </p>

      {cohortes.length === 0 ? (
        <p className="rounded-carte border border-dashed border-ligne p-8 text-center">
          Aucune cohorte ne t&apos;est encore confiée. La responsable des prépas te les attribue
          depuis la page Comptes.
        </p>
      ) : (
        <ul className="mb-10 space-y-3">
          {cohortes.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-carte border border-ligne p-5">
              <div>
                <p className="font-extrabold text-encre">{c.nom}</p>
                <p className="text-sm">{`${c.filiere === "commerce" ? "Commerce" : "Ingénieurs"} · ${c.nbEleves} élève${c.nbEleves > 1 ? "s" : ""}`}</p>
              </div>
              <nav className="flex flex-wrap gap-2 text-sm">
                <Link href={`/admin/prepa/${c.id}/bilans`} className="rounded-full bg-primaire px-4 py-1.5 font-bold text-white no-underline">
                  Bilans
                </Link>
                <Link href={`/admin/prepa/${c.id}/resultats`} className="rounded-full bg-fond-doux px-4 py-1.5 font-bold text-encre no-underline">
                  Résultats
                </Link>
              </nav>
            </li>
          ))}
        </ul>
      )}

      {coordinateur && (
        <section className="grid gap-4 sm:grid-cols-2">
          <Link href="/admin/prepa/correction" className="block rounded-carte border border-ligne p-5 no-underline hover:border-primaire">
            <p className="font-extrabold text-encre">Correction manuelle</p>
            <p className="text-sm">Les réponses rédigées de tes élèves, à noter.</p>
          </Link>
          <div className="rounded-carte border border-ligne p-5">
            <p className="font-extrabold text-encre">Dérogations</p>
            {sessions.size === 0 ? (
              <p className="text-sm">Aucune session en cours.</p>
            ) : (
              <ul className="mt-1 text-sm">
                {[...sessions.entries()].map(([id, nom]) => (
                  <li key={id}>
                    <Link href={`/admin/prepa/sessions/${id}/derogations`} className="font-bold text-primaire">
                      {nom}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      <p className="mt-8 text-sm">
        <Link href="/admin/prepa/fiches" className="font-bold text-primaire">
          Fiches de chapitre
        </Link>
      </p>
    </>
  );
}
