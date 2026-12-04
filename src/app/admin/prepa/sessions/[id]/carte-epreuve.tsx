"use client";

import { useActionState } from "react";
import { heureParisPourChamp } from "@/lib/heure-paris";
import {
  enregistrerEpreuve,
  relancerRetardataires,
  retirerEpreuve,
  type EtatEpreuve,
} from "../actions";
import { matiereAffichee } from "@/lib/epreuves-cb";

type Epreuve = {
  id: string;
  epreuveIdExterne: string;
  concours: string;
  matiere: string;
  dureeMinutes: number;
  fenetreDebut: string | null;
  fenetreFin: string | null;
  pointsBonne: number;
  pointsMauvaise: number;
  pointsAbstention: number;
  regles: Record<string, unknown>;
  baremeSource: string | null;
  noteSur: number;
  statut: "brouillon" | "publiee";
  nbQuestions: number;
  nbEnRelecture: number;
  pointsTotal: number;
  cohorteIds: string[];
  suivi: { attendus: number; enCours: number; remis: number; corriges: number };
};

/** Pour un <input type="datetime-local">, qui ne lit pas l'ISO avec fuseau. */
/**
 * Le champ affiche l'heure de Paris, et l'action la relit comme telle.
 *
 * Les getters locaux rendaient le fuseau du poste : un navigateur en France et
 * un serveur en UTC ne parlaient pas de la même heure, et la fenêtre se
 * décalait d'une heure à chaque aller-retour.
 */
const pourChamp = heureParisPourChamp;

