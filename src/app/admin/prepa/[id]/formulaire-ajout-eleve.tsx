"use client";

import { useActionState, useEffect, useRef } from "react";
import { ajouterEleve, type EtatAjoutEleve } from "../actions";

/**
 * Ajout d'un élève à la main, sans fichier (§5.1) : pour une arrivée isolée,
 * préparer un CSV d'une ligne était disproportionné. Mêmes règles que l'import.
 */
export function FormulaireAjoutEleve({ cohorteId }: { cohorteId: string }) {
  const [etat, action, enCours] = useActionState<EtatAjoutEleve, FormData>(ajouterEleve, {});
  const formulaire = useRef<HTMLFormElement>(null);

  // Après un ajout réussi, les champs se vident pour enchaîner l'élève suivant.
  useEffect(() => {
    if (etat.succes) formulaire.current?.reset();
  }, [etat]);

  const champ =
    "w-full rounded-[14px] border border-ligne bg-white px-4 py-2.5 text-sm outline-none focus:border-primaire";

  return (
    <form ref={formulaire} action={action} className="space-y-3 rounded-carte border border-ligne p-5">
      <input type="hidden" name="cohorteId" value={cohorteId} />
      <h2 className="font-extrabold text-encre">Ajouter un élève</h2>

      {etat.message && (
        <p role="alert" className="rounded-[14px] bg-negatif/10 p-3 text-sm text-negatif">
          {etat.message}
        </p>
      )}
      {etat.succes && (
        <p role="status" className="rounded-[14px] bg-positif/10 p-3 text-sm text-positif">
          {etat.succes}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm font-bold">
          Prénom
          <input name="prenom" required autoComplete="off" className={`${champ} mt-1`} />
        </label>
        <label className="text-sm font-bold">
          Nom
          <input name="nom" required autoComplete="off" className={`${champ} mt-1`} />
        </label>
      </div>
      <label className="block text-sm font-bold">
        Email de l&apos;élève
        <input name="email" type="email" required autoComplete="off" className={`${champ} mt-1`} />
      </label>
      <label className="block text-sm font-bold">
        Email d&apos;un parent <span className="font-normal opacity-70">(facultatif)</span>
        <input name="emailParent" type="email" autoComplete="off" className={`${champ} mt-1`} />
      </label>

      <button
        type="submit"
        disabled={enCours}
        className="cursor-pointer rounded-full bg-primaire px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-primaire-fonce disabled:cursor-wait disabled:opacity-60"
      >
        {enCours ? "Ajout…" : "Ajouter et inviter"}
      </button>
      <p className="text-[0.82rem] opacity-75">
        L&apos;élève reçoit son invitation par email. Un compte qui existe déjà est simplement
        rattaché à la cohorte, sans nouvelle invitation.
      </p>
    </form>
  );
}
