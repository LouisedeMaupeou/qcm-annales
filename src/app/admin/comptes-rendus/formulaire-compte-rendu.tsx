"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CRITERES, NIVEAUX, tendance } from "@/lib/compte-rendu";
import type { EleveDuCompteRendu } from "@/lib/comptes-rendus";
import { enregistrerCompteRendu, type EtatCompteRendu } from "./actions";

const champ = "w-full rounded-[12px] border border-ligne bg-white px-3 py-2 text-sm disabled:bg-fond-doux/50";

const COULEUR: Record<string, string> = {
  tres_bien: "peer-checked:bg-positif peer-checked:text-white",
  bien: "peer-checked:bg-positif/60 peer-checked:text-white",
  fragile: "peer-checked:bg-soleil peer-checked:text-encre",
  insuffisant: "peer-checked:bg-negatif peer-checked:text-white",
};

const FLECHE = { 1: "↗", 0: "→", [-1]: "↘" } as const;

/**
 * Le compte rendu d'une semaine : l'en-tête de la classe, puis une ligne par
 * élève. On laisse vide ce qui n'a rien de notable ; une fiche vide n'est pas
 * gardée. En lecture seule pour qui n'enseigne pas la matière.
 */
export function FormulaireCompteRendu({
  cohorteId,
  matiere,
  semaine,
  rendu,
  eleves,
  lectureSeule,
}: {
  cohorteId: string;
  matiere: string;
  semaine: string;
  rendu: { seances: number | null; chapitres: string; travailDonne: string; remarques: string; statut: string } | null;
  eleves: EleveDuCompteRendu[];
  lectureSeule: boolean;
}) {
  const [etat, action, enCours] = useActionState<EtatCompteRendu, FormData>(enregistrerCompteRendu, {});

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="cohorteId" value={cohorteId} />
      <input type="hidden" name="matiere" value={matiere} />
      <input type="hidden" name="semaine" value={semaine} />

      <fieldset disabled={lectureSeule} className="space-y-6">
        <section className="grid gap-4 rounded-carte border border-ligne p-5 md:grid-cols-[8rem_1fr]">
          <label className="text-sm">
            <span className="font-bold">Séances faites</span>
            <input name="seances" type="number" min={0} max={30} defaultValue={rendu?.seances ?? ""} className={`${champ} mt-1`} />
          </label>
          <label className="text-sm">
            <span className="font-bold">Chapitres traités</span>
            <input name="chapitres" defaultValue={rendu?.chapitres ?? ""} className={`${champ} mt-1`} />
          </label>
          <label className="text-sm md:col-span-2">
            <span className="font-bold">Travail donné</span>
            <textarea name="travailDonne" rows={2} defaultValue={rendu?.travailDonne ?? ""} className={`${champ} mt-1`} />
          </label>
          <label className="text-sm md:col-span-2">
            <span className="font-bold">Remarques générales sur le groupe</span>
            <textarea name="remarques" rows={2} defaultValue={rendu?.remarques ?? ""} className={`${champ} mt-1`} />
          </label>
        </section>

        <section>
          <h2 className="mb-1 text-lg font-extrabold">Les élèves</h2>
          <p className="mb-3 text-[0.85rem] opacity-75">
            Quatre critères en un clic (TB très bien, B bien, F fragile, I insuffisant), absences et
            retards de la semaine, trois remarques courtes. « Au bilan » fait remonter la fiche dans
            « Le suivi en classe » du bilan de session. La flèche compare à la semaine précédente.
          </p>

          {eleves.length === 0 && (
            <p className="rounded-carte border border-dashed border-ligne p-6 text-center">Aucun élève dans cette cohorte.</p>
          )}

          <ul className="space-y-3">
            {eleves.map((e) => {
              const f = e.fiche;
              return (
                <li key={e.id} className="rounded-carte border border-ligne p-4">
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                    <div className="w-44 shrink-0">
                      <Link href={`/admin/comptes-rendus/eleve/${e.id}`} className="font-bold text-encre no-underline hover:text-primaire">
                        {`${e.prenom} ${e.nom}`}
                      </Link>
                      {e.resultats.length > 0 && (
                        <p className="text-[0.75rem] opacity-70">
                          {e.resultats.map((r) => `${r.note.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}/20`).join(" · ")}
                          {" en concours blanc"}
                        </p>
                      )}
                    </div>

                    {CRITERES.map((c) => {
                      const sens = tendance(e.precedente?.criteres[c.cle], f?.criteres[c.cle]);
                      return (
                        <div key={c.cle} className="text-[0.75rem]">
                          <p className="mb-0.5 font-bold">
                            {c.libelle}
                            {sens !== null && <span className="ml-1 opacity-70" title="par rapport à la semaine précédente">{FLECHE[sens]}</span>}
                          </p>
                          <div className="flex gap-1">
                            {NIVEAUX.map((n) => (
                              <label key={n.cle} title={n.libelle} className="cursor-pointer">
                                <input
                                  type="radio"
                                  name={`${c.cle}-${e.id}`}
                                  value={n.cle}
                                  defaultChecked={f?.criteres[c.cle] === n.cle}
                                  className="peer sr-only"
                                />
                                <span className={`block w-8 rounded-[8px] border border-ligne py-1 text-center font-bold ${COULEUR[n.cle]}`}>
                                  {n.court}
                                </span>
                              </label>
                            ))}
                          </div>
                        </div>
                      );
                    })}

                    <label className="text-[0.75rem]">
                      <span className="block font-bold">Abs.</span>
                      <input name={`absences-${e.id}`} type="number" min={0} max={30} defaultValue={f?.absences || ""} className="w-14 rounded-[8px] border border-ligne px-2 py-1" />
                    </label>
                    <label className="text-[0.75rem]">
                      <span className="block font-bold">Retards</span>
                      <input name={`retards-${e.id}`} type="number" min={0} max={30} defaultValue={f?.retards || ""} className="w-14 rounded-[8px] border border-ligne px-2 py-1" />
                    </label>
                    <label className="flex items-center gap-2 rounded-full bg-fond-doux px-3 py-1.5 text-[0.8rem] font-bold">
                      <input type="checkbox" name={`bilan-${e.id}`} defaultChecked={f?.auBilan} />
                      Au bilan
                    </label>
                  </div>

                  <div className="mt-3 grid gap-2 md:grid-cols-3">
                    <input name={`fort-${e.id}`} placeholder="Point fort de la semaine" defaultValue={f?.pointFort ?? ""} className={champ} />
                    <input name={`travailler-${e.id}`} placeholder="À travailler en priorité" defaultValue={f?.aTravailler ?? ""} className={champ} />
                    <input name={`objectif-${e.id}`} placeholder="Objectif pour la semaine prochaine" defaultValue={f?.objectif ?? ""} className={champ} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </fieldset>

      {etat.message && <p role="alert" className="rounded-carte bg-negatif/10 p-3 text-sm text-negatif">{etat.message}</p>}
      {etat.succes && <p role="status" className="rounded-carte bg-positif/10 p-3 text-sm font-bold text-encre">{etat.succes}</p>}

      {!lectureSeule && (
        <div className="sticky bottom-0 flex flex-wrap gap-3 border-t border-ligne bg-white py-4">
          <button type="submit" name="publier" value="non" disabled={enCours} className="rounded-full border-2 border-primaire px-5 py-2.5 font-extrabold text-primaire disabled:opacity-60">
            Enregistrer le brouillon
          </button>
          <button type="submit" name="publier" value="oui" disabled={enCours} className="rounded-full bg-primaire px-5 py-2.5 font-extrabold text-white disabled:opacity-60">
            {rendu?.statut === "publie" ? "Mettre à jour" : "Publier pour l'équipe"}
          </button>
        </div>
      )}
    </form>
  );
}
