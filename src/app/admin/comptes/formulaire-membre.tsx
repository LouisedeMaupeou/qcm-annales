"use client";

import { useActionState, useState } from "react";
import { ROLES_A_COHORTES, ROLES_EQUIPE, type RoleEquipe } from "@/lib/equipe";
import type { EtatCompte } from "./actions";

const champ = "w-full rounded-[14px] border border-ligne bg-white px-4 py-2.5";

/**
 * Invitation ou modification d'un membre de l'équipe. Les cohortes ne
 * s'affichent que pour les rôles qui en ont, les matières que pour le
 * professeur : chaque matière cochée vaut dans chaque cohorte cochée.
 */
export function FormulaireMembre({
  action,
  roles,
  cohortes,
  matieres,
  membre,
}: {
  action: (etat: EtatCompte, donnees: FormData) => Promise<EtatCompte>;
  roles: RoleEquipe[];
  cohortes: { id: string; nom: string }[];
  matieres: string[];
  membre?: { id: string; role: RoleEquipe; cohortes: string[]; matieres: string[] };
}) {
  const [etat, envoyer, enCours] = useActionState<EtatCompte, FormData>(action, {});
  const [role, setRole] = useState<RoleEquipe>(membre?.role ?? "professeur");
  const aCohortes = ROLES_A_COHORTES.includes(role);

  return (
    <form action={envoyer} className="space-y-4">
      {membre && <input type="hidden" name="id" value={membre.id} />}
      {etat.message && (
        <p role="alert" className="rounded-carte bg-negatif/10 p-3 text-sm text-negatif">
          {etat.message}
        </p>
      )}
      {etat.succes && (
        <p role="status" className="rounded-carte bg-positif/10 p-3 text-sm font-bold text-encre">
          {etat.succes}
        </p>
      )}

      {!membre && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="font-bold">Prénom</span>
            <input name="prenom" required className={`${champ} mt-1`} />
          </label>
          <label className="text-sm">
            <span className="font-bold">Nom</span>
            <input name="nom" required className={`${champ} mt-1`} />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="font-bold">Email</span>
            <input name="email" type="email" required className={`${champ} mt-1`} />
          </label>
        </div>
      )}

      <label className="block text-sm">
        <span className="font-bold">Rôle</span>
        <select
          name="role"
          value={role}
          onChange={(e) => setRole(e.target.value as RoleEquipe)}
          className={`${champ} mt-1`}
        >
          {ROLES_EQUIPE.filter((r) => roles.includes(r.role)).map((r) => (
            <option key={r.role} value={r.role}>
              {r.libelle}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-[0.82rem] opacity-75">
          {ROLES_EQUIPE.find((r) => r.role === role)?.resume}
        </span>
      </label>

      {aCohortes && (
        <fieldset className="text-sm">
          <legend className="font-bold">Cohortes</legend>
          {cohortes.length === 0 ? (
            <p className="opacity-70">Aucune cohorte active.</p>
          ) : (
            <div className="mt-1 flex flex-wrap gap-2">
              {cohortes.map((c) => (
                <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-full bg-fond-doux px-3.5 py-1.5">
                  <input type="checkbox" name="cohortes" value={c.id} defaultChecked={membre?.cohortes.includes(c.id)} />
                  {c.nom}
                </label>
              ))}
            </div>
          )}
        </fieldset>
      )}

      {role === "professeur" && (
        <fieldset className="text-sm">
          <legend className="font-bold">Matières</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {matieres.map((m) => (
              <label key={m} className="flex cursor-pointer items-center gap-2 rounded-full bg-fond-doux px-3.5 py-1.5">
                <input type="checkbox" name="matieres" value={m} defaultChecked={membre?.matieres.includes(m)} />
                {m}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <button
        type="submit"
        disabled={enCours}
        className="rounded-full bg-primaire px-5 py-2.5 font-extrabold text-white disabled:opacity-60"
      >
        {enCours ? "Envoi…" : membre ? "Enregistrer" : "Inviter"}
      </button>
    </form>
  );
}
