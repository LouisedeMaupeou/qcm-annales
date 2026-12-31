"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { libellePiece, rassemblerDossier } from "@/lib/dossier-passage";
import { grouperParExercice } from "@/lib/groupes-passage";
import { formaterMath } from "@/lib/notation-math";
import { remettreCopie, sauvegarder } from "./actions";
import { sauvegarderReprise, terminer } from "../reprise/actions";
import type { PieceDossier } from "@/lib/dossier-passage";
import type { QuestionPassage, ReponseEleveCb } from "@/lib/passage-cb";
import type { PhotoCopie } from "@/lib/copie-manuscrite";
import { CopieManuscrite } from "./copie-manuscrite";

/**
 * Composition d'une épreuve blanche (§4.3).
 *
 * Un exercice à la fois, navigation libre, chronomètre, abstention explicite,
 * sauvegarde continue. Le chronomètre affiché ne fait pas foi : il déclenche
 * la remise, mais c'est le serveur qui refuse une réponse en retard. Un poste
 * dont l'horloge avance ne vole rien à personne.
 *
 * L'écran montre un exercice entier, pas une sous-question. Les quatre
 * propositions d'un exercice Puissance Alpha se jugent les unes par rapport
 * aux autres, et les sous-questions d'une question à trous sont notées tout ou
 * rien : les présenter sur quatre écrans séparés demandait à l'élève de
 * retenir ce qu'il venait de lire, et lui cachait que son barème les liait.
 *
 * Le même écran sert aux reprises, une fois le bilan envoyé. Trois choses
 * changent : pas d'échéance (le chronomètre compte le temps passé, à titre
 * indicatif, sans jamais remettre), la sauvegarde va dans la reprise, et la
 * fin mène droit au corrigé.
 */

const estTraitee = (r: ReponseEleveCb | undefined) =>
  Boolean(r && (r.reponseId || r.reponseIds?.length || r.texte || r.abstention));

