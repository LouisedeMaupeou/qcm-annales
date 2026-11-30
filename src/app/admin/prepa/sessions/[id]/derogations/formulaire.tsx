"use client";

import { useActionState } from "react";
import { enregistrerDerogation, type EtatDerogation } from "./actions";

/** Formulaire d'une dérogation : un élève, une épreuve ou toutes, ce qui change. */
export function FormulaireDerogation({
  sessionId,
  eleves,
  epreuves,
}: {
  sessionId: string;
  eleves: { id: string; nom: string }[];
  epreuves: { id: string; libelle: string }[];
}) {
  const [etat, action, enCours] = useActionState<EtatDerogation, FormData>(enregistrerDerogation, {});
  const champ = "w-full rounded-[10px] border border-ligne bg-white px-3 py-2";
  const libelle = "mb-1 block text-sm font-bold text-encre";

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="sessionId" value={sessionId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className={libelle}>Élève</span>
          <select name="userId" className={champ} defaultValue="">
            <option value="" disabled>
              Choisir…
            </option>
            {eleves.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nom}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className={libelle}>Épreuve</span>
          <select name="epreuveId" className={champ} defaultValue="toutes">
            <option value="toutes">Toutes les épreuves de la session</option>
            {epreuves.map((e) => (
              <option key={e.id} value={e.id}>
                {e.libelle}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="flex items-start gap-2.5 text-sm">
        <input type="checkbox" name="tiersTemps" className="mt-0.5 size-4.5 accent-primaire" />
        <span>
          <strong className="text-encre">Tiers-temps</strong> — durée de chaque épreuve × 4/3
          (180 min → 240 min ; 30 min → 40 min). Remplace la durée saisie ci-dessous.
        </span>
      </label>

      <div className="grid gap-4 sm:grid-cols-4">
        <label>
          <span className={libelle}>Durée (min)</span>
          <input type="number" name="dureeMinutes" min={5} max={720} step={1} className={champ} placeholder="inchangée" />
        </label>
        <label>
          <span className={libelle}>Réponses comptées</span>
          <input type="number" name="reponsesMaximum" min={1} step={1} className={champ} placeholder="inchangé" />
        </label>
        <label>
          <span className={libelle}>Fenêtre : début</span>
          <input type="datetime-local" name="fenetreDebut" className={champ} />
        </label>
        <label>
          <span className={libelle}>Fenêtre : fin</span>
          <input type="datetime-local" name="fenetreFin" className={champ} />
        </label>
      </div>
      <p className="text-[0.8rem] opacity-75">
        Réponses comptées : seules les N premières réponses, dans l&apos;ordre du sujet, sont
        notées, et la note se calcule sur N questions — pour un élève en tiers-temps attendu
        sur une partie du sujet. Vide : la règle de l&apos;épreuve.
      </p>

      <label className="block">
        <span className={libelle}>Commentaire (interne)</span>
        <input type="text" name="commentaire" className={champ} placeholder="PAP, certificat médical, coupure réseau…" />
      </label>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={enCours}
          className="cursor-pointer rounded-full bg-primaire px-6 py-2.5 font-extrabold text-white disabled:opacity-60"
        >
          {enCours ? "Enregistrement…" : "Enregistrer la dérogation"}
        </button>
        {etat.succes && <p className="text-sm font-bold text-positif">{etat.succes}</p>}
        {etat.message && <p className="text-sm font-bold text-negatif">{etat.message}</p>}
      </div>
    </form>
  );
}

/** Bouton d'envoi qui demande confirmation : retirer, effacer une copie. */
export function BoutonConfirme({ libelle, question }: { libelle: string; question: string }) {
  return (
    <button
      type="submit"
      onClick={(e) => {
        if (!window.confirm(question)) e.preventDefault();
      }}
      className="cursor-pointer rounded-full border-2 border-negatif px-3.5 py-1 text-[0.8rem] font-bold text-negatif"
    >
      {libelle}
    </button>
  );
}
