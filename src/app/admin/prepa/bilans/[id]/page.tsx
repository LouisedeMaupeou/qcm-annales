import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerLectureBilans } from "@/lib/admin";
import { exigerEleve } from "@/lib/portee-eleves";
import { createAdminClient } from "@/lib/supabase/admin";
import { assemblerBilan } from "@/lib/bilans-generation";
import { BilanV10 } from "@/components/bilan-v10";
import { FormulaireBilan } from "./formulaire";

export const dynamic = "force-dynamic";

/** §5.4 : relecture d'un bilan — les chiffres sont calculés, les textes édités. */
export default async function FicheBilan({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const portee = await exigerLectureBilans();
  const { id } = await params;
  // Le professeur lit les bilans de ses élèves ; il ne les retouche pas.
  const lectureSeule = portee.role === "professeur";

  const admin = createAdminClient();
  const { data: ligne } = await admin
    .from("bilans")
    .select("id, session_cb_id, user_id, log_envoi")
    .eq("id", id)
    .maybeSingle();
  if (!ligne) notFound();
  await exigerEleve(portee, ligne.user_id as string);

  const bilan = await assemblerBilan(
    ligne.session_cb_id as string,
    ligne.user_id as string,
  );
  if (!bilan) notFound();

  const { data: journal } = await admin
    .from("bilan_journal")
    .select("champ, le, users(prenom, nom)")
    .eq("bilan_id", id)
    .order("le", { ascending: false })
    .limit(10);

  return (
    <>
      <p className="mb-2 text-sm">
        {portee.cohortes === null ? (
          <Link
            href={`/admin/prepa/sessions/${ligne.session_cb_id}/bilans`}
            className="hover:underline"
          >
            ← Bilans de la session
          </Link>
        ) : (
          <Link href="/admin/prepa" className="hover:underline">
            ← Mes cohortes
          </Link>
        )}
      </p>

      {lectureSeule ? (
        <h1 className="mb-2 text-3xl font-black">{`Bilan de ${bilan.eleve.prenom} ${bilan.eleve.nom}`}</h1>
      ) : (
        <FormulaireBilan bilanId={id} bilan={bilan} />
      )}

      <section className="mt-10">
        <h2 className="mb-3 text-sm font-extrabold tracking-[.08em] text-primaire-fonce uppercase">
          Aperçu du bilan tel qu&apos;il partira
        </h2>
        <div className="rounded-carte border border-ligne p-6">
          <BilanV10 bilan={bilan} />
        </div>
      </section>

      {Array.isArray(ligne.log_envoi) && ligne.log_envoi.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-sm font-extrabold tracking-[.08em] text-primaire-fonce uppercase">
            Envois
          </h2>
          <ul className="space-y-1 text-sm">
            {(ligne.log_envoi as { destinataire: string; le: string; ok: boolean; erreur?: string }[])
              .slice()
              .reverse()
              .map((e, i) => (
                <li key={i}>
                  <span className="font-mono opacity-60">
                    {new Date(e.le).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" })}
                  </span>
                  {` — ${e.destinataire} : `}
                  <span className={e.ok ? "font-bold text-positif" : "font-bold text-negatif"}>
                    {e.ok ? "envoyé" : `échec${e.erreur ? ` (${e.erreur})` : ""}`}
                  </span>
                </li>
              ))}
          </ul>
        </section>
      )}

      {journal && journal.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-sm font-extrabold tracking-[.08em] text-primaire-fonce uppercase">
            Journal des modifications
          </h2>
          <ul className="space-y-1 text-sm">
            {journal.map((j, i) => {
              const auteur = j.users as unknown as { prenom: string; nom: string } | null;
              return (
                <li key={i}>
                  <span className="font-mono opacity-60">
                    {new Date(j.le as string).toLocaleString("fr-FR", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </span>{" "}
                  — {j.champ as string}
                  {auteur && ` par ${auteur.prenom} ${auteur.nom}`}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
