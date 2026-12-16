"use client";

import { useActionState, useState } from "react";
import { nomConfirme } from "@/lib/confirmation-nom";

type Etat = { message?: string };

/**
 * Zone de suppression définitive (cohorte ou session) : repliée par défaut,
 * elle énumère ce qui part et ce qui reste, et n'arme le bouton qu'une fois
 * le nom retapé. Le serveur refait la comparaison, le bouton grisé n'est
 * qu'un confort.
 */
export function ZoneSuppression({
  action,
  champ,
  id,
  nom,
  titre,
  libelleBouton,
  children,
}: {
  action: (precedent: Etat, donnees: FormData) => Promise<Etat>;
  champ: string;
  id: string;
  nom: string;
  titre: string;
  libelleBouton: string;
  children: React.ReactNode;
}) {
  const [etat, envoyer, enCours] = useActionState<Etat, FormData>(action, {});
  const [saisi, setSaisi] = useState("");
  const pret = nomConfirme(saisi, nom);

  return (
    <details className="rounded-carte border border-negatif/40 p-5 text-sm">
      <summary className="cursor-pointer font-extrabold text-negatif">{titre}</summary>
      <form action={envoyer} className="mt-3 space-y-3">
        <input type="hidden" name={champ} value={id} />
        <div className="space-y-2">{children}</div>

        {etat.message && (
          <p role="alert" className="rounded-[14px] bg-negatif/10 p-3 text-negatif">
            {etat.message}
          </p>
        )}

        <label className="block font-bold">
          Pour confirmer, tape le nom : <span className="font-normal">« {nom} »</span>
          <input
            name="confirmation"
            value={saisi}
            onChange={(e) => setSaisi(e.target.value)}
            autoComplete="off"
            className="mt-1 w-full rounded-[14px] border border-ligne bg-white px-4 py-2.5 outline-none focus:border-negatif"
          />
        </label>
        <button
          type="submit"
          disabled={!pret || enCours}
          className="cursor-pointer rounded-full bg-negatif px-5 py-2.5 font-extrabold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {enCours ? "Suppression…" : libelleBouton}
        </button>
      </form>
    </details>
  );
}
