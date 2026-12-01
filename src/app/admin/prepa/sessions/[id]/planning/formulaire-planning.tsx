"use client";

import { useActionState } from "react";
import { heureParisPourChamp } from "@/lib/heure-paris";
import { enregistrerPlanning, type EtatPlanning } from "../../actions";

type LigneEpreuve = {
  id: string;
  concours: string;
  matiere: string;
  dureeMinutes: number;
  statut: "brouillon" | "publiee";
  fenetreDebut: string | null;
  fenetreFin: string | null;
  /** Copies déjà ouvertes ou remises : changer la fenêtre les concerne. */
  copies: number;
  chronoPartage: string | null;
};

export function FormulairePlanning({
  sessionId,
  epreuves,
}: {
  sessionId: string;
  epreuves: LigneEpreuve[];
}) {
  const [etat, action, enCours] = useActionState<EtatPlanning, FormData>(
    enregistrerPlanning,
    {},
  );

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="sessionId" value={sessionId} />

      {etat.message && (
        <p role="alert" className="rounded-[14px] bg-negatif/10 p-3 text-sm text-negatif">
          {etat.message}
        </p>
      )}
      {etat.succes && (
        <p className="rounded-[14px] bg-primaire/10 p-3 text-sm text-primaire-fonce">
          {etat.succes}
        </p>
      )}

      <div className="overflow-x-auto rounded-carte border border-ligne bg-white">
        <table className="w-full min-w-[46rem] border-collapse text-left">
          <thead>
            <tr className="border-b border-ligne text-sm">
              <th scope="col" className="w-10 px-4 py-3 font-extrabold text-encre">
                #
              </th>
              <th scope="col" className="px-4 py-3 font-extrabold text-encre">
                Épreuve
              </th>
              <th scope="col" className="px-4 py-3 font-extrabold text-encre">
                Ouverture
              </th>
              <th scope="col" className="px-4 py-3 font-extrabold text-encre">
                Fermeture
              </th>
            </tr>
          </thead>
          <tbody>
            {epreuves.map((e, i) => (
              // La clé porte les dates : après un enregistrement, la ligne se
              // remonte avec les valeurs de la base, à sa nouvelle place.
              <tr
                key={`${e.id}-${e.fenetreDebut}-${e.fenetreFin}`}
                className="border-b border-ligne last:border-b-0"
              >
                <td className="px-4 py-3 text-sm tabular-nums opacity-70">{i + 1}</td>
                <td className="px-4 py-3">
                  <span className="block font-extrabold text-encre">
                    {e.concours} — {e.matiere}
                  </span>
                  <span className="block text-[0.8rem] opacity-70">
                    {e.dureeMinutes} min
                    {e.statut === "publiee" ? " · publiée" : " · brouillon"}
                    {e.chronoPartage && ` · chrono partagé « ${e.chronoPartage} »`}
                  </span>
                  {e.copies > 0 && (
                    <span className="mt-1 block text-[0.8rem] font-bold text-negatif">
                      {e.copies} copie{e.copies > 1 ? "s" : ""} déjà ouverte
                      {e.copies > 1 ? "s" : ""} : attention en changeant les dates.
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <label htmlFor={`debut-${e.id}`} className="sr-only">
                    Ouverture de {e.concours} — {e.matiere}
                  </label>
                  <input
                    id={`debut-${e.id}`}
                    name={`debut|${e.id}`}
                    type="datetime-local"
                    defaultValue={heureParisPourChamp(e.fenetreDebut)}
                    className="w-full rounded-[14px] border border-ligne bg-white px-3 py-2"
                  />
                </td>
                <td className="px-4 py-3">
                  <label htmlFor={`fin-${e.id}`} className="sr-only">
                    Fermeture de {e.concours} — {e.matiere}
                  </label>
                  <input
                    id={`fin-${e.id}`}
                    name={`fin|${e.id}`}
                    type="datetime-local"
                    defaultValue={heureParisPourChamp(e.fenetreFin)}
                    className="w-full rounded-[14px] border border-ligne bg-white px-3 py-2"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <button
        type="submit"
        disabled={enCours}
        className={`cursor-pointer rounded-full px-7 py-3 font-extrabold text-white transition disabled:cursor-wait disabled:opacity-60 ${
          etat.succes ? "bg-positif" : "bg-primaire hover:bg-primaire-fonce"
        }`}
      >
        {enCours ? "Enregistrement…" : etat.succes ? "✓ Enregistré" : "Enregistrer le planning"}
      </button>
    </form>
  );
}
