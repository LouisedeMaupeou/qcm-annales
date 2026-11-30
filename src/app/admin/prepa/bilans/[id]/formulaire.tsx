"use client";

import { useActionState } from "react";
import type { BilanAssemble } from "@/lib/bilans-generation";
import {
  CHAMPS_COLONNE,
  clePoint,
  cleFauteSection,
  LIBELLE_AVIS,
  type ChampColonne,
  type Retouches,
} from "@/lib/bilan-cb";
import {
  enregistrerBilan,
  envoyerBilan,
  validerBilan,
  type EtatBilan,
} from "../actions";

const RUBRIQUES = [
  // Commentaires ajoutés sous les listes calculées du tableau (V11).
  { cle: "forces", libelle: "Acquis — commentaire" },
  { cle: "ameliorations", libelle: "À reprendre — commentaire" },
  { cle: "methode", libelle: "Méthode" },
  { cle: "conseils", libelle: "Conseils de reprise" },
] as const;

export function FormulaireBilan({
  bilanId,
  bilan,
}: {
  bilanId: string;
  bilan: BilanAssemble;
}) {
  const [etat, action, enCours] = useActionState<EtatBilan, FormData>(
    enregistrerBilan,
    {},
  );

  const valide = bilan.statut === "valide" || bilan.statut === "envoye";
  const envoye = bilan.statut === "envoye";

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black">
            {bilan.eleve.prenom} {bilan.eleve.nom}
          </h1>
          <p className="text-sm opacity-75">
            {bilan.session}
            {bilan.cohorte && ` · ${bilan.cohorte.nom}`} · état : {bilan.statut}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <a
            href={`/admin/prepa/bilans/${bilanId}/pdf`}
            target="_blank"
            rel="noreferrer"
            className="cursor-pointer rounded-full border-2 border-ligne px-6 py-2.5 font-bold text-encre no-underline transition hover:bg-fond-doux"
          >
            Voir le PDF
          </a>
          {!valide && (
            <form action={validerBilan}>
              <input type="hidden" name="bilanId" value={bilanId} />
              <button
                type="submit"
                disabled={bilan.bloqueParCorrection}
                title={
                  bilan.bloqueParCorrection
                    ? "Une copie de cette session attend encore une correction."
                    : undefined
                }
                className="cursor-pointer rounded-full border-2 border-primaire px-6 py-2.5 font-extrabold text-primaire transition hover:bg-fond-doux disabled:cursor-not-allowed disabled:opacity-40"
              >
                Valider le bilan
              </button>
            </form>
          )}
          {valide && !envoye && (
            <form action={envoyerBilan}>
              <input type="hidden" name="bilanId" value={bilanId} />
              <button
                type="submit"
                className="cursor-pointer rounded-full bg-primaire px-7 py-3 font-extrabold text-white transition hover:bg-primaire-fonce"
              >
                Envoyer à l&apos;élève et au parent
              </button>
            </form>
          )}
          {/* Test, ou renvoi après une correction : l'élève seul. L'envoi lève
              l'embargo de la même façon (copie corrigée, reprises, bilan en ligne). */}
          {valide && (
            <form action={envoyerBilan}>
              <input type="hidden" name="bilanId" value={bilanId} />
              <input type="hidden" name="eleveSeulement" value="oui" />
              <button
                type="submit"
                className="cursor-pointer rounded-full border-2 border-primaire px-6 py-2.5 font-extrabold text-primaire transition hover:bg-fond-doux"
              >
                {envoye ? "Renvoyer à l'élève seulement" : "Envoyer à l'élève seulement"}
              </button>
            </form>
          )}
          {envoye && (
            <span className="rounded-full bg-primaire/10 px-4 py-2 text-sm font-bold text-primaire-fonce">
              Envoyé le{" "}
              {bilan.envoyeLe &&
                new Date(bilan.envoyeLe).toLocaleDateString("fr-FR", {
                  dateStyle: "long",
                })}
            </span>
          )}
        </div>
      </div>

      {bilan.bloqueParCorrection && (
        <p
          role="alert"
          className="mb-6 rounded-carte border-2 border-soleil bg-soleil/10 p-4 text-sm"
        >
          Une copie de cette session n&apos;est pas entièrement corrigée. Le bilan
          reste consultable, mais il ne peut pas être validé tant que des réponses
          attendent une note —{" "}
          <Lien href="/admin/prepa/correction">ouvrir la file de correction</Lien>.
        </p>
      )}

      {!bilan.eleve.emailParent && (
        <p className="mb-6 rounded-carte bg-fond-doux p-4 text-sm">
          Aucune adresse parent sur cette fiche : le bilan ne partira qu&apos;à
          l&apos;élève.
        </p>
      )}

      <form action={action} className="space-y-6">
        <input type="hidden" name="bilanId" value={bilanId} />

        {etat.message && (
          <p role="alert" className="rounded-carte bg-negatif/10 p-4 text-sm text-negatif">
            {etat.message}
          </p>
        )}
        {etat.succes && (
          <p className="rounded-carte bg-primaire/10 p-4 text-sm font-bold text-primaire-fonce">
            {etat.succes}
          </p>
        )}

        <section className="rounded-carte border border-ligne p-5">
          <label
            htmlFor="enQuelquesMots"
            className="mb-1.5 block font-extrabold text-encre"
          >
            En quelques mots
          </label>
          <p className="mb-2 text-sm opacity-75">
            Pré-rempli à partir des chiffres, en alinéas. À reformuler : ce texte
            est la première chose que lira la famille. Vider le champ revient au
            texte calculé.
          </p>
          <input type="hidden" name="enQuelquesMotsCalcule" value={bilan.enQuelquesMotsCalcule} />
          <textarea
            id="enQuelquesMots"
            name="enQuelquesMots"
            defaultValue={bilan.enQuelquesMots}
            rows={12}
            className="w-full rounded-[14px] border border-ligne bg-white px-4 py-3"
          />
        </section>

        <section className="rounded-carte border border-ligne p-5">
          <label htmlFor="commentaireProfs" className="mb-1.5 block font-extrabold text-encre">
            Le mot des professeurs
          </label>
          <textarea
            id="commentaireProfs"
            name="commentaireProfs"
            defaultValue={bilan.commentaireProfs ?? ""}
            rows={4}
            placeholder="Affiché sous « En quelques mots »."
            className="w-full rounded-[14px] border border-ligne bg-white px-4 py-3"
          />
          <label htmlFor="avis" className="mt-4 mb-1.5 block font-extrabold text-encre">
            Prêt pour le concours ?
          </label>
          <select
            id="avis"
            name="avis"
            defaultValue={bilan.avisChoisi ?? ""}
            className="w-full max-w-md rounded-[14px] border border-ligne bg-white px-4 py-3"
          >
            <option value="">
              Suggestion : {bilan.avisSuggere ? LIBELLE_AVIS[bilan.avisSuggere] : "—"} (d&apos;après la moyenne)
            </option>
            <option value="pret">{LIBELLE_AVIS.pret}</option>
            <option value="presque_pret">{LIBELLE_AVIS.presque_pret}</option>
            <option value="pas_encore_pret">{LIBELLE_AVIS.pas_encore_pret}</option>
          </select>
          <p className="mt-1.5 text-[0.8rem] opacity-70">
            Suggestion : prêt à partir de 12 de moyenne aux écrits, presque prêt à partir
            de 8. Le choix du professeur l&apos;emporte.
          </p>
        </section>

        {bilan.colonnes.map((c) => (
          <section key={c.epreuveCbId} className="rounded-carte border border-ligne p-5">
            <h2 className="mb-1 font-extrabold text-encre">
              {c.concours} — {c.matiere}
            </h2>
            <p className="mb-4 text-sm opacity-75">
              {c.absent
                ? "Copie non remise."
                : `${c.noteSur20}/20 · moyenne du groupe ${c.moyenneGroupe ?? "—"} · rang ${c.rang}/${c.participants} · ${c.nbBonnes} justes, ${c.nbFausses} fausses, ${c.nbAbstentions} sans réponse`}
            </p>

            <div className="grid gap-4 lg:grid-cols-2">
              {RUBRIQUES.map((r) => (
                <div key={r.cle}>
                  <label
                    htmlFor={`texte-${c.epreuveCbId}-${r.cle}`}
                    className="mb-1.5 block text-sm font-bold text-encre"
                  >
                    {r.libelle}
                  </label>
                  <textarea
                    id={`texte-${c.epreuveCbId}-${r.cle}`}
                    name={`texte-${c.epreuveCbId}-${r.cle}`}
                    defaultValue={c[r.cle]}
                    rows={4}
                    className="w-full rounded-[14px] border border-ligne bg-white px-4 py-2.5 text-sm"
                  />
                </div>
              ))}
            </div>
            <ChiffresColonne
              epreuveCbId={c.epreuveCbId}
              calcule={bilan.calcule.colonnes.find((x) => x.epreuveCbId === c.epreuveCbId)}
              retouche={bilan.retouches.colonnes?.[c.epreuveCbId]}
            />
          </section>
        ))}

        <RetouchesPlan plan={bilan.calcule.plan} retouches={bilan.retouches} />

        <RetouchesSuivi suivi={bilan.calcule.suivi} retouches={bilan.retouches} />

        <button
          type="submit"
          disabled={enCours}
          className={`cursor-pointer rounded-full px-7 py-3 font-extrabold text-white transition disabled:cursor-wait disabled:opacity-60 ${
            etat.succes ? "bg-positif" : "bg-primaire hover:bg-primaire-fonce"
          }`}
        >
          {enCours ? "Enregistrement…" : etat.succes ? "✓ Bilan enregistré" : "Enregistrer le bilan"}
        </button>
      </form>
    </>
  );
}