export function Composer({
  epreuveId,
  concours,
  matiere,
  finLe,
  questions,
  reprise,
  reponsesMaximum = null,
  exercicesMaximum = null,
  tempsPartageAvec = [],
  copieManuscrite = null,
}: {
  epreuveId: string;
  concours: string;
  matiere: string;
  /** Échéance de la copie officielle ; nulle pour une reprise. */
  finLe: string | null;
  questions: QuestionPassage[];
  /** Présent pour une reprise après bilan : entraînement, sans échéance. */
  reprise?: { id: string; commenceeLe: string; dureeMinutes: number };
  /** Sciences Avenir : seules les N premières réponses, dans l'ordre du sujet, comptent. */
  reponsesMaximum?: number | null;
  /** Puissance Alpha : seuls les N premiers exercices traités comptent. */
  exercicesMaximum?: number | null;
  /** Chronomètre partagé (GEIPI) : les épreuves qui courent sur le même temps. */
  tempsPartageAvec?: string[];
  /** Copie sur papier, photographiée (GEIPI) : jamais en reprise. */
  copieManuscrite?: {
    documentReponseUrl: string | null;
    sujetUrl?: string | null;
    photos: PhotoCopie[];
  } | null;
}) {
  const groupes = useMemo(() => grouperParExercice(questions), [questions]);

  // Le dossier appartient à l'épreuve, pas à la question : il est rassemblé
  // une fois et ne bouge plus. Un passage propre à un exercice, lui, suit son
  // exercice.
  const dossier = useMemo(() => rassemblerDossier(questions), [questions]);

  const [index, setIndex] = useState(0);
  const [reponses, setReponses] = useState<Record<string, ReponseEleveCb>>(() =>
    Object.fromEntries(
      questions.filter((q) => q.reponse).map((q) => [q.id, q.reponse as ReponseEleveCb]),
    ),
  );
  // Copie officielle : le temps restant. Reprise : le temps passé.
  const mesurer = useCallback(
    () =>
      finLe
        ? Math.max(0, new Date(finLe).getTime() - Date.now())
        : Math.max(0, Date.now() - new Date(reprise?.commenceeLe ?? Date.now()).getTime()),
    [finLe, reprise?.commenceeLe],
  );
  const [restant, setRestant] = useState(mesurer);
  const [etatSauvegarde, setEtatSauvegarde] = useState<"ok" | "en_cours" | "reseau" | "echec">(
    "ok",
  );
  const [confirmeRemise, setConfirmeRemise] = useState(false);
  const [nbPhotos, setNbPhotos] = useState(copieManuscrite?.photos.length ?? 0);
  const formRemise = useRef<HTMLFormElement>(null);
  const remiseLancee = useRef(false);

  const groupe = groupes[index] ?? [];
  const tete = groupe[0];

  // --- Chronomètre ---------------------------------------------------------
  useEffect(() => {
    const t = setInterval(() => {
      const reste = mesurer();
      setRestant(reste);
      // §4.3 : remise automatique à expiration. Une seule fois — et jamais
      // pour une reprise, qui n'a pas d'échéance.
      if (finLe && reste === 0 && !remiseLancee.current) {
        remiseLancee.current = true;
        formRemise.current?.requestSubmit();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [finLe, mesurer]);

  // --- Sauvegarde continue -------------------------------------------------
  // Les élèves composent souvent sur un partage de connexion : une réponse
  // envoyée pendant une coupure ne doit pas rester seulement à l'écran. Chaque
  // réponse entre dans une file, et la file se vide d'elle-même dès que le
  // réseau revient (nouvel essai à 2 s, 4 s, 8 s… jusqu'à 30 s, et aussitôt
  // que le navigateur signale le retour du réseau). Une question modifiée
  // pendant la coupure n'est envoyée qu'une fois, avec sa dernière valeur.
  // Un refus du serveur (copie expirée, réponse illisible) est définitif : on
  // ne le renvoie pas en boucle.
  const enAttente = useRef(new Map<string, ReponseEleveCb>());
  const envoiEnCours = useRef(false);
  const relance = useRef<ReturnType<typeof setTimeout> | null>(null);
  const essais = useRef(0);
  const [nbEnAttente, setNbEnAttente] = useState(0);

  const viderFile = useCallback(async () => {
    if (envoiEnCours.current || remiseLancee.current) return;
    envoiEnCours.current = true;
    if (relance.current) {
      clearTimeout(relance.current);
      relance.current = null;
    }
    let refusDefinitif = false;
    try {
      while (enAttente.current.size > 0) {
        const [questionId, valeur] = enAttente.current.entries().next().value!;
        setEtatSauvegarde("en_cours");
        const donnees = new FormData();
        donnees.set("epreuveId", epreuveId);
        if (reprise) donnees.set("repriseId", reprise.id);
        donnees.set("questionId", questionId);
        donnees.set("reponse", JSON.stringify(valeur));

        let resultat: { refus?: string };
        // Sur un partage de connexion qui décroche, la requête reste souvent
        // suspendue au lieu d'échouer : au-delà de 5 s, on prévient l'élève.
        // La requête n'est pas abandonnée pour autant — elle part dès que le
        // réseau revient, et les envois restent dans l'ordre.
        const alerte = setTimeout(() => setEtatSauvegarde("reseau"), 5_000);
        try {
          resultat = reprise
            ? await sauvegarderReprise({}, donnees)
            : await sauvegarder({}, donnees);
          clearTimeout(alerte);
        } catch {
          clearTimeout(alerte);
          // Le serveur n'a pas été joint : la réponse reste dans la file.
          essais.current += 1;
          setEtatSauvegarde("reseau");
          const delai = Math.min(30_000, 2_000 * 2 ** (essais.current - 1));
          relance.current = setTimeout(() => void viderFile(), delai);
          return;
        }
        essais.current = 0;
        // Retirée seulement si l'élève ne l'a pas changée entre-temps.
        if (enAttente.current.get(questionId) === valeur) enAttente.current.delete(questionId);

        if (
          resultat.refus === "expire" ||
          resultat.refus === "deja_remis" ||
          resultat.refus === "deja_remise"
        ) {
          if (!remiseLancee.current) {
            remiseLancee.current = true;
            formRemise.current?.requestSubmit();
          }
          return;
        }
        if (resultat.refus) refusDefinitif = true;
      }
      setEtatSauvegarde(refusDefinitif ? "echec" : "ok");
    } finally {
      envoiEnCours.current = false;
      setNbEnAttente(enAttente.current.size);
    }
  }, [epreuveId, reprise]);

  // Retour du réseau signalé par le navigateur : on n'attend pas la relance.
  useEffect(() => {
    const auRetour = () => void viderFile();
    window.addEventListener("online", auRetour);
    return () => {
      window.removeEventListener("online", auRetour);
      if (relance.current) clearTimeout(relance.current);
    };
  }, [viderFile]);

  // Fermer l'onglet avec des réponses non enregistrées les perdrait.
  useEffect(() => {
    if (nbEnAttente === 0) return;
    const prevenir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", prevenir);
    return () => window.removeEventListener("beforeunload", prevenir);
  }, [nbEnAttente]);

  const enregistrer = useCallback(
    (questionId: string, valeur: ReponseEleveCb) => {
      enAttente.current.set(questionId, valeur);
      setNbEnAttente(enAttente.current.size);
      void viderFile();
    },
    [viderFile],
  );

  /** Chaque sous-question garde sa propre réponse : le barème les distingue. */
  const modifier = (questionId: string, valeur: ReponseEleveCb) => {
    const suivante = { ...(reponses[questionId] ?? {}), ...valeur };
    setReponses((r) => ({ ...r, [questionId]: suivante }));
    enregistrer(questionId, suivante);
  };

  // --- Décompte ------------------------------------------------------------
  const minutes = Math.floor(restant / 60000);
  const secondes = Math.floor((restant % 60000) / 1000);
  const urgence = Boolean(finLe) && restant < 5 * 60000;
  // Une reprise qui dépasse la durée officielle continue, mais on le dit :
  // le jour du concours, la copie aurait été ramassée.
  const auDela = Boolean(reprise) && restant > (reprise?.dureeMinutes ?? 0) * 60000;
  const heures = Math.floor(restant / 3600000);

  // Une question rédigée sur papier est traitée dès qu'une photo est déposée :
  // la plateforme ne lit pas encore les photos, elle ne doit pas annoncer
  // « sans réponse » ce qui est sur la copie (retour de test).
  const repondues = questions.filter(
    (q) => estTraitee(reponses[q.id]) || (q.type === "redaction" && Boolean(copieManuscrite) && nbPhotos > 0),
  ).length;
  // Les réponses données, abstentions exclues : c'est ce que compte la limite.
  const donnees = questions.filter((q) => {
    const r = reponses[q.id];
    return Boolean(r && !r.abstention && (r.reponseId || r.reponseIds?.length || r.texte?.trim()));
  }).length;
  const auDelaDuMaximum = reponsesMaximum !== null && donnees > reponsesMaximum;
  // Un exercice est traité dès qu'une de ses affirmations a une réponse.
  const estDonnee = (r: ReponseEleveCb | undefined) =>
    Boolean(r && !r.abstention && (r.reponseId || r.reponseIds?.length || r.texte?.trim()));
  const exercicesTraites = groupes.filter((g) => g.some((q) => estDonnee(reponses[q.id]))).length;
  const auDelaDesExercices = exercicesMaximum !== null && exercicesTraites > exercicesMaximum;
  const aRevoirIci = groupe.some((q) => reponses[q.id]?.aRevoir);

  // Numéro de la première sous-question de l'exercice, pour que l'élève
  // retrouve la numérotation du sujet papier.
  const premiere = questions.indexOf(tete) + 1;

  // Un dossier à lire change la mise en page : il passe à gauche, dans sa
  // propre colonne qui défile, et les questions occupent la droite. Sans
  // dossier, une colonne large nuirait à la lecture de l'énoncé.
  const aDossier = Boolean(tete?.enonceCommun) || dossier.length > 0;

  // Un exercice découpé en une image (GEIPI, maths Puissance Alpha) se lit à
  // côté de ses questions, pas au-dessus : l'élève garde l'énoncé sous les
  // yeux en répondant à la quatrième affirmation (retour de test). Sans
  // dossier seulement — avec un dossier, la colonne de gauche est prise.
  const aFigureDExercice = (g: QuestionPassage[]) =>
    g.length > 1 && g.some((q) => q.figureUrl || q.figureManquante);
  const coteACote = !aDossier && aFigureDExercice(groupe);
  const largeur = aDossier || groupes.some(aFigureDExercice);

  return (
    <div
      className={`mx-auto flex min-h-dvh w-full flex-col px-4 sm:px-6 ${
        // Avec un dossier, deux colonnes et toute la largeur utile. Sans,
        // une colonne mesurée : un énoncé lu sur 1 600 px fait perdre la
        // ligne à chaque retour, et l'élève compose pendant deux heures.
        largeur ? "max-w-[1600px]" : "max-w-[900px]"
      }`}
    >
      {/* Bandeau : pas de lien de navigation, on ne quitte pas une épreuve par
          distraction. */}
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-ligne bg-white py-4">
        <div>
          <p className="font-black text-encre">
            {concours} — {matiere}
          </p>
          <p className="text-[0.85rem] opacity-70">
            {reprise && "Entraînement, sans effet sur ta note · "}
            {repondues} / {questions.length} traitées ·{" "}
            {/* Compteurs en reprise seulement : pendant l'épreuve officielle,
                l'élève gère seul le nombre de réponses, comme sur papier ; un
                rappel ne vient qu'à la remise. */}
            {reprise && exercicesMaximum !== null && (
              <span className={auDelaDesExercices ? "font-bold text-negatif" : ""}>
                {exercicesTraites} / {exercicesMaximum} exercices traités ·{" "}
              </span>
            )}
            {reprise && reponsesMaximum !== null && (
              <span className={auDelaDuMaximum ? "font-bold text-negatif" : ""}>
                {Math.min(donnees, reponsesMaximum)} / {reponsesMaximum} réponses comptées ·{" "}
              </span>
            )}
            {etatSauvegarde === "reseau" ? (
              <span className="font-bold text-negatif">
                ⚠ réseau coupé : {nbEnAttente} réponse{nbEnAttente > 1 ? "s" : ""} en attente, envoi
                automatique au retour du réseau
              </span>
            ) : etatSauvegarde === "en_cours"
              ? "enregistrement…"
              : etatSauvegarde === "echec"
                ? "⚠ dernière réponse non enregistrée"
                : "réponses enregistrées"}
          </p>
        </div>
        <p
          aria-live="polite"
          title={
            reprise
              ? `Temps passé. Durée officielle : ${reprise.dureeMinutes} minutes.`
              : "Temps restant"
          }
          className={`rounded-full px-4 py-2 font-black tabular-nums ${
            urgence || auDela ? "bg-negatif/10 text-negatif" : "bg-fond-doux text-encre"
          }`}
        >
          {reprise && heures > 0 ? `${heures}:${String(minutes % 60).padStart(2, "0")}` : String(minutes).padStart(2, "0")}
          :{String(secondes).padStart(2, "0")}
          {reprise && (
            <span className="ml-2 text-[0.75rem] font-bold opacity-70">
              {auDela ? "au-delà du temps officiel" : `sur ${reprise.dureeMinutes} min`}
            </span>
          )}
        </p>
      </header>

      <main className="flex-1 py-6">
        {/* Copie sur papier (GEIPI) : en haut, seulement la consigne et la
            grille à imprimer ; le dépôt des photos est en bas, juste avant
            la remise, là où l'élève en a besoin (retour de test). */}
        {!reprise && copieManuscrite && (
          <p className="mb-4 flex flex-wrap items-center gap-3 rounded-carte border-2 border-primaire/30 p-3 text-sm">
            <span>
              <strong className="text-encre">Copie sur papier.</strong>{" "}
              {"Rédige les exercices sur la grille ou sur papier libre ; tu déposeras les photos de tes pages en bas de l'épreuve, avant de remettre ta copie."}
            </span>
            {copieManuscrite.sujetUrl && (
              <a
                href={copieManuscrite.sujetUrl}
                className="rounded-full bg-primaire px-4 py-1.5 font-bold text-white no-underline"
              >
                Sujet complet (PDF)
              </a>
            )}
            {copieManuscrite.documentReponseUrl && (
              <a
                href={copieManuscrite.documentReponseUrl}
                className="rounded-full border-2 border-primaire px-4 py-1.5 font-bold text-primaire no-underline"
              >
                Grille vierge à imprimer
              </a>
            )}
          </p>
        )}
        {/* GEIPI : un seul temps pour deux épreuves. L'élève doit le savoir
            avant d'en consommer la moitié sur la première. */}
        {!reprise && tempsPartageAvec.length > 0 && (
          <p className="mb-4 rounded-carte border-2 border-soleil bg-soleil/10 p-3 text-sm text-encre">
            <strong>Temps commun.</strong>{" "}
            {`Le chronomètre est partagé avec ${tempsPartageAvec.join(" et ")} : le temps affiché vaut pour les deux épreuves ensemble. Tu peux passer de l'une à l'autre quand tu veux, tes réponses sont enregistrées au fur et à mesure. Ne remets une copie que lorsque tu en as fini.`}
          </p>
        )}
        {reprise && auDelaDesExercices && (
          <p
            role="alert"
            className="mb-4 rounded-carte border-2 border-negatif bg-negatif/5 p-3 text-sm text-encre"
          >
            <strong className="text-negatif">
              Tu as traité {exercicesTraites} exercices : seuls les {exercicesMaximum}{" "}
              premiers, dans l&apos;ordre du sujet, seront corrigés.
            </strong>{" "}
            Pour en faire compter un autre, retire tes réponses d&apos;un exercice plus haut
            (« Je ne réponds pas » sur chaque affirmation).
          </p>
        )}
        {reprise && auDelaDuMaximum && (
          <p
            role="alert"
            className="mb-4 rounded-carte border-2 border-negatif bg-negatif/5 p-3 text-sm text-encre"
          >
            <strong className="text-negatif">
              Tu as donné {donnees} réponses : seules les {reponsesMaximum}{" "}
              premières, dans l&apos;ordre du sujet, seront notées.
            </strong>{" "}
            Les suivantes ne rapportent ni ne retirent de points. Pour en faire compter une
            autre, retire une réponse plus haut (« Je ne réponds pas »).
          </p>
        )}
        <div className="mb-4 flex flex-wrap items-center gap-3">
          {/* Un exercice à plusieurs questions s'annonce en titre : l'élève qui
              passe au suivant doit voir d'un coup d'œil qu'un nouvel exercice
              commence, et lequel (retour de test, Puissance Alpha). */}
          {groupe.length > 1 ? (
            <h2 className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="rounded-[10px] bg-primaire px-3.5 py-1.5 text-xl font-black text-white">
                Exercice {index + 1}
              </span>
              <span className="text-sm font-bold opacity-70">
                sur {groupes.length} · questions {premiere} à {premiere + groupe.length - 1}
              </span>
            </h2>
          ) : (
            <span className="text-sm font-extrabold tracking-[.08em] text-primaire-fonce uppercase">
              Question {premiere} sur {questions.length}
            </span>
          )}
          {/* Marque-page de l'élève, et rien d'autre : il colore la pastille de
              navigation et n'entre dans aucun calcul de note. L'intitulé
              « À revoir » laissait croire à un signalement au correcteur. */}
          <label
            className="flex cursor-pointer items-center gap-2 text-sm font-bold"
            title="Marque cet exercice pour y revenir avant de remettre. Sans effet sur ta note."
          >
            <input
              type="checkbox"
              checked={aRevoirIci}
              onChange={(e) =>
                groupe.forEach((q) => modifier(q.id, { aRevoir: e.target.checked }))
              }
              className="size-4.5 accent-soleil"
            />
            Marquer pour y revenir
          </label>
        </div>

        <div
          className={
            aDossier || coteACote
              ? "lg:grid lg:grid-cols-[minmax(0,46%)_minmax(0,1fr)] lg:items-start lg:gap-9"
              : ""
          }
        >
          {aDossier && (
            <PanneauDossier
              enonceCommun={tete?.enonceCommun ?? null}
              pieces={dossier}
            />
          )}

          {coteACote && <FiguresDeLExercice questions={groupe} premiere={premiere} />}

          <ol className="space-y-7">
            {groupe.map((q, rang) => (
              <li key={q.id}>
                <SousQuestion
                  question={q}
                  numero={premiere + rang}
                  // Une question qui porte déjà son numéro (« I-1 — … », GEIPI)
                  // n'a pas besoin d'une lettre devant : « A. I-1 » embrouillait.
                  // Une question numérotée dans le sujet (Avenir : 1, 2, 3…)
                  // affiche son numéro ; une affirmation d'exercice (Puissance
                  // Alpha, GEIPI QCM) sa lettre, comme sur le sujet.
                  lettre={
                    groupe.length === 1 || /^\s*(Exercice\s+)?[IVX]+-\d/.test(q.enonce)
                      ? null
                      : Number.isInteger(q.ordre)
                        ? String(premiere + rang)
                        : "ABCDEFGH"[rang]
                  }
                  reponse={reponses[q.id] ?? {}}
                  modifier={(valeur) => modifier(q.id, valeur)}
                  sansFigure={coteACote}
                />
              </li>
            ))}
          </ol>
        </div>
        {!reprise && copieManuscrite && (
          <div className="mt-8">
            <CopieManuscrite
              epreuveId={epreuveId}
              documentReponseUrl={null}
              photosInitiales={copieManuscrite.photos}
              onPhotos={setNbPhotos}
            />
          </div>
        )}
      </main>

      {/* Navigation */}
      <nav className="sticky bottom-0 border-t border-ligne bg-white py-4">
        <div className="mb-3 flex flex-wrap gap-1.5">
          {groupes.map((g, i) => {
            const traitees = g.filter((q) => estTraitee(reponses[q.id])).length;
            const complet = traitees === g.length;
            const aRevoir = g.some((q) => reponses[q.id]?.aRevoir);
            return (
              <button
                key={g[0].id}
                type="button"
                onClick={() => setIndex(i)}
                aria-current={i === index}
                aria-label={`Exercice ${i + 1}, ${traitees} sur ${g.length} traitée(s)${aRevoir ? ", à revoir" : ""}`}
                className={`size-8 cursor-pointer rounded-[8px] text-[0.75rem] font-bold transition ${
                  i === index
                    ? "bg-primaire text-white"
                    : aRevoir
                      ? "bg-soleil/40 text-encre"
                      : complet
                        ? "bg-fond-doux text-encre"
                        : traitees > 0
                          ? "border-2 border-soleil text-encre"
                          : "border border-ligne text-encre"
                }`}
              >
                {i + 1}
              </button>
            );
          })}
        </div>

        {confirmeRemise && (
          <p
            role="alert"
            className="mb-3 rounded-carte border-2 border-soleil bg-soleil/10 p-4 text-sm"
          >
            {reprise ? (
              <>
                <strong className="text-encre">Tu vas voir le corrigé.</strong>{" "}
                Cette reprise sera close ; tu pourras en recommencer une autre
                quand tu veux.
              </>
            ) : (
              <>
                <strong className="text-encre">La remise est définitive.</strong>{" "}
                Tu ne pourras plus revenir sur tes réponses, et ni score ni corrigé
                ne s&apos;afficheront : ton bilan arrive après la correction.
                {copieManuscrite && nbPhotos === 0 && (
                  <>
                    {" "}
                    <strong className="text-negatif">
                      {"Tu n'as déposé aucune photo de ta copie sur papier : seules tes réponses tapées seront corrigées."}
                    </strong>
                  </>
                )}
                {auDelaDuMaximum && (
                  <>
                    {" "}
                    <strong className="text-negatif">
                      Tu as donné {donnees} réponses : seules les {reponsesMaximum}{" "}
                      premières, dans l&apos;ordre du sujet, seront notées.
                    </strong>
                  </>
                )}
                {auDelaDesExercices && (
                  <>
                    {" "}
                    <strong className="text-negatif">
                      Tu as traité {exercicesTraites} exercices : seuls les{" "}
                      {exercicesMaximum}{" "}
                      premiers, dans l&apos;ordre du sujet, seront corrigés.
                    </strong>
                  </>
                )}
              </>
            )}
            {repondues < questions.length && (
              <>
                {" "}
                Il te reste{" "}
                <strong className="text-negatif">
                  {questions.length - repondues} question
                  {questions.length - repondues > 1 ? "s" : ""} sans réponse
                </strong>
                .
              </>
            )}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={index === 0}
            className="cursor-pointer rounded-full border-2 border-ligne px-6 py-2.5 font-bold disabled:opacity-40"
          >
            Précédent
          </button>
          <button
            type="button"
            onClick={() => setIndex((i) => Math.min(groupes.length - 1, i + 1))}
            disabled={index === groupes.length - 1}
            className="cursor-pointer rounded-full border-2 border-primaire px-6 py-2.5 font-extrabold text-primaire disabled:opacity-40"
          >
            Suivant
          </button>

          {/* La remise est définitive : on la fait confirmer, et on dit au
              passage ce qui reste en suspens — une question oubliée se
              rattrape avant la remise, jamais après. Le formulaire reste
              monté pour que la remise automatique à l'expiration du
              chronomètre continue de fonctionner sans confirmation. */}
          <form action={reprise ? terminer : remettreCopie} ref={formRemise} className="ml-auto">
            <input type="hidden" name="epreuveId" value={epreuveId} />
            {reprise && <input type="hidden" name="repriseId" value={reprise.id} />}
            <ZoneRemise
              reprise={Boolean(reprise)}
              confirme={confirmeRemise}
              enAttente={nbEnAttente}
              demander={() => setConfirmeRemise(true)}
              annuler={() => setConfirmeRemise(false)}
            />
          </form>
        </div>
      </nav>
    </div>
  );
}

/**
 * Le dossier de l'exercice : textes, encarts, bibliographie.
 *
 * Il occupe la colonne de gauche et défile pour lui-même, pendant que les
 * questions restent en place à droite. C'est la situation réelle de l'épreuve
 * d'analyse documentaire : on relit un passage en gardant la question sous les
 * yeux. Faire défiler toute la page obligerait à perdre l'un pour retrouver
 * l'autre, vingt fois par épreuve.
 *
 * Sous la largeur de bascule, les deux colonnes s'empilent : le dossier garde
 * sa propre zone de défilement, bornée en hauteur, pour que les questions
 * restent atteignables sans traverser quarante pages de texte.
 */
function PanneauDossier({
  enonceCommun,
  pieces,
}: {
  enonceCommun: string | null;
  pieces: PieceDossier[];
}) {
  // Une page de sujet tient mal dans une demi-colonne : l'élève l'agrandit à
  // tout l'écran, et revient à ses questions d'un geste (retour de test).
  const [agrandi, setAgrandi] = useState(false);
  useEffect(() => {
    if (!agrandi) return;
    const fermer = (e: KeyboardEvent) => e.key === "Escape" && setAgrandi(false);
    window.addEventListener("keydown", fermer);
    return () => window.removeEventListener("keydown", fermer);
  }, [agrandi]);

  return (
    <>
      <aside
        aria-label="Dossier documentaire"
        className="mb-6 max-h-[55vh] overflow-y-auto rounded-carte border border-ligne bg-fond-doux/40 p-5 lg:sticky lg:top-[96px] lg:mb-0 lg:max-h-[calc(100dvh-13rem)]"
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-extrabold tracking-[.08em] text-primaire-fonce uppercase">
            Dossier
          </h2>
          <button
            type="button"
            onClick={() => setAgrandi(true)}
            className="cursor-pointer rounded-full border-2 border-primaire px-3.5 py-1 text-sm font-bold text-primaire"
          >
            ⤢ Agrandir
          </button>
        </div>
        <ContenuDossier enonceCommun={enonceCommun} pieces={pieces} />
      </aside>

      {agrandi && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Dossier en plein écran"
          className="fixed inset-0 z-50 overflow-y-auto bg-white"
        >
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-ligne bg-white px-4 py-3 sm:px-6">
            <p className="font-black text-encre">Dossier</p>
            <button
              type="button"
              onClick={() => setAgrandi(false)}
              autoFocus
              className="cursor-pointer rounded-full bg-primaire px-5 py-2 font-extrabold text-white"
            >
              Revenir aux questions
            </button>
          </div>
          <div className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6">
            <ContenuDossier enonceCommun={enonceCommun} pieces={pieces} />
          </div>
        </div>
      )}
    </>
  );
}

function ContenuDossier({
  enonceCommun,
  pieces,
}: {
  enonceCommun: string | null;
  pieces: PieceDossier[];
}) {
  return (
    <>

      {enonceCommun && (
        <p className="mb-5 text-[0.98rem] leading-relaxed whitespace-pre-line">
          {formaterMath(enonceCommun)}
        </p>
      )}

      {pieces.map((d, i) => (
        <figure key={`${d.titre ?? "doc"}-${i}`} className="mb-5 last:mb-0">
          {libellePiece(d.titre) && (
            <figcaption className="mb-1.5 font-extrabold text-encre">
              {libellePiece(d.titre)}
            </figcaption>
          )}
          {d.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire
            <img
              src={d.url}
              alt={libellePiece(d.titre) ?? `Document ${i + 1}`}
              className="w-full rounded-[10px] border border-ligne bg-white"
            />
          ) : (
            <p
              role="alert"
              className="rounded-[10px] border-2 border-negatif bg-negatif/5 p-3 text-sm text-negatif"
            >
              Ce document n&apos;a pas pu être chargé. Préviens ton surveillant :
              ta copie est enregistrée.
            </p>
          )}
          {d.url && (
            <a
              href={d.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-block text-[0.8rem] font-bold text-primaire underline"
            >
              Ouvrir dans un nouvel onglet ↗
            </a>
          )}
        </figure>
      ))}
    </>
  );
}

/**
 * Une sous-question : son énoncé, sa figure, ses propositions, son abstention.
 *
 * Elle porte sa propre réponse même quand elle partage l'écran avec ses
 * voisines — l'élève peut très bien trancher la proposition A et s'abstenir
 * sur la B, et le barème compte chacune séparément avant de les regrouper.
 */
/**
 * L'énoncé d'un exercice découpé en image, dans la colonne de gauche : il
 * reste à l'écran pendant que l'élève fait défiler les questions à droite.
 */
function FiguresDeLExercice({
  questions,
  premiere,
}: {
  questions: QuestionPassage[];
  premiere: number;
}) {
  return (
    <aside
      aria-label="Énoncé de l'exercice"
      className="mb-6 space-y-4 lg:sticky lg:top-[96px] lg:mb-0 lg:max-h-[calc(100dvh-13rem)] lg:overflow-y-auto"
    >
      {questions.map((q, rang) =>
        q.figureUrl ? (
          <figure key={q.id}>
            {/* eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire */}
            <img
              src={q.figureUrl}
              alt={`Énoncé de la question ${premiere + rang}`}
              className="w-full rounded-carte border border-ligne bg-white"
            />
            <a
              href={q.figureUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-block text-[0.8rem] font-bold text-primaire underline"
            >
              Ouvrir en grand ↗
            </a>
          </figure>
        ) : null,
      )}
    </aside>
  );
}

function SousQuestion({
  question,
  numero,
  lettre,
  reponse,
  modifier,
  sansFigure = false,
}: {
  question: QuestionPassage;
  numero: number;
  lettre: string | null;
  reponse: ReponseEleveCb;
  modifier: (valeur: ReponseEleveCb) => void;
  /** La figure est déjà affichée à gauche, avec l'exercice. */
  sansFigure?: boolean;
}) {
  return (
    <div className={lettre ? "border-l-2 border-ligne pl-4" : ""}>
      {/* La figure n'est pas décorative : sans elle, beaucoup de questions
          scientifiques n'ont pas de sens. Si elle manque, on le dit à l'élève
          plutôt que de le laisser chercher — mais sans lui montrer un chemin
          de stockage, qui ne lui apprendrait rien. */}
      {question.figureUrl && !sansFigure && (
        <figure className="mb-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire */}
          <img
            src={question.figureUrl}
            alt={`Figure de la question ${numero}`}
            className="w-full rounded-carte border border-ligne bg-white"
          />
        </figure>
      )}
      {question.figureManquante && (
        <p
          role="alert"
          className="mb-4 rounded-carte border-2 border-negatif bg-negatif/5 p-4 text-sm text-negatif"
        >
          La figure de cette question n&apos;a pas pu être chargée. Préviens ton
          surveillant : ta copie est enregistrée, tu peux passer à la suite et y
          revenir.
        </p>
      )}

      <p className="mb-4 text-[1.05rem] whitespace-pre-line">
        {lettre && <strong className="mr-2 text-primaire-fonce">{lettre}.</strong>}
        {formaterMath(question.enonce)}
      </p>

      {question.type === "redaction" ? (
        <textarea
          value={reponse.texte ?? ""}
          onChange={(e) => modifier({ texte: e.target.value, abstention: false })}
          rows={10}
          placeholder="Rédige ta réponse ici."
          className="w-full rounded-carte border border-ligne bg-white px-4 py-3"
        />
      ) : (
        <ul className="space-y-3">
          {question.propositions.map((p, i) => {
            const choisie =
              question.type === "choix_multiple"
                ? (reponse.reponseIds ?? []).includes(p.id)
                : reponse.reponseId === p.id;

            return (
              <li key={p.id}>
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-carte border-2 p-4 transition ${
                    choisie ? "border-primaire bg-fond-doux/60" : "border-ligne bg-white"
                  }`}
                >
                  <input
                    type={question.type === "choix_multiple" ? "checkbox" : "radio"}
                    name={`q-${question.id}`}
                    checked={choisie}
                    onChange={() => {
                      if (question.type === "choix_multiple") {
                        const actuelles = new Set(reponse.reponseIds ?? []);
                        if (actuelles.has(p.id)) actuelles.delete(p.id);
                        else actuelles.add(p.id);
                        modifier({ reponseIds: [...actuelles], abstention: false });
                      } else {
                        modifier({ reponseId: p.id, abstention: false });
                      }
                    }}
                    className="mt-1 size-4.5 shrink-0 accent-primaire"
                  />
                  {/* Une question découpée dans le sujet porte ses propositions
                      dans l'image : le bouton ne dit alors que sa lettre. */}
                  {p.texte.trim() === "ABCDEF"[i] ? (
                    <strong className="text-encre">{"ABCDEF"[i]}</strong>
                  ) : (
                    <span>
                      <strong className="mr-2 text-encre">{"ABCDEF"[i]}.</strong>
                      {formaterMath(p.texte)}
                    </span>
                  )}
                </label>
              </li>
            );
          })}
        </ul>
      )}

      {/* §4.3 : l'abstention est un choix, pas une absence de choix. */}
      <button
        type="button"
        onClick={() =>
          modifier({
            abstention: true,
            reponseId: undefined,
            reponseIds: [],
            texte: "",
          })
        }
        className={`mt-4 cursor-pointer rounded-full border-2 px-6 py-2.5 text-sm font-bold transition ${
          reponse.abstention
            ? "border-encre bg-encre text-white"
            : "border-ligne hover:bg-fond-doux"
        }`}
      >
        {reponse.abstention ? "Tu ne réponds pas" : "Je ne réponds pas"}
      </button>
    </div>
  );
}

/**
 * Le bouton de remise, et ce qu'il devient pendant que le serveur travaille.
 *
 * La remise enregistre la copie, arrête le chronomètre et redirige : quelques
 * secondes peuvent s'écouler. Sans rien montrer, l'élève croit que son clic
 * n'a pas pris et recommence — sur l'action la moins rattrapable de
 * l'épreuve. Le bouton annonce donc son travail et se verrouille, et
 * l'annulation disparaît : une remise partie ne se rappelle pas.
 *
 * Composant enfant du formulaire, car `useFormStatus` ne voit que la
 * soumission du formulaire qui l'englobe. Il couvre aussi la remise
 * automatique déclenchée par l'expiration du chronomètre.
 */
function ZoneRemise({
  reprise,
  confirme,
  enAttente,
  demander,
  annuler,
}: {
  reprise: boolean;
  confirme: boolean;
  /** Réponses pas encore parvenues au serveur : remettre maintenant les perdrait. */
  enAttente: number;
  demander: () => void;
  annuler: () => void;
}) {
  const { pending } = useFormStatus();

  if (pending) {
    return (
      <p
        aria-live="polite"
        className="flex items-center justify-end gap-3 rounded-full bg-fond-doux px-6 py-3 font-extrabold text-encre"
      >
        <span
          aria-hidden
          className="size-5 animate-spin rounded-full border-[3px] border-ligne border-t-primaire"
        />
        {reprise ? "Correction en cours…" : "Remise en cours…"}
      </p>
    );
  }

  if (!confirme) {
    return (
      <button
        type="button"
        onClick={demander}
        className="cursor-pointer rounded-full bg-primaire px-7 py-3 font-extrabold text-white transition hover:bg-primaire-fonce"
      >
        {reprise ? "Terminer et voir le corrigé" : "Remettre ma copie"}
      </button>
    );
  }

  // La remise automatique à l'échéance passe par requestSubmit() et n'est pas
  // bloquée par ce bouton : à l'heure, le serveur refuserait de toute façon.
  if (enAttente > 0) {
    return (
      <div className="flex flex-wrap items-center justify-end gap-3">
        <span aria-live="polite" className="text-sm font-bold text-negatif">
          {enAttente} réponse{enAttente > 1 ? "s" : ""} pas encore enregistrée
          {enAttente > 1 ? "s" : ""} : attends le retour du réseau avant de remettre.
        </span>
        <button
          type="button"
          onClick={annuler}
          className="cursor-pointer rounded-full border-2 border-ligne px-6 py-2.5 font-bold"
        >
          Retour
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <span className="text-sm font-bold text-encre">
        {reprise ? "Terminer cette reprise ?" : "Es-tu sûr de vouloir remettre ta copie ?"}
      </span>
      <button
        type="button"
        onClick={annuler}
        className="cursor-pointer rounded-full border-2 border-ligne px-6 py-2.5 font-bold"
      >
        Non
      </button>
      <button
        type="submit"
        className="cursor-pointer rounded-full bg-primaire px-7 py-3 font-extrabold text-white transition hover:bg-primaire-fonce"
      >
        {reprise ? "Oui, voir le corrigé" : "Oui, remettre"}
      </button>
    </div>
  );
}
