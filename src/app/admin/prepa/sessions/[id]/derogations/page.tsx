import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerSuivi } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { accorderNouvelleTentative, retirerDerogation } from "./actions";
import { BoutonConfirme, FormulaireDerogation } from "./formulaire";

export const dynamic = "force-dynamic";

const date = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" })
    : null;

/**
 * Dérogations d'une session (retour de test de Noël 2026) : tiers-temps,
 * fenêtre propre, réponses comptées, nouvelle tentative — élève par élève.
 */
export default async function Derogations({ params }: { params: Promise<{ id: string }> }) {
  const portee = await exigerSuivi();
  const { id } = await params;
  const admin = createAdminClient();

  const [{ data: session }, { data: epreuvesBrutes }] = await Promise.all([
    admin.from("sessions_cb").select("id, nom").eq("id", id).maybeSingle(),
    admin
      .from("epreuves_cb")
      .select("id, matiere, duree_minutes, fenetre_debut, fenetre_fin, regles, statut, concours(nom), epreuve_cb_cohortes(cohorte_id)")
      .eq("session_cb_id", id)
      .order("created_at"),
  ]);
  if (!session) notFound();

  const epreuves = (epreuvesBrutes ?? []).map((e) => ({
    id: e.id as string,
    libelle: `${(e.concours as unknown as { nom: string } | null)?.nom ?? "—"} — ${e.matiere as string}`,
    duree: Number(e.duree_minutes),
    fenetreDebut: e.fenetre_debut as string | null,
    fenetreFin: e.fenetre_fin as string | null,
    reponsesMaximum: ((e.regles ?? {}) as Record<string, unknown>).reponses_maximum as number | undefined,
    cohortes: ((e.epreuve_cb_cohortes ?? []) as { cohorte_id: string }[]).map((c) => c.cohorte_id),
  }));
  const parEpreuve = new Map(epreuves.map((e) => [e.id, e]));
  // Le coordinateur ne voit que ses cohortes.
  const cohorteIds = [...new Set(epreuves.flatMap((e) => e.cohortes))].filter(
    (c) => portee.cohortes === null || portee.cohortes.includes(c),
  );
  const ids = epreuves.map((e) => e.id);

  const [{ data: eleves }, { data: derogations }, { data: copies }] = await Promise.all([
    cohorteIds.length
      ? admin.from("users").select("id, prenom, nom").in("cohorte_id", cohorteIds).order("nom")
      : Promise.resolve({ data: [] as { id: string; prenom: string; nom: string }[] }),
    ids.length
      ? admin.from("derogations_cb").select("*").in("epreuve_cb_id", ids).order("created_at")
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ids.length
      ? admin.from("passages").select("user_id, epreuve_cb_id, statut, remis_at").in("epreuve_cb_id", ids)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
  ]);
  const nomEleve = new Map(
    (eleves ?? []).map((u) => [u.id as string, `${u.prenom as string} ${u.nom as string}`]),
  );
  const derogationsVisibles = (derogations ?? []).filter((d) => nomEleve.has(d.user_id as string));
  const copiesRemises = (copies ?? []).filter(
    (c) => c.statut !== "en_cours" && nomEleve.has(c.user_id as string),
  );

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href={portee.cohortes === null ? `/admin/prepa/sessions/${id}` : "/admin/prepa"} className="hover:underline">
          ← {session.nom as string}
        </Link>
      </p>
      <h1 className="mb-2 text-3xl font-black">Dérogations</h1>
      <p className="mb-8 max-w-[75ch]">
        Pour un élève : un tiers-temps (durée × 4/3, épreuve par épreuve), une fenêtre de
        passage à lui, un nombre de réponses comptées réduit (sa note se calcule sur ce
        nombre de questions), ou une nouvelle tentative. Ce que la dérogation laisse vide
        reste la règle de l&apos;épreuve. Les copies déjà remises sont recorrigées.
      </p>

      <section className="mb-10 rounded-carte border border-ligne p-5">
        <h2 className="mb-4 text-lg font-extrabold text-encre">Accorder une dérogation</h2>
        <FormulaireDerogation
          sessionId={id}
          eleves={(eleves ?? []).map((u) => ({ id: u.id as string, nom: nomEleve.get(u.id as string)! }))}
          epreuves={epreuves.map((e) => ({ id: e.id, libelle: `${e.libelle} (${e.duree} min)` }))}
        />
      </section>

      <section className="mb-10">
        <h2 className="mb-3 text-lg font-extrabold text-encre">Dérogations accordées</h2>
        {derogationsVisibles.length === 0 ? (
          <p className="rounded-carte border border-dashed border-ligne p-6 text-center text-sm">
            Aucune dérogation dans cette session.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[0.75rem] uppercase opacity-70">
                  <th className="p-2">Élève</th>
                  <th className="p-2">Épreuve</th>
                  <th className="p-2">Durée</th>
                  <th className="p-2">Fenêtre</th>
                  <th className="p-2">Réponses comptées</th>
                  <th className="p-2">Tentatives</th>
                  <th className="p-2">Commentaire</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {derogationsVisibles.map((d) => {
                  const e = parEpreuve.get(d.epreuve_cb_id as string);
                  return (
                    <tr key={d.id as string} className="border-t border-ligne align-top">
                      <td className="p-2 font-bold">{nomEleve.get(d.user_id as string) ?? "—"}</td>
                      <td className="p-2">{e?.libelle ?? "—"}</td>
                      <td className="p-2 tabular-nums">
                        {d.duree_minutes ? `${d.duree_minutes} min (au lieu de ${e?.duree})` : "—"}
                      </td>
                      <td className="p-2">
                        {d.fenetre_debut || d.fenetre_fin
                          ? `${date(d.fenetre_debut as string | null) ?? date(e?.fenetreDebut ?? null) ?? "…"} → ${date(d.fenetre_fin as string | null) ?? date(e?.fenetreFin ?? null) ?? "…"}`
                          : "—"}
                      </td>
                      <td className="p-2 tabular-nums">
                        {d.reponses_maximum
                          ? `${d.reponses_maximum}${e?.reponsesMaximum ? ` (au lieu de ${e.reponsesMaximum})` : ""}`
                          : "—"}
                      </td>
                      <td className="p-2 tabular-nums">{Number(d.tentatives_accordees) || "—"}</td>
                      <td className="p-2">{(d.commentaire as string | null) ?? ""}</td>
                      <td className="p-2">
                        <form action={retirerDerogation}>
                          <input type="hidden" name="sessionId" value={id} />
                          <input type="hidden" name="derogationId" value={d.id as string} />
                          <BoutonConfirme
                            libelle="Retirer"
                            question="Retirer cette dérogation ? Les règles de l'épreuve s'appliqueront de nouveau, et ses copies remises seront recorrigées."
                          />
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-1 text-lg font-extrabold text-encre">Nouvelle tentative</h2>
        <p className="mb-3 max-w-[75ch] text-sm">
          Pour un incident (coupure, mauvaise épreuve ouverte…) : la copie remise est
          effacée, réponses et photos comprises, et l&apos;élève recompose dans la fenêtre
          de l&apos;épreuve ou la sienne. La note précédente disparaît.
        </p>
        {copiesRemises.length === 0 ? (
          <p className="rounded-carte border border-dashed border-ligne p-6 text-center text-sm">
            Aucune copie remise dans cette session.
          </p>
        ) : (
          <ul className="divide-y divide-ligne rounded-carte border border-ligne">
            {copiesRemises
              .sort((a, b) =>
                (nomEleve.get(a.user_id as string) ?? "").localeCompare(nomEleve.get(b.user_id as string) ?? "", "fr"),
              )
              .map((c) => (
                <li
                  key={`${c.user_id}-${c.epreuve_cb_id}`}
                  className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm"
                >
                  <span>
                    <strong>{nomEleve.get(c.user_id as string) ?? "—"}</strong> ·{" "}
                    {parEpreuve.get(c.epreuve_cb_id as string)?.libelle ?? "—"}
                    {c.remis_at ? ` · remise le ${date(c.remis_at as string)}` : ""}
                  </span>
                  <form action={accorderNouvelleTentative}>
                    <input type="hidden" name="sessionId" value={id} />
                    <input type="hidden" name="userId" value={c.user_id as string} />
                    <input type="hidden" name="epreuveId" value={c.epreuve_cb_id as string} />
                    <BoutonConfirme
                      libelle="Nouvelle tentative"
                      question={`Effacer la copie de ${nomEleve.get(c.user_id as string) ?? "cet élève"} (réponses, photos et note) pour qu'il recompose ? C'est définitif.`}
                    />
                  </form>
                </li>
              ))}
          </ul>
        )}
      </section>
      <p className="mt-6 text-[0.8rem] opacity-60">
        Les heures sont celles de Paris.
      </p>
    </>
  );
}