const LIBELLES_CHIFFRES: Record<ChampColonne, string> = {
  noteSur20: "Note /20",
  moyenneGroupe: "Moy. groupe",
  rang: "Place",
  participants: "Participants",
  nbQuestions: "Questions",
  nbBonnes: "Réussies",
  nbFausses: "Ratées",
  nbAbstentions: "Sans réponse",
};

const virgule = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : String(n).replace(".", ",");

/**
 * Retouche des chiffres d'une épreuve : vide, la valeur calculée ; rempli, la
 * valeur saisie la remplace dans le bilan. La copie, elle, ne change pas.
 */
function ChiffresColonne({
  epreuveCbId,
  calcule,
  retouche,
}: {
  epreuveCbId: string;
  calcule: BilanAssemble["colonnes"][number] | undefined;
  retouche: Partial<Record<ChampColonne, number>> | undefined;
}) {
  const nb = retouche ? Object.keys(retouche).length : 0;
  return (
    <details className="mt-4 rounded-[14px] bg-fond-doux p-4" open={nb > 0}>
      <summary className="cursor-pointer text-sm font-bold text-encre">
        Retoucher les chiffres{nb > 0 ? ` — ${nb} retouché${nb > 1 ? "s" : ""}` : ""}
      </summary>
      <p className="mt-2 mb-3 text-[0.8rem] opacity-75">
        En cas d&apos;erreur ou de donnée fausse. Vide : la valeur calculée. La note de la
        copie et le classement des autres élèves ne changent pas.
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {CHAMPS_COLONNE.map((champ) => {
          const valeur = retouche?.[champ];
          return (
            <label key={champ} className="text-[0.8rem]">
              <span className="mb-1 block font-bold text-encre">
                {LIBELLES_CHIFFRES[champ]}
                {valeur !== undefined && <span className="ml-1 text-negatif">· retouché</span>}
              </span>
              <input
                type="text"
                inputMode="decimal"
                name={`rc|${epreuveCbId}|${champ}`}
                defaultValue={valeur === undefined ? "" : virgule(valeur)}
                placeholder={virgule(calcule?.[champ] as number | null | undefined)}
                className="w-full rounded-[10px] border border-ligne bg-white px-3 py-1.5"
              />
              <span className="mt-0.5 block opacity-60">
                calculé : {virgule(calcule?.[champ] as number | null | undefined)}
              </span>
            </label>
          );
        })}
      </div>
    </details>
  );
}

