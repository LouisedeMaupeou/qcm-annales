"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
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
  // Le rendu du PDF et l'envoi prennent plusieurs secondes : sans retour à
  // l'écran, on recliquait et la famille recevait le bilan plusieurs fois.
  const [parti, setParti] = useState<string | null>(null);
  const destinataires = [`${emailEleve} (élève)`, ...(parent && emailParent ? [`${emailParent} (parent)`] : [])];

  return (
    <form
      action={async (donnees) => {
        await envoyerBilan(donnees);
        setConfirmer(false);
        setParti(
          `Bilan envoyé à ${destinataires.length > 1 ? "ces adresses" : "cette adresse"} : ${destinataires.join(", ")}.`,
        );
      }}
      className="rounded-carte border border-ligne p-4 text-sm">
      <input type="hidden" name="bilanId" value={bilanId} />
      <input type="hidden" name="avecParent" value={parent ? "oui" : "non"} />

      {parti && !confirmer && (
        <p role="status" className="mb-3 rounded-carte bg-positif/10 p-3 font-bold text-positif">
          ✓ {parti}
        </p>
      )}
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
            onClick={() => {
              setParti(null);
              setConfirmer(true);
            }}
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
          <BoutonsConfirmation annuler={() => setConfirmer(false)} />
        </div>
      )}
    </form>
  );
}

/** Un seul envoi par clic : les boutons se figent tant que l'envoi tourne. */
function BoutonsConfirmation({ annuler }: { annuler: () => void }) {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="submit"
        disabled={pending}
        className="cursor-pointer rounded-full bg-primaire px-6 py-2.5 font-extrabold text-white transition hover:bg-primaire-fonce disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? "Envoi en cours…" : "Confirmer l’envoi"}
      </button>
      <button
        type="button"
        onClick={annuler}
        disabled={pending}
        className="cursor-pointer rounded-full border-2 border-ligne px-6 py-2.5 font-bold text-encre disabled:opacity-50"
      >
        Annuler
      </button>
      {pending && <span className="opacity-75">PDF et emails en préparation, quelques secondes…</span>}
    </div>
  );
}
