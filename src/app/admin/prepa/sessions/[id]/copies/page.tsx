import Link from "next/link";
import { exigerPrepa } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { matiereAffichee } from "@/lib/epreuves-cb";

export const dynamic = "force-dynamic";

const virgule = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

/**
 * Onglet « Copies et correction » d'une session (réorganisation, étape 4) :
 * un tableau élèves × épreuves avec la note de chaque copie, ce qui est en
 * cours, ce qui attend une correction et ce qui n'a pas été composé.
 */
export default async function CopiesDeLaSession({ params }: { params: Promise<{ id: string }> }) {
  await exigerPrepa();
  const { id } = await params;
  const admin = createAdminClient();

  const { data: epreuvesBrutes } = await admin
    .from("epreuves_cb")
    .select("id, matiere, statut, concours(nom), epreuve_cb_cohortes(cohorte_id)")
    .eq("session_cb_id", id)
    .order("epreuve_id_externe");
  const epreuves = (epreuvesBrutes ?? []).map((e) => ({
    id: e.id as string,
    libelle: `${(e.concours as unknown as { nom: string } | null)?.nom ?? ""} ${matiereAffichee(e.matiere as string)}`.trim(),
    publiee: e.statut === "publiee",
    cohortes: ((e.epreuve_cb_cohortes ?? []) as { cohorte_id: string }[]).map((c) => c.cohorte_id),
  }));
  const cohorteIds = [...new Set(epreuves.flatMap((e) => e.cohortes))];
  const ids = epreuves.map((e) => e.id);

  const [{ data: eleves }, { data: passages }, { data: aCorriger }] = await Promise.all([
    cohorteIds.length
      ? admin.from("users").select("id, prenom, nom, cohorte_id").in("cohorte_id", cohorteIds).order("nom").order("prenom")
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ids.length
      ? admin.from("passages").select("id, epreuve_cb_id, user_id, statut, note_sur_20").in("epreuve_cb_id", ids)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ids.length
      ? admin.from("passage_reponses").select("passage_id, passages!inner(epreuve_cb_id)").eq("statut", "a_corriger").is("points", null).in("passages.epreuve_cb_id", ids)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
  ]);

  const copie = new Map((passages ?? []).map((p) => [`${p.user_id}|${p.epreuve_cb_id}`, p]));
  const enAttente = new Set((aCorriger ?? []).map((r) => r.passage_id as string));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold">Copies et correction</h2>
        <Link
          href="/admin/prepa/correction"
          className={`rounded-full px-5 py-2 text-sm font-bold no-underline ${
            enAttente.size > 0 ? "bg-primaire text-white" : "border-2 border-ligne text-encre"
          }`}
        >
          {enAttente.size > 0
            ? `Corriger les ${enAttente.size} copie${enAttente.size > 1 ? "s" : ""} en attente`
            : "File de correction : rien en attente"}
        </Link>
      </div>
      <p className="mb-5 text-sm opacity-80">
        Note sur 20 de chaque copie corrigée ; « à corriger » attend une note à la main ; une case vide :
        pas encore composé (ou élève non convoqué à cette épreuve, en gris). Clique sur une note pour
        ouvrir la copie détaillée.
      </p>

      {epreuves.length === 0 || (eleves ?? []).length === 0 ? (
        <p className="rounded-carte border border-dashed border-ligne p-6">Aucune copie attendue pour l&apos;instant.</p>
      ) : (
        <div className="overflow-x-auto rounded-carte border border-ligne">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-fond-doux">
              <tr>
                <th className="p-3">Élève</th>
                {epreuves.map((e) => (
                  <th key={e.id} className="p-3 text-center font-bold">
                    {e.libelle}
                    {!e.publiee && <span className="block text-[0.7rem] font-normal opacity-70">brouillon</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(eleves ?? []).map((u) => (
                <tr key={u.id as string} className="border-t border-ligne">
                  <td className="p-3 font-bold whitespace-nowrap">{`${u.prenom as string} ${u.nom as string}`}</td>
                  {epreuves.map((e) => {
                    if (!e.cohortes.includes(u.cohorte_id as string)) {
                      return <td key={e.id} className="bg-fond-doux/50 p-3" />;
                    }
                    const p = copie.get(`${u.id}|${e.id}`);
                    let contenu: React.ReactNode = <span className="opacity-40">—</span>;
                    if (p?.statut === "en_cours") contenu = <span className="opacity-70">en cours</span>;
                    else if (p && enAttente.has(p.id as string)) contenu = <span className="font-bold text-negatif">à corriger</span>;
                    else if (p && p.note_sur_20 !== null) contenu = <strong className="tabular-nums">{virgule(Number(p.note_sur_20))}</strong>;
                    else if (p) contenu = <span className="opacity-70">remise</span>;
                    return (
                      <td key={e.id} className="p-3 text-center">
                        {p ? (
                          <Link
                            href={`/admin/prepa/copies/${p.id as string}`}
                            title="Voir la copie détaillée"
                            className="rounded-[8px] px-2 py-1 text-encre no-underline hover:bg-primaire/10 hover:underline"
                          >
                            {contenu}
                          </Link>
                        ) : (
                          contenu
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
