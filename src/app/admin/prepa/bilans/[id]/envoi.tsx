"use client";

import { useState } from "react";
import { envoyerBilan } from "../actions";

/**
 * Envoi sécurisé d'un bilan (réorganisation du back-office, étape 4).
 *
 * Avant, trois boutons voisins — valider, envoyer à l'élève et au parent,
 * envoyer à l'élève seulement — et c'est ce voisinage qui a fait partir un
 * bilan de test chez un parent. Désormais : un seul bouton, le parent est une
 * case décochée par défaut qui montre son adresse, et une confirmation nomme
 * les destinataires avant que rien ne parte.
 */
export function EnvoiBilan({
  bilanId,
  emailEleve,
  emailParent,
  dejaEnvoye,
}: {
  bilanId: string;
  emailEleve: string;
  emailParent: string | null;
  dejaEnvoye: boolean;
}) {
  const [parent, setParent] = useState(false);
  const [confirmer, setConfirmer] = useState(false);
  const destinataires = [`${emailEleve} (élève)`, ...(parent && emailParent ? [`${emailParent} (parent)`] : [])];

  return (
    <form action={envoyerBilan} className="rounded-carte border border-ligne p-4 text-sm">
      <input type="hidden" name="bilanId" value={bilanId} />
      <input type="hidden" name="avecParent" value={parent ? "oui" : "non"} />

      {!confirmer ? (
        <div className="flex flex-wrap items-center gap-4">
          <label className={`flex items-center gap-2 ${emailParent ? "cursor-pointer" : "opacity-50"}`}>
            <input
              type="checkbox"
              checked={parent}
              disabled={!emailParent}
              onChange={(e) => setParent(e.target.checked)}
            />
            {emailParent ? `Envoyer aussi au parent (${emailParent})` : "Aucune adresse de parent"}
          </label>
          <button
            type="button"
            onClick={() => setConfirmer(true)}
            className="cursor-pointer rounded-full bg-primaire px-6 py-2.5 font-extrabold text-white transition hover:bg-primaire-fonce"
          >
            {dejaEnvoye ? "Renvoyer…" : "Envoyer…"}
          </button>
        </div>
      ) : (
        <div role="alertdialog" aria-label="Confirmer l'envoi" className="space-y-3">
          <p className="font-bold text-encre">
            {`Le bilan ${dejaEnvoye ? "va repartir" : "va partir"} vers ${destinataires.length > 1 ? "ces adresses" : "cette adresse"} :`}
          </p>
          <ul className="list-disc pl-5">
            {destinataires.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
          <p className="opacity-75">L&apos;élève pourra aussi le lire dans son espace, avec sa copie corrigée.</p>
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              className="cursor-pointer rounded-full bg-primaire px-6 py-2.5 font-extrabold text-white transition hover:bg-primaire-fonce"
            >
              Confirmer l&apos;envoi
            </button>
            <button
              type="button"
              onClick={() => setConfirmer(false)}
              className="cursor-pointer rounded-full border-2 border-ligne px-6 py-2.5 font-bold text-encre"
            >
              Annuler
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