/**
 * Retouches du plan de travail : un commentaire par section ; par point, un
 * intitulé, un nombre de fautes, un commentaire, ou le masquer ; et masquer
 * une faute précise (question mal corrigée).
 */
function RetouchesPlan({
  plan,
  retouches,
}: {
  plan: BilanAssemble["calcule"]["plan"];
  retouches: Retouches;
}) {
  if (plan.length === 0) return null;
  const masquees = new Set(retouches.fautesMasquees ?? []);
  const champ = "w-full rounded-[10px] border border-ligne bg-white px-3 py-1.5 text-sm";
  return (
    <section className="rounded-carte border border-ligne p-5">
      <h2 className="mb-1 font-extrabold text-encre">Plan de travail — retouches</h2>
      <p className="mb-4 text-sm opacity-75">
        Ajouter un commentaire, renommer ou masquer un point, corriger son nombre de fautes,
        masquer une question mal corrigée. Vide : le plan calculé.
      </p>
      <div className="space-y-5">
        {plan.map((e) => (
          <details key={e.epreuve} className="rounded-[14px] border border-ligne p-4">
            <summary className="cursor-pointer font-bold text-encre">{e.epreuve}</summary>
            <label className="mt-3 block text-sm">
              <span className="mb-1 block font-bold text-encre">Commentaire en tête de section</span>
              <textarea
                name={`rs|${encodeURIComponent(e.epreuve)}`}
                defaultValue={retouches.sections?.[e.epreuve]?.commentaire ?? ""}
                rows={2}
                className={champ}
              />
            </label>
            <div className="mt-4 space-y-4">
              {[...e.points, ...e.autresPoints].map((p) => {
                const cle = clePoint(e.epreuve, p.libelle);
                const r = retouches.points?.[cle];
                const nom = (c: string) => `rp|${encodeURIComponent(cle)}|${c}`;
                return (
                  <div key={cle} className="rounded-[12px] bg-fond-doux p-3">
                    <div className="grid gap-3 sm:grid-cols-[1fr_7rem_auto] sm:items-end">
                      <label className="text-[0.8rem]">
                        <span className="mb-1 block font-bold text-encre">Intitulé</span>
                        <input name={nom("libelle")} defaultValue={r?.libelle ?? ""} placeholder={p.libelle} className={champ} />
                      </label>
                      <label className="text-[0.8rem]">
                        <span className="mb-1 block font-bold text-encre">Fautes (calc. {p.fautes})</span>
                        <input
                          name={nom("fautes")}
                          inputMode="numeric"
                          defaultValue={r?.fautes ?? ""}
                          placeholder={String(p.fautes)}
                          className={champ}
                        />
                      </label>
                      <label className="flex items-center gap-2 pb-1.5 text-sm font-bold text-negatif">
                        <input type="checkbox" name={nom("masque")} defaultChecked={r?.masque === true} className="size-4" />
                        Masquer
                      </label>
                    </div>
                    <label className="mt-2 block text-[0.8rem]">
                      <span className="mb-1 block font-bold text-encre">Commentaire</span>
                      <input name={nom("commentaire")} defaultValue={r?.commentaire ?? ""} className={champ} />
                    </label>
                    {p.toutes.length > 0 && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-[0.8rem] font-bold text-primaire">
                          Masquer une question mal corrigée ({p.toutes.length})
                        </summary>
                        <ul className="mt-2 space-y-1 text-[0.8rem]">
                          {p.toutes.map((f) => {
                            const valeur = cleFauteSection(e.epreuve, f);
                            return (
                              <li key={valeur}>
                                <label className="flex items-start gap-2">
                                  <input
                                    type="checkbox"
                                    name="rf"
                                    value={encodeURIComponent(valeur)}
                                    defaultChecked={masquees.has(valeur)}
                                    className="mt-0.5 size-4"
                                  />
                                  <span>
                                    {f.source ? `${f.source}, question ${f.numero}` : `Question ${f.numero}`}
                                    {f.sansReponse ? " · sans réponse" : ""}
                                    {f.notion ? ` · ${f.notion}` : ""}
                                  </span>
                                </label>
                              </li>
                            );
                          })}
                        </ul>
                      </details>
                    )}
                  </div>
                );
              })}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

/**
 * « Le suivi en classe » : les fiches cochées « Au bilan » par les
 * professeurs. La responsable peut en masquer une ou en reformuler les textes
 * avant l'envoi ; un texte inchangé suit les corrections du professeur.
 */
function RetouchesSuivi({
  suivi,
  retouches,
}: {
  suivi: BilanAssemble["calcule"]["suivi"];
  retouches: BilanAssemble["retouches"];
}) {
  if (suivi.length === 0) {
    return (
      <section className="rounded-carte border border-dashed border-ligne p-5 text-sm">
        <h2 className="mb-1 font-extrabold text-encre">Le suivi en classe</h2>
        Aucune fiche « Au bilan » dans les comptes rendus publiés des huit semaines
        précédant la session : la section n&apos;apparaît pas dans le bilan.
      </section>
    );
  }
  const CHAMPS = [
    { cle: "pointFort", libelle: "Point fort" },
    { cle: "aTravailler", libelle: "À travailler en priorité" },
    { cle: "objectif", libelle: "Objectif" },
  ] as const;
  return (
    <section className="rounded-carte border border-ligne p-5">
      <h2 className="mb-1 font-extrabold text-encre">Le suivi en classe</h2>
      <p className="mb-4 text-[0.85rem] opacity-75">
        Repris des comptes rendus de la semaine. Masque une matière ou reformule ses textes ;
        les critères, absences et retards viennent tels quels du professeur.
      </p>
      <div className="space-y-5">
        {suivi.map((f) => {
          const cle = encodeURIComponent(f.matiere);
          const r = retouches.suivi?.[f.matiere] ?? {};
          return (
            <div key={f.matiere} className="rounded-[14px] bg-fond-doux/60 p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
                <p className="font-bold text-encre">
                  {`${f.matiere} · ${f.criteres.map((c) => `${c.critere} ${c.niveau.toLowerCase()}`).join(", ") || "sans critère"}`}
                </p>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name={`ru|${cle}|masque`} defaultChecked={r.masque} />
                  Ne pas mettre au bilan
                </label>
              </div>
              <div className="grid gap-2 md:grid-cols-3">
                {CHAMPS.map((c) => (
                  <label key={c.cle} className="text-[0.8rem]">
                    <span className="font-bold">{c.libelle}</span>
                    <input type="hidden" name={`ruo|${cle}|${c.cle}`} value={f[c.cle] ?? ""} />
                    <textarea
                      name={`ru|${cle}|${c.cle}`}
                      defaultValue={r[c.cle] ?? f[c.cle] ?? ""}
                      rows={2}
                      className="mt-1 w-full rounded-[12px] border border-ligne bg-white px-3 py-2 text-sm"
                    />
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Lien({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="font-bold text-primaire">
      {children}
    </a>
  );
}
