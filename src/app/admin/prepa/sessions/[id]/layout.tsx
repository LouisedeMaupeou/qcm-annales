import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerSuivi } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { changerStatutSession } from "../actions";
import { OngletsSession } from "./onglets";

export const dynamic = "force-dynamic";

const STATUTS = [
  { cle: "preparation", libelle: "En préparation" },
  { cle: "ouverte", libelle: "Ouverte" },
  { cle: "correction", libelle: "En correction" },
  { cle: "cloturee", libelle: "Clôturée" },
] as const;

/**
 * Le cadre d'une session : son nom, son statut, et ses onglets — Épreuves,
 * Copies et correction, Dérogations, Bilans, Oraux, Export (réorganisation du
 * back-office, étape 4). Avant, trois liens texte côtoyaient le sélecteur de
 * statut. Le coordinateur, qui n'entre ici que pour les dérogations de ses
 * élèves, n'a ni onglets ni statut.
 */
export default async function CadreSession({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const portee = await exigerSuivi();
  const { id } = await params;
  const { data: session } = await createAdminClient()
    .from("sessions_cb")
    .select("id, nom, statut")
    .eq("id", id)
    .maybeSingle();
  if (!session) notFound();
  const prepa = portee.cohortes === null;

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href={prepa ? "/admin/prepa/sessions" : "/admin/prepa"} className="hover:underline">
          {prepa ? "← Sessions" : "← Mes cohortes"}
        </Link>
      </p>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-black">{session.nom as string}</h1>
        {prepa && (
          <form action={changerStatutSession} className="flex items-center gap-2 text-sm">
            <input type="hidden" name="sessionId" value={id} />
            <label htmlFor="statut" className="font-bold text-encre">
              Statut
            </label>
            <select
              id="statut"
              name="statut"
              defaultValue={session.statut as string}
              className="rounded-[14px] border border-ligne bg-white px-4 py-2"
            >
              {STATUTS.map((s) => (
                <option key={s.cle} value={s.cle}>
                  {s.libelle}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="cursor-pointer rounded-full border-2 border-primaire px-5 py-2 font-extrabold text-primaire transition hover:bg-fond-doux"
            >
              Appliquer
            </button>
          </form>
        )}
      </div>
      {prepa && <OngletsSession sessionId={id} />}
      {children}
    </>
  );
}