const dateCourte = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export function CarteEpreuve({
  sessionId,
  epreuve,
  cohortes,
}: {
  sessionId: string;
  epreuve: Epreuve;
  cohortes: { id: string; nom: string; nbEleves: number }[];
}) {
  const [etat, action, enCours] = useActionState<EtatEpreuve, FormData>(
    enregistrerEpreuve,
    {},
  );

  const composees = epreuve.suivi.remis + epreuve.suivi.corriges;
  const pasCommence = Math.max(
    0,
    epreuve.suivi.attendus - composees - epreuve.suivi.enCours,
  );
  const reglesLisibles = Object.keys(epreuve.regles);
  const nomsCohortes = cohortes.filter((c) => epreuve.cohorteIds.includes(c.id)).map((c) => c.nom);

  return (
    <details className="group rounded-carte border border-ligne open:shadow-sm">
      {/* Une ligne par épreuve : l'essentiel se lit sans ouvrir, et ce qui
          manque est en rouge. On déplie pour modifier (étape 4). */}
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-5 gap-y-1.5 p-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-[14rem] flex-1">
          <span className="block font-extrabold text-encre">{`${epreuve.concours} — ${matiereAffichee(epreuve.matiere)}`}</span>
          <span className="block text-[0.8rem] opacity-70">{`${epreuve.nbQuestions} questions · ${epreuve.dureeMinutes} min`}</span>
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[0.75rem] font-bold ${
            epreuve.statut === "publiee" ? "bg-primaire/10 text-primaire-fonce" : "bg-ligne text-encre"
          }`}
        >
          {epreuve.statut === "publiee" ? "publiée" : "brouillon"}
        </span>
        <span className={`text-sm ${epreuve.fenetreDebut ? "" : "font-bold text-negatif"}`}>
          {epreuve.fenetreDebut
            ? `${dateCourte(epreuve.fenetreDebut)} → ${epreuve.fenetreFin ? dateCourte(epreuve.fenetreFin) : "sans fin"}`
            : "Fenêtre non fixée"}
        </span>
        <span className={`text-sm ${nomsCohortes.length ? "" : "font-bold text-negatif"}`}>
          {nomsCohortes.length ? nomsCohortes.join(", ") : "Aucune cohorte"}
        </span>
        <span className="text-sm tabular-nums">{`${composees}/${epreuve.suivi.attendus} remises`}</span>
        {epreuve.nbEnRelecture > 0 && (
          <span className="rounded-full bg-soleil/20 px-2.5 py-0.5 text-[0.75rem] font-bold">
            {`${epreuve.nbEnRelecture} en relecture`}
          </span>
        )}
        <span className="ml-auto text-sm font-bold text-primaire group-open:hidden">Modifier</span>
        <span className="ml-auto hidden text-sm font-bold text-primaire group-open:inline">Replier</span>
      </summary>

      <div className="border-t border-ligne p-5">
      <p className="mb-4 text-sm opacity-75">
        <span className="font-mono">{epreuve.epreuveIdExterne}</span>
        {` · ${epreuve.pointsTotal} points`}
      </p>

      {/* Suivi en temps réel (§5.2) */}
      <div className="mb-4 flex flex-wrap items-center gap-4 rounded-[14px] bg-fond-doux px-4 py-3 text-sm">
        <span>
          <strong className="tabular-nums">{composees}</strong> remise
          {composees > 1 ? "s" : ""}
        </span>
        <span>
          <strong className="tabular-nums">{epreuve.suivi.enCours}</strong> en cours
        </span>
        <span>
          <strong className="tabular-nums">{pasCommence}</strong> pas commencé
        </span>
        <span className="opacity-70">sur {epreuve.suivi.attendus} attendus</span>
        {pasCommence > 0 && (
          <form action={relancerRetardataires} className="ml-auto">
            <input type="hidden" name="epreuveCbId" value={epreuve.id} />
            <input type="hidden" name="sessionId" value={sessionId} />
            <button type="submit" className="cursor-pointer font-bold text-primaire underline">
              Relancer les {pasCommence} retardataires
            </button>
          </form>
        )}
      </div>

      {etat.message && (
        <p role="alert" className="mb-4 rounded-[14px] bg-negatif/10 p-3 text-sm text-negatif">
          {etat.message}
        </p>
      )}
      {etat.succes && (
        <p className="mb-4 rounded-[14px] bg-primaire/10 p-3 text-sm text-primaire-fonce">
          {etat.succes}
        </p>
      )}

      <form action={action} className="space-y-4">
        <input type="hidden" name="epreuveCbId" value={epreuve.id} />
        <input type="hidden" name="sessionId" value={sessionId} />

        <div className="grid gap-4 sm:grid-cols-3">
          <Champ
            id={`duree-${epreuve.id}`}
            nom="dureeMinutes"
            libelle="Durée (minutes)"
            type="number"
            valeur={String(epreuve.dureeMinutes)}
          />
          <Champ
            id={`debut-${epreuve.id}`}
            nom="fenetreDebut"
            libelle="Ouverture (heure de Paris)"
            type="datetime-local"
            valeur={pourChamp(epreuve.fenetreDebut)}
          />
          <Champ
            id={`fin-${epreuve.id}`}
            nom="fenetreFin"
            libelle="Fermeture (heure de Paris)"
            type="datetime-local"
            valeur={pourChamp(epreuve.fenetreFin)}
          />
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm font-bold text-encre">
            Cohortes qui composent
          </legend>
          {cohortes.length === 0 ? (
            <p className="text-sm opacity-75">Aucune cohorte créée.</p>
          ) : (
            <div className="flex flex-wrap gap-3">
              {cohortes.map((c) => (
                <label
                  key={c.id}
                  className="flex cursor-pointer items-center gap-2 rounded-full border border-ligne px-4 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    name="cohortes"
                    value={c.id}
                    defaultChecked={epreuve.cohorteIds.includes(c.id)}
                  />
                  {c.nom}
                  <span className="opacity-70">({c.nbEleves})</span>
                </label>
              ))}
            </div>
          )}
        </fieldset>

        {/* Les réglages rares, repliés : barème, réponses comptées, chronomètre
            partagé, copie manuscrite. Les champs restent dans le formulaire,
            ouverts ou non. */}
        <details className="rounded-[14px] border border-ligne p-4">
          <summary className="cursor-pointer text-sm font-bold text-encre">
            {`Réglages avancés — barème ${epreuve.pointsBonne} / ${epreuve.pointsMauvaise} / ${epreuve.pointsAbstention}, sur ${epreuve.noteSur}`}
            {typeof epreuve.regles.reponses_maximum === "number" && ` · ${epreuve.regles.reponses_maximum} réponses comptées`}
            {typeof epreuve.regles.chrono_partage === "string" && ` · chrono partagé « ${epreuve.regles.chrono_partage} »`}
            {epreuve.regles.copie_manuscrite === true && " · copie manuscrite"}
          </summary>
          <div className="mt-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-4">
          <Champ
            id={`bonne-${epreuve.id}`}
            nom="pointsBonne"
            libelle="Bonne réponse"
            type="number"
            pas="0.25"
            valeur={String(epreuve.pointsBonne)}
          />
          <Champ
            id={`mauvaise-${epreuve.id}`}
            nom="pointsMauvaise"
            libelle="Mauvaise"
            type="number"
            pas="0.25"
            valeur={String(epreuve.pointsMauvaise)}
          />
          <Champ
            id={`abstention-${epreuve.id}`}
            nom="pointsAbstention"
            libelle="Abstention"
            type="number"
            pas="0.25"
            valeur={String(epreuve.pointsAbstention)}
          />
          <Champ
            id={`note-${epreuve.id}`}
            nom="noteSur"
            libelle="Note ramenée sur"
            type="number"
            pas="1"
            valeur={String(epreuve.noteSur)}
          />
        </div>

        {/* Sciences Avenir : « seules les 30 premières répondues comptent ». Vide :
            toutes les réponses comptent. */}
        <div className="grid gap-4 sm:grid-cols-4">
          <Champ
            id={`maximum-${epreuve.id}`}
            nom="reponsesMaximum"
            libelle="Réponses comptées au maximum"
            type="number"
            pas="1"
            valeur={
              typeof epreuve.regles.reponses_maximum === "number"
                ? String(epreuve.regles.reponses_maximum)
                : ""
            }
          />
          <p className="self-end pb-2.5 text-[0.8rem] opacity-75 sm:col-span-3">
            Vide : toutes les réponses comptent. Sinon, seules les premières réponses
            données, dans l&apos;ordre du sujet, sont notées (sciences Avenir : 30), et la
            note se calcule sur ce nombre de questions.
          </p>
        </div>

        {/* GEIPI : trois heures pour les maths et la physique ensemble. Les
            épreuves de la session qui portent le même code partagent leur
            chronomètre. */}
        <div className="grid gap-4 sm:grid-cols-4">
          <Champ
            id={`chrono-${epreuve.id}`}
            nom="chronoPartage"
            libelle="Chronomètre partagé (code)"
            type="text"
            valeur={
              typeof epreuve.regles.chrono_partage === "string"
                ? epreuve.regles.chrono_partage
                : ""
            }
          />
          <p className="self-end pb-2.5 text-[0.8rem] opacity-75 sm:col-span-3">
            Vide : l&apos;épreuve a son propre chronomètre. Sinon, les épreuves de la
            session qui portent le même code partagent leur temps : il court dès
            l&apos;ouverture de la première, et toutes finissent ensemble (GEIPI maths et
            physique : « GEIPI », 180 min).
          </p>
        </div>

        {/* GEIPI : problèmes rédigés sur papier, photographiés par l'élève. */}
        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            name="copieManuscrite"
            defaultChecked={epreuve.regles.copie_manuscrite === true}
            className="mt-0.5 size-4.5 accent-primaire"
          />
          <span>
            <strong className="text-encre">Copie manuscrite</strong> — l&apos;élève compose
            sur papier et dépose les photos de ses feuilles avant la remise ; la
            correctrice les voit dans la file de correction.
            {epreuve.regles.copie_manuscrite === true &&
              (typeof epreuve.regles.document_reponse === "string"
                ? " Document-réponse à imprimer : en place."
                : " Aucun document-réponse à télécharger : papier libre.")}
          </span>
        </label>

        {epreuve.baremeSource && (
          <details className="rounded-[14px] bg-fond-doux p-4 text-sm">
            <summary className="cursor-pointer font-bold text-encre">
              Consigne relevée sur le sujet
              {reglesLisibles.length > 0 && ` · règles : ${reglesLisibles.join(", ")}`}
            </summary>
            <p className="mt-2">{epreuve.baremeSource}</p>
            {reglesLisibles.length > 0 && (
              <p className="mt-2 opacity-75">
                Ces règles ne s&apos;expriment pas par un barème à trois valeurs : elles
                sont appliquées par la correction automatique (§5.3).
              </p>
            )}
          </details>
        )}

          </div>
        </details>

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-encre">
            <input
              type="checkbox"
              name="statut"
              value="publiee"
              defaultChecked={epreuve.statut === "publiee"}
            />
            Publier l&apos;épreuve (visible des élèves de la cohorte)
          </label>

          <button
            type="submit"
            disabled={enCours}
            className={`cursor-pointer rounded-full px-7 py-3 font-extrabold text-white transition disabled:cursor-wait disabled:opacity-60 ${
              etat.succes ? "bg-positif" : "bg-primaire hover:bg-primaire-fonce"
            }`}
          >
            {enCours ? "Enregistrement…" : etat.succes ? "✓ Enregistré" : "Enregistrer"}
          </button>

        </div>
      </form>

      {/* Hors du formulaire d'enregistrement : un <form> imbriqué dans un
          autre est invalide, le navigateur le supprime et son bouton
          soumettait le formulaire parent — le retrait ne partait jamais.
          Une épreuve déjà composée n'est pas retirable : on perdrait des
          copies. L'action le revérifie côté serveur. */}
      {composees === 0 && epreuve.suivi.enCours === 0 && (
        <form action={retirerEpreuve} className="mt-4 border-t border-ligne pt-4">
          <input type="hidden" name="epreuveCbId" value={epreuve.id} />
          <input type="hidden" name="sessionId" value={sessionId} />
          <button type="submit" className="cursor-pointer text-sm underline opacity-70">
            Retirer cette épreuve de la session
          </button>
        </form>
      )}
      </div>
    </details>
  );
}

function Champ({
  id,
  nom,
  libelle,
  type,
  valeur,
  pas,
}: {
  id: string;
  nom: string;
  libelle: string;
  type: string;
  valeur: string;
  pas?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold text-encre">
        {libelle}
      </label>
      <input
        id={id}
        name={nom}
        type={type}
        step={pas}
        defaultValue={valeur}
        className="w-full rounded-[14px] border border-ligne bg-white px-4 py-2.5"
      />
    </div>
  );
}
