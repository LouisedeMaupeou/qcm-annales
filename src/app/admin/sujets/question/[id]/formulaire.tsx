"use client";

import { useActionState, useState } from "react";
import { LETTRES } from "@/lib/modifications-question";
import { formaterMath } from "@/lib/notation-math";
import type { QuestionDuSujet } from "@/lib/sujets-cb";
import { enregistrerSujet, type EtatSujet } from "./actions";

const STATUTS = [
  { valeur: "publie", libelle: "Validée" },
  { valeur: "a_verifier", libelle: "À vérifier" },
  { valeur: "brouillon", libelle: "Brouillon" },
  { valeur: "depubliee", libelle: "Dépubliée" },
];

const champ = "w-full rounded-[14px] border border-ligne bg-white px-4 py-2.5";

export function FormulaireSujet({
  question: q,
  copiesRemises,
}: {
  question: QuestionDuSujet;
  copiesRemises: number;
}) {
  const [etat, action, enCours] = useActionState<EtatSujet, FormData>(enregistrerSujet, {});

  // Champs contrôlés : l'aperçu élève suit la frappe.
  const [enonce, setEnonce] = useState(q.enonce);
  const [enonceCommun, setEnonceCommun] = useState(q.enonceCommun ?? "");
  const [props, setProps] = useState(q.propositions);
  const [correction, setCorrection] = useState(q.correction ?? "");
  const [methode, setMethode] = useState(q.methode ?? "");
  const [aReprendre, setAReprendre] = useState(q.aReprendre ?? "");
  const [vueCorrige, setVueCorrige] = useState(false);
  const [retirerFigure, setRetirerFigure] = useState(false);

  const majProp = (id: string, modif: Partial<(typeof props)[number]>) =>
    setProps((liste) =>
      liste.map((p) => {
        if (p.id === id) return { ...p, ...modif };
        // Choix unique : cocher une réponse décoche les autres.
        if (modif.correcte && q.type === "choix_unique") return { ...p, correcte: false };
        return p;
      }),
    );

  const cleInitiale = q.propositions.map((p) => p.correcte).join();
  const cleChangee = props.map((p) => p.correcte).join() !== cleInitiale;

  return (
    <form action={action} className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,42%)] lg:items-start lg:gap-8">
      <input type="hidden" name="id" value={q.id} />

      <div className="space-y-5">
        {etat.message && (
          <p role="alert" className="rounded-carte bg-negatif/10 p-4 text-sm text-negatif">
            {etat.message}
          </p>
        )}
        {etat.succes && (
          <p role="status" className="rounded-carte bg-positif/10 p-4 text-sm font-bold text-encre">
            {etat.succes}
          </p>
        )}

        <Bloc titre="Énoncé">
          <textarea name="enonce" value={enonce} onChange={(e) => setEnonce(e.target.value)} rows={5} className={champ} />
        </Bloc>

        <Bloc
          titre="Énoncé commun"
          aide={
            q.questionsDuBloc > 1
              ? `Partagé par ${q.questionsDuBloc} questions : le modifier les change toutes.`
              : "Texte affiché au-dessus de la question (texte d'anglais, mise en situation)."
          }
        >
          <textarea name="enonceCommun" value={enonceCommun} onChange={(e) => setEnonceCommun(e.target.value)} rows={4} className={champ} />
        </Bloc>

        <Bloc titre="Figure" aide="PNG, JPEG ou WebP, 5 Mo au plus. Le nouveau fichier remplace l'ancien.">
          {q.figureUrl && !retirerFigure && (
            // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire
            <img src={q.figureUrl} alt="Figure actuelle" className="mb-3 max-h-64 rounded-[10px] border border-ligne bg-white" />
          )}
          <input type="file" name="figure" accept="image/png,image/jpeg,image/webp" className="text-sm" />
          {q.figureUrl && (
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input type="checkbox" name="retirerFigure" checked={retirerFigure} onChange={(e) => setRetirerFigure(e.target.checked)} />
              Retirer la figure
            </label>
          )}
        </Bloc>

        {q.type !== "redaction" && (
          <Bloc
            titre="Propositions"
            aide={
              q.type === "choix_unique"
                ? "Coche l'unique bonne réponse. Sous chaque mauvaise proposition : l'erreur de l'élève qui l'a cochée."
                : "Coche toutes les bonnes réponses. Sous chaque mauvaise proposition : l'erreur de l'élève qui l'a cochée."
            }
          >
            <ul className="space-y-4">
              {props.map((p, i) => (
                <li key={p.id} className={`rounded-[14px] border-2 p-3 ${p.correcte ? "border-positif" : "border-ligne"}`}>
                  <div className="flex items-start gap-3">
                    <span className="mt-2.5 w-5 shrink-0 font-black text-encre">{LETTRES[i]}</span>
                    <textarea
                      name={`texte-${p.id}`}
                      value={p.texte}
                      onChange={(e) => majProp(p.id, { texte: e.target.value })}
                      rows={2}
                      className={champ}
                    />
                    <label className="mt-1.5 flex shrink-0 cursor-pointer items-center gap-2 rounded-full bg-fond-doux px-3.5 py-2 text-sm font-bold">
                      <input
                        type="checkbox"
                        name={`correcte-${p.id}`}
                        checked={p.correcte}
                        onChange={(e) => majProp(p.id, { correcte: e.target.checked })}
                      />
                      {q.type === "vrai_faux" ? "Vrai" : "Bonne"}
                    </label>
                  </div>
                  {!p.correcte && (
                    <label className="mt-2 block pl-8 text-sm">
                      <span className="font-bold">Ton erreur</span>
                      <textarea
                        name={`erreur-${p.id}`}
                        value={p.retroaction ?? ""}
                        onChange={(e) => majProp(p.id, { retroaction: e.target.value })}
                        rows={2}
                        className={`${champ} mt-1`}
                      />
                      <span className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="font-bold">Type d&apos;erreur</span>
                        <select
                          name={`type-${p.id}`}
                          value={p.typeErreur ?? ""}
                          onChange={(e) => majProp(p.id, { typeErreur: e.target.value || null })}
                          className="rounded-[10px] border border-ligne bg-white px-2 py-1"
                        >
                          <option value="">non classée</option>
                          <option value="cours">cours — la notion n&apos;est pas sue</option>
                          <option value="methode">méthode — démarche fausse</option>
                          <option value="calcul">calcul ou inattention</option>
                          <option value="lecture">lecture de l&apos;énoncé</option>
                        </select>
                      </span>
                    </label>
                  )}
                  {/* Une bonne proposition garde son texte d'erreur, masqué : décocher par mégarde ne l'efface pas. */}
                  {p.correcte && <input type="hidden" name={`erreur-${p.id}`} value={p.retroaction ?? ""} />}
                </li>
              ))}
            </ul>
            {cleChangee && (
              <p role="alert" className="mt-3 rounded-[12px] bg-soleil/25 p-3 text-sm font-bold text-encre">
                {copiesRemises > 0
                  ? `Bonne réponse modifiée : à l'enregistrement, ${copiesRemises} copie${copiesRemises > 1 ? "s" : ""} remise${copiesRemises > 1 ? "s" : ""} ser${copiesRemises > 1 ? "ont" : "a"} recorrigée${copiesRemises > 1 ? "s" : ""}.`
                  : "Bonne réponse modifiée : aucune copie remise pour l'instant."}
              </p>
            )}
          </Bloc>
        )}

        <Bloc titre={q.type === "redaction" ? "Réponse attendue et correction" : "Correction"} aide="Ce que l'élève lit dans sa copie corrigée : précis, propre à cette question.">
          <textarea name="correction" value={correction} onChange={(e) => setCorrection(e.target.value)} rows={5} className={champ} />
        </Bloc>

        <Bloc titre="Méthode" aide="Les étapes de résolution, reprises dans le bilan.">
          <textarea name="methode" value={methode} onChange={(e) => setMethode(e.target.value)} rows={3} className={champ} />
        </Bloc>

        <Bloc titre="À reprendre" aide="Le travail conseillé à l'élève qui s'est trompé.">
          <textarea name="aReprendre" value={aReprendre} onChange={(e) => setAReprendre(e.target.value)} rows={2} className={champ} />
        </Bloc>

        <Bloc titre="Classement">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm">
              <span className="font-bold">Chapitre</span>
              <input name="chapitre" defaultValue={q.chapitre} required className={`${champ} mt-1`} />
            </label>
            <label className="text-sm">
              <span className="font-bold">Sous-chapitre</span>
              <input name="sousChapitre" defaultValue={q.sousChapitre ?? ""} className={`${champ} mt-1`} />
            </label>
            <label className="text-sm">
              <span className="font-bold">Statut</span>
              <select name="statut" defaultValue={q.statut} className={`${champ} mt-1`}>
                {STATUTS.map((s) => (
                  <option key={s.valeur} value={s.valeur}>
                    {s.libelle}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Bloc>

        <button
          type="submit"
          disabled={enCours}
          className="rounded-full bg-primaire px-6 py-3 font-extrabold text-white disabled:opacity-60"
        >
          {enCours ? "Enregistrement…" : "Enregistrer"}
        </button>
      </div>

      {/* Aperçu : ce que voit l'élève en composition, ou dans sa copie corrigée. */}
      <aside className="mt-8 rounded-carte border border-ligne bg-fond-doux/40 p-5 lg:sticky lg:top-6 lg:mt-0 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto">
        <div className="mb-4 flex gap-2 text-sm">
          {[
            { corrige: false, libelle: "Vue élève" },
            { corrige: true, libelle: "Vue corrigé" },
          ].map((v) => (
            <button
              key={v.libelle}
              type="button"
              onClick={() => setVueCorrige(v.corrige)}
              className={`rounded-full px-3.5 py-1.5 font-bold ${
                vueCorrige === v.corrige ? "bg-primaire text-white" : "bg-white text-encre"
              }`}
            >
              {v.libelle}
            </button>
          ))}
        </div>

        {enonceCommun.trim() && (
          <p className="mb-4 rounded-[12px] bg-white p-3 text-[0.92rem] leading-relaxed whitespace-pre-line">
            {formaterMath(enonceCommun)}
          </p>
        )}
        {q.documents.length > 0 && (
          <p className="mb-3 text-[0.8rem] opacity-70">
            {`+ ${q.documents.length} document${q.documents.length > 1 ? "s" : ""} au dossier`}
          </p>
        )}
        {enonce.trim() && <p className="mb-3 whitespace-pre-line">{formaterMath(enonce)}</p>}
        {q.figureUrl && !retirerFigure && (
          // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire
          <img src={q.figureUrl} alt="Figure" className="mb-3 w-full rounded-[10px] border border-ligne bg-white" />
        )}

        {q.type === "redaction" ? (
          <p className="rounded-[12px] border-2 border-dashed border-ligne bg-white p-3 text-sm opacity-75">
            Réponse rédigée par l&apos;élève.
          </p>
        ) : (
          <ul className="space-y-2">
            {props.map((p, i) => {
              const bonne = vueCorrige && p.correcte;
              return (
                <li key={p.id} className={`rounded-[12px] border-2 bg-white p-2.5 text-[0.92rem] ${bonne ? "border-positif" : "border-ligne"}`}>
                  <strong className="mr-2 text-encre">{`${LETTRES[i]}.`}</strong>
                  {formaterMath(p.texte)}
                  {bonne && <span className="ml-2 text-[0.8rem] font-extrabold text-positif">bonne réponse</span>}
                  {vueCorrige && !p.correcte && p.retroaction?.trim() && (
                    <span className="mt-1.5 block border-t border-ligne pt-1.5 text-[0.85rem]">
                      <strong className="text-negatif">Ton erreur : </strong>
                      {formaterMath(p.retroaction)}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {vueCorrige && (
          <div className="mt-4 space-y-2.5 text-[0.9rem]">
            {[
              { titre: "Correction", texte: correction },
              { titre: "Méthode", texte: methode },
              { titre: "À reprendre", texte: aReprendre },
            ]
              .filter((r) => r.texte.trim())
              .map((r) => (
                <div key={r.titre}>
                  <p className="font-extrabold text-encre">{r.titre}</p>
                  <p className="whitespace-pre-line">{formaterMath(r.texte)}</p>
                </div>
              ))}
          </div>
        )}
      </aside>
    </form>
  );
}

function Bloc({ titre, aide, children }: { titre: string; aide?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-carte border border-ligne p-5">
      <h2 className="mb-1 text-lg font-extrabold">{titre}</h2>
      {aide && <p className="mb-3 text-[0.85rem] opacity-75">{aide}</p>}
      {children}
    </section>
  );
}
