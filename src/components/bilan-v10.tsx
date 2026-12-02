import localFont from "next/font/local";
import {
  cleFaute,
  constatsEpreuve,
  diagnosticParMatiere,
  LIBELLE_AVIS,
  LIBELLE_NIVEAU,
  RELEVE_DE,
  pointsPerdus,
  type PointAnalyse,
} from "@/lib/bilan-cb";
import type { BilanAssemble } from "@/lib/bilans-generation";
import Link from "next/link";
import { refaire } from "@/app/concours-blancs/reprise/actions";

/**
 * Bilan de session, à l'écran (élève, parent, back-office).
 *
 * V11 (retours de la responsable des prépas, novembre 2026), même structure
 * que le PDF (`bilan-pdf.tsx`), qui doit évoluer avec lui : « En quelques
 * mots », puis un tableau de synthèse — une ligne par épreuve, note, moyenne
 * du groupe, place, questions attendues / réussies / ratées / sans réponse,
 * acquis et points à reprendre —, puis le plan de travail, et les oraux en
 * dernier. Toutes les filières voient le même détail.
 *
 * Une différence assumée avec le PDF : ici, chaque point du plan déplie
 * toutes ses fautes. Le PDF s'en tient aux exemples et renvoie à cette page.
 */

// Rubik, la police du bilan (retours de la responsable des prépas) — mêmes
// fichiers que le PDF, servis depuis notre domaine par next/font.
const rubik = localFont({
  src: [
    { path: "../lib/polices/rubik-latin-400-normal.woff", weight: "400" },
    { path: "../lib/polices/rubik-latin-500-normal.woff", weight: "500" },
    { path: "../lib/polices/rubik-latin-700-normal.woff", weight: "700" },
    { path: "../lib/polices/rubik-latin-800-normal.woff", weight: "800" },
  ],
  display: "swap",
});

const virgule = (n: number | null) => (n === null ? "—" : String(n).replace(".", ","));

/** La même échelle que le PDF : rouge sous 8, vert à partir de 15. */
const couleurNote = (n: number | null) =>
  n === null ? "text-encre/50" : n >= 15 ? "text-positif" : n >= 8 ? "text-primaire" : "text-negatif";

export function BilanV10({
  bilan,
  liensEleve = false,
}: {
  bilan: BilanAssemble;
  /**
   * Bilan vu par l'élève : chaque épreuve mène à sa copie corrigée et à sa
   * reprise (retour de la responsable). Pas dans le back-office.
   */
  liensEleve?: boolean;
}) {
  return (
    <article className={`bilan-v10 space-y-8 ${rubik.className}`}>
      {/* Bleu nuit, plus sobre que le bleu de l'application : c'est un
          document envoyé aux familles (retour de la responsable). */}
      <header className="rounded-[8px] bg-[#1F3A63] px-6 py-6 text-white">
        <p className="text-[0.72rem] font-medium tracking-[.14em] uppercase opacity-75">
          Bilan des concours blancs
        </p>
        <h1 className="text-[clamp(1.5rem,4vw,2rem)] font-bold text-white">
          {bilan.eleve.prenom} {bilan.eleve.nom}
        </h1>
        <p className="opacity-90">
          {bilan.session}
          {bilan.cohorte && ` · ${bilan.cohorte.nom}`}
        </p>
      </header>

      {/* Trois parties (02/12/2026) : diagnostic, résultats, analyse des
          fautes. La famille reçoit les deux premières en PDF ; l'élève a
          les trois ici. Même contenu que bilan-pdf.tsx pour les parties 1 et 2. */}
      <SectionDiagnostic bilan={bilan} />

      <section className="space-y-4">
        <TitrePartie numero={2} titre="Tes résultats" />
        <TableauResultats colonnes={bilan.colonnes} liens={liensEleve} />
        <p className="text-[0.8rem] opacity-70">
          Note sur 20, en vert à partir de 15, en rouge sous 8. Place : ton rang parmi les élèves du
          groupe qui ont composé. Acquis : réussites sur questions posées. À reprendre : nombre de
          fautes.
        </p>
        <CommentairesEpreuves colonnes={bilan.colonnes} />
        {bilan.oraux.oraux.length > 0 && <SectionOraux oraux={bilan.oraux} />}
        {bilan.suiviEnClasse.length > 0 && <SectionSuivi suivi={bilan.suiviEnClasse} />}
      </section>

      {bilan.plan.length > 0 && (
        <PlanDeTravail plan={bilan.plan} colonnes={liensEleve ? bilan.colonnes : []} />
      )}
    </article>
  );
}

type Colonne = BilanAssemble["colonnes"][number];

function TitrePartie({ numero, titre }: { numero: number; titre: string }) {
  return (
    <h2 className="flex items-center gap-2.5 text-lg font-extrabold text-encre">
      <span className="rounded-[6px] bg-[#1F3A63] px-2 py-0.5 text-[0.8rem] text-white">{numero}</span>
      {titre}
    </h2>
  );
}

const TEINTE_NIVEAU = {
  solide: { pastille: "bg-positif/15 text-positif", barre: "bg-positif" },
  fragile: { pastille: "bg-soleil/30 text-encre", barre: "bg-soleil" },
  insuffisant: { pastille: "bg-negatif/10 text-negatif", barre: "bg-negatif" },
} as const;

/**
 * Partie 1, le diagnostic : l'avis et sa justification (« En quelques
 * mots »), le niveau par matière avec ses chapitres à reprendre d'abord, ce
 * qui a coûté des points, et le mot des professeurs.
 */
function SectionDiagnostic({ bilan }: { bilan: BilanAssemble }) {
  const matieres = diagnosticParMatiere(bilan.plan);
  const perdus = pointsPerdus(bilan.colonnes);
  return (
    <section className="space-y-4">
      <TitrePartie numero={1} titre="Diagnostic" />
      <div className="flex flex-wrap items-start gap-4 rounded-[8px] border border-ligne p-5">
        {bilan.avis && (
          <span className="rounded-[6px] bg-[#1F3A63] px-3 py-1.5 text-[0.9rem] font-bold text-white">
            {LIBELLE_AVIS[bilan.avis]}
          </span>
        )}
        <p className="min-w-[16rem] flex-1 whitespace-pre-line text-encre">{bilan.enQuelquesMots}</p>
      </div>
      {matieres.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {matieres.map((m) => (
            <div key={m.matiere} className="rounded-[8px] border border-ligne p-4">
              <p className="font-bold text-encre">{m.matiere}</p>
              <span className={`mt-1 inline-block rounded-[5px] px-2 py-0.5 text-[0.78rem] font-bold ${TEINTE_NIVEAU[m.niveau].pastille}`}>
                {LIBELLE_NIVEAU[m.niveau]}
              </span>
              <div className="my-2 h-1.5 rounded-full bg-fond-doux">
                <div className={`h-1.5 rounded-full ${TEINTE_NIVEAU[m.niveau].barre}`} style={{ width: `${(m.justes / m.posees) * 100}%` }} />
              </div>
              <p className="text-[0.8rem] opacity-70">{`${m.justes} bonnes réponses sur ${m.posees} (${Math.round((m.justes / m.posees) * 100)} %)`}</p>
              {m.priorites.length > 0 && (
                <p className="mt-1.5 text-[0.85rem]">
                  <strong>À reprendre d&apos;abord :</strong> {m.priorites.join(", ").toLowerCase()}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
      {perdus && (
        <div className="rounded-[8px] border border-ligne p-4">
          <p className="mb-1 font-bold text-encre">Ce qui t&apos;a coûté des points</p>
          <p className="text-[0.92rem]">{perdus}</p>
        </div>
      )}
      {bilan.commentaireProfs && (
        <div className="rounded-[8px] border-l-4 border-[#2B4A7A] bg-fond-doux p-4">
          <p className="mb-1 text-[0.72rem] font-bold tracking-[.1em] text-[#1F3A63] uppercase">
            Le mot des professeurs
          </p>
          <p className="whitespace-pre-line text-encre">{bilan.commentaireProfs}</p>
        </div>
      )}
    </section>
  );
}

/**
 * Le tableau de synthèse : une ligne par épreuve, comme le PDF.
 *
 * Sur un écran étroit, il défile horizontalement plutôt que de comprimer les
 * listes d'acquis et de points à reprendre jusqu'à l'illisible.
 */
/** « Copie corrigée » et « Refaire » d'une épreuve, pour l'élève. */
function LiensEpreuve({ colonne, libelle }: { colonne: Colonne; libelle?: string }) {
  return (
    <div className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8rem] font-bold">
      {libelle && <span className="text-encre">{libelle} :</span>}
      {!colonne.absent && (
        <Link href={`/concours-blancs/${colonne.epreuveCbId}/corrige`} className="text-[#2B4A7A] underline">
          Copie corrigée
        </Link>
      )}
      <form action={refaire} className="inline">
        <input type="hidden" name="epreuveId" value={colonne.epreuveCbId} />
        <button type="submit" className="cursor-pointer text-[#2B4A7A] underline">
          Refaire
        </button>
      </form>
    </div>
  );
}

function TableauResultats({ colonnes, liens = false }: { colonnes: Colonne[]; liens?: boolean }) {
  const th = "px-2 py-2.5 text-[0.72rem] font-bold text-white";
  return (
    <div className="overflow-x-auto rounded-carte border border-ligne">
      <table className="w-full min-w-[820px] border-collapse text-[0.85rem]">
        <thead className="bg-encre">
          <tr>
            <th className={`${th} text-left`}>Épreuve</th>
            <th className={th}>Note</th>
            <th className={th}>Moy. groupe</th>
            <th className={th}>Place</th>
            <th className={th}>Questions</th>
            <th className={th}>Réussies</th>
            <th className={th}>Ratées</th>
            <th className={th}>Sans rép.</th>
            <th className={`${th} text-left`}>Acquis</th>
            <th className={`${th} text-left`}>À reprendre (faux &gt; 2 fois)</th>
          </tr>
        </thead>
        <tbody>
          {colonnes.map((c, i) => (
            <tr key={c.epreuveCbId} className={`border-t border-ligne ${i % 2 ? "bg-fond-doux" : "bg-white"}`}>
              <td className="px-2 py-2.5 align-middle">
                <span className="block text-[0.68rem] tracking-[.06em] uppercase opacity-60">
                  {c.concours}
                </span>
                <span className="font-bold text-encre">{c.matiere}</span>
                {liens && (
                  <div className="mt-1">
                    <LiensEpreuve colonne={c} />
                  </div>
                )}
              </td>
              {c.absent ? (
                <td colSpan={7} className="px-2 text-center opacity-60">
                  Non composée
                </td>
              ) : (
                <>
                  <td className="px-2 text-center">
                    <span className={`text-xl font-extrabold ${couleurNote(c.noteSur20)}`}>
                      {virgule(c.noteSur20)}
                    </span>
                    <span className="text-[0.7rem] opacity-60">/20</span>
                  </td>
                  <td className="px-2 text-center tabular-nums">{virgule(c.moyenneGroupe)}</td>
                  <td className="px-2 text-center tabular-nums">
                    {c.rang === null ? "—" : `${c.rang}/${c.participants}`}
                  </td>
                  <td className="px-2 text-center tabular-nums">{c.nbQuestions}</td>
                  <td className="px-2 text-center font-bold text-positif tabular-nums">{c.nbBonnes}</td>
                  <td className="px-2 text-center font-bold text-negatif tabular-nums">{c.nbFausses}</td>
                  <td className="px-2 text-center tabular-nums opacity-60">{c.nbAbstentions}</td>
                </>
              )}
              <td className="px-2 py-2.5 align-middle">
                <ListePoints
                  points={c.forcesPoints}
                  couleur="text-positif"
                  mesure={(p) => `${p.justes}/${p.posees}`}
                  commentaire={c.forces}
                />
              </td>
              <td className="px-2 py-2.5 align-middle">
                <ListePoints
                  points={c.ameliorationsPoints}
                  couleur="text-negatif"
                  mesure={(p) => String(p.fausses)}
                  commentaire={c.ameliorations}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ListePoints({
  points,
  couleur,
  mesure,
  commentaire,
}: {
  points: PointAnalyse[];
  couleur: string;
  mesure: (p: PointAnalyse) => string;
  commentaire: string;
}) {
  if (points.length === 0 && !commentaire.trim()) return <span className="opacity-40">—</span>;
  return (
    <div className="text-[0.82rem]">
      <ul className="space-y-0.5">
        {points.map((p) => (
          <li key={`${p.domaine}-${p.libelle}`}>
            <span className={couleur}>• </span>
            <span className="text-encre">{p.libelle}</span>{" "}
            <span className={`font-bold ${couleur}`}>{mesure(p)}</span>
          </li>
        ))}
      </ul>
      {commentaire.trim() && <p className="mt-1 whitespace-pre-line">{commentaire.trim()}</p>}
    </div>
  );
}

/** Les commentaires de méthode et de reprise, quand la responsable en a écrit. */
function CommentairesEpreuves({ colonnes }: { colonnes: Colonne[] }) {
  const avec = colonnes.filter((c) => c.methode.trim() || c.conseils.trim());
  if (avec.length === 0) return null;
  return (
    <dl className="mt-4 space-y-2 text-[0.9rem]">
      {avec.map((c) => (
        <div key={c.epreuveCbId}>
          <dt className="font-bold text-encre">{c.matiere}</dt>
          {c.methode.trim() && (
            <dd>
              <span className="font-bold text-primaire-fonce">Méthode : </span>
              {c.methode.trim()}
            </dd>
          )}
          {c.conseils.trim() && (
            <dd>
              <span className="font-bold text-primaire-fonce">Conseils : </span>
              {c.conseils.trim()}
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

/**
 * Section « Oraux blancs », placée après les résultats des écrits.
 *
 * Chaque oral montre le détail de sa grille — le jury note item par item, la
 * famille doit pouvoir lire la même chose — puis les trois retours libres. La
 * note globale n'est affichée que lorsque toutes les épreuves qui pèsent sont
 * notées : une moyenne calculée sur la moitié des oraux induirait en erreur.
 */
function SectionSuivi({ suivi }: { suivi: BilanAssemble["suiviEnClasse"] }) {
  return (
    <section className="space-y-4">
      <h2 className="text-sm font-extrabold tracking-[.08em] text-[#1F3A63] uppercase">Le suivi en classe</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {suivi.map((f) => (
          <article key={f.matiere} className="rounded-[8px] border border-ligne p-5">
            <h3 className="mb-2 font-extrabold text-encre">{f.matiere}</h3>
            {f.criteres.length > 0 && (
              <p className="mb-2 flex flex-wrap gap-1.5 text-[0.8rem]">
                {f.criteres.map((c) => (
                  <span key={c.critere} className="rounded-full bg-fond-doux px-2.5 py-0.5">
                    {`${c.critere} : ${c.niveau.toLowerCase()}`}
                  </span>
                ))}
              </p>
            )}
            {(f.absences > 0 || f.retards > 0) && (
              <p className="mb-2 text-[0.8rem] opacity-75">
                {[
                  f.absences > 0 ? `${f.absences} absence${f.absences > 1 ? "s" : ""}` : null,
                  f.retards > 0 ? `${f.retards} retard${f.retards > 1 ? "s" : ""}` : null,
                ]
                  .filter(Boolean)
                  .join(", ") + " la semaine du compte rendu"}
              </p>
            )}
            <dl className="space-y-1.5 text-[0.92rem]">
              {[
                { t: "Point fort", v: f.pointFort, c: "text-positif" },
                { t: "À travailler", v: f.aTravailler, c: "text-negatif" },
                { t: "Objectif", v: f.objectif, c: "text-[#1F3A63]" },
              ].map((r) =>
                r.v ? (
                  <div key={r.t}>
                    <dt className={`text-[0.75rem] font-extrabold tracking-[.06em] uppercase ${r.c}`}>{r.t}</dt>
                    <dd>{r.v}</dd>
                  </div>
                ) : null,
              )}
            </dl>
          </article>
        ))}
      </div>
    </section>
  );
}

function SectionOraux({ oraux }: { oraux: BilanAssemble["oraux"] }) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-sm font-extrabold tracking-[.08em] text-[#1F3A63] uppercase">
          Oraux blancs
        </h2>
        {oraux.noteGlobale !== null && oraux.complet && (
          <p className="text-sm">
            Note globale des oraux :{" "}
            <strong className="text-lg text-encre tabular-nums">
              {String(oraux.noteGlobale).replace(".", ",")}/20
            </strong>
          </p>
        )}
        {oraux.noteGlobale !== null && !oraux.complet && (
          <p className="text-sm opacity-75">
            Note globale en attente : tous les oraux ne sont pas encore évalués.
          </p>
        )}
      </div>

      {/* Damier : les oraux deux par deux (retour de la responsable). */}
      <div className="grid gap-4 md:grid-cols-2">
      {oraux.oraux.map((o) => (
        <article key={o.nom} className="rounded-[8px] border border-ligne p-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
            <h3 className="font-extrabold text-encre">
              {o.nom}
              {o.contexte && (
                <span className="ml-2 text-[0.9rem] font-normal opacity-75">
                  — {o.contexte}
                </span>
              )}
            </h3>
            <p className="text-sm">
              {o.note === null ? (
                <span className="opacity-70">non évalué</span>
              ) : (
                <>
                  <strong className="text-lg text-encre tabular-nums">
                    {String(o.note).replace(".", ",")}/{o.maximum}
                  </strong>
                  <span className="ml-2 opacity-70">
                    {o.ponderation > 0
                      ? `${Math.round(o.ponderation * 100)} % de la note d'oral`
                      : "hors moyenne"}
                  </span>
                </>
              )}
            </p>
          </div>

          {o.note !== null && (
            <>
              <table className="mb-4 w-full border-collapse text-[0.85rem]">
                <tbody>
                  {o.criteres.map((c) => (
                    <tr key={c.libelle}>
                      <td className="border border-ligne p-2">{c.libelle}</td>
                      <td className="w-28 border border-ligne p-2 text-center tabular-nums">
                        {c.note === null
                          ? "—"
                          : `${String(c.note).replace(".", ",")} / ${c.maximum}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <dl className="space-y-2 text-[0.92rem]">
                <Retour titre="Point fort" texte={o.pointFort} />
                <Retour titre="Progrès prioritaire" texte={o.progresPrioritaire} />
                <Retour titre="Commentaire du jury" texte={o.commentaireJury} />
              </dl>
            </>
          )}
        </article>
      ))}
      </div>
    </section>
  );
}

function Retour({ titre, texte }: { titre: string; texte: string | null }) {
  if (!texte) return null;
  return (
    <div>
      <dt className="text-[0.7rem] font-bold tracking-[.08em] uppercase opacity-60">
        {titre}
      </dt>
      <dd className="whitespace-pre-line">{texte}</dd>
    </div>
  );
}

/**
 * La suite du bilan : un plan de travail.
 *
 * Les trois points d'amélioration les plus fautifs de chaque épreuve, chacun
 * illustré par deux fautes de la copie — la notion, l'erreur commise, ce qu'il
 * faut reprendre, la méthode. Aucune faute ne disparaît pour autant : chaque
 * point déplie toutes les siennes, et les points suivants sont repliés en
 * dessous. Le PDF, lui, s'en tient aux exemples et renvoie ici.
 */
function PlanDeTravail({
  plan,
  colonnes,
}: {
  plan: BilanAssemble["plan"];
  /** Bilan de l'élève : de quoi relier chaque section à ses épreuves. Vide sinon. */
  colonnes: Colonne[];
}) {
  const parIntitule = new Map(colonnes.map((c) => [`${c.concours} — ${c.matiere}`, c]));
  return (
    <section className="space-y-5">
      <div>
        <TitrePartie numero={3} titre="Analyse des fautes" />
        <p className="mt-1 text-[0.9rem] opacity-75">
          Pour chaque matière, les chapitres où tes fautes pèsent le plus (nombre de fautes ×
          importance au programme), toutes épreuves confondues : les notions en cause, des erreurs
          tirées de tes copies et ce qu&apos;il faut reprendre. Déplie un chapitre pour voir toutes
          tes fautes.
        </p>
      </div>
      {plan.map((e) => (
        <div key={e.epreuve} className="space-y-3">
          <h3 className="rounded-[8px] bg-encre px-4 py-2 font-bold text-white">{e.epreuve}</h3>
          {colonnes.length > 0 && (
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              {(e.epreuvesSources ?? [e.epreuve])
                .map((intitule) => parIntitule.get(intitule))
                .filter((c): c is Colonne => Boolean(c))
                .map((c) => (
                  <LiensEpreuve
                    key={c.epreuveCbId}
                    colonne={c}
                    libelle={(e.epreuvesSources?.length ?? 0) > 1 ? c.concours : undefined}
                  />
                ))}
            </div>
          )}
          {e.commentaire && (
            <p className="rounded-[8px] border-l-4 border-[#2B4A7A] bg-white px-4 py-2.5 text-[0.92rem] whitespace-pre-line text-encre">
              {e.commentaire}
            </p>
          )}
          {constatsEpreuve(e).map((c) => (
            <p key={c} className="rounded-[8px] bg-fond-doux px-4 py-2.5 text-[0.9rem] text-encre">
              {c}
            </p>
          ))}
          {e.points.map((p, i) => (
            <PointDuPlanVue
              key={`${p.domaine}-${p.libelle}`}
              point={p}
              rang={i + 1}
              surveiller={e.nature === "a_surveiller"}
            />
          ))}
          {e.autresPoints.length > 0 && (
            <details className="rounded-carte border border-dashed border-ligne p-4">
              <summary className="cursor-pointer text-[0.9rem] font-bold text-encre">
                {e.autresPoints.length} autre{e.autresPoints.length > 1 ? "s" : ""} point
                {e.autresPoints.length > 1 ? "s" : ""}{" "}
                {e.nature === "a_surveiller" ? "à surveiller" : "à reprendre"} :{" "}
                <span className="font-normal">
                  {e.autresPoints.map((p) => `${p.libelle} (${p.fautes})`).join(", ")}
                </span>
              </summary>
              <div className="mt-3 space-y-3">
                {e.autresPoints.map((p) => (
                  <PointDuPlanVue
                    key={`${p.domaine}-${p.libelle}`}
                    point={p}
                    tout
                    surveiller={e.nature === "a_surveiller"}
                  />
                ))}
              </div>
            </details>
          )}
        </div>
      ))}
    </section>
  );
}

type PointPlan = BilanAssemble["plan"][number]["points"][number];

/** Un point du plan : ses exemples, puis le reste de ses fautes, à déplier. */
function PointDuPlanVue({
  point: p,
  rang,
  tout = false,
  surveiller = false,
}: {
  point: PointPlan;
  rang?: number;
  tout?: boolean;
  /** Point à surveiller (sous le seuil) : ambre plutôt que rouge. */
  surveiller?: boolean;
}) {
  const exemples = tout ? p.toutes : p.detail;
  const montres = new Set(exemples.map(cleFaute));
  const reste = p.toutes.filter((f) => !montres.has(cleFaute(f)));
  return (
    <div className="rounded-carte border border-ligne bg-white p-4">
      <div className="flex items-center gap-2.5">
        {rang && (
          <span
            className={`grid size-6 shrink-0 place-items-center rounded-full text-[0.8rem] font-extrabold ${
              surveiller ? "bg-soleil text-encre" : "bg-negatif text-white"
            }`}
          >
            {rang}
          </span>
        )}
        <p className="flex-1 font-bold text-encre">
          {p.libelle !== p.domaine && <span className="font-medium opacity-60">{p.domaine} › </span>}
          {p.libelle}
        </p>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[0.78rem] font-bold ${
            surveiller ? "bg-soleil/25 text-encre" : "bg-negatif/10 text-negatif"
          }`}
        >
          {p.sansReponse === p.fautes
            ? `${p.fautes} sans réponse`
            : `${p.fautes} faute${p.fautes > 1 ? "s" : ""}${p.sansReponse ? ` dont ${p.sansReponse} sans réponse` : ""}`}
        </span>
      </div>
      {p.precision && <p className="mt-1 ml-8 text-[0.8rem] opacity-70">{p.precision}</p>}
      {p.posees !== undefined && p.posees > 0 && (
        <p className="mt-1 ml-8 text-[0.8rem] opacity-70">
          {`${p.fautes} faute${p.fautes > 1 ? "s" : ""} sur ${p.posees} question${p.posees > 1 ? "s" : ""} · ${Math.round(((p.posees - p.fautes) / p.posees) * 100)} % de réussite`}
        </p>
      )}
      {p.notions && p.notions.length > 0 && p.notions.some((n) => n !== p.libelle) && (
        <p className="mt-1.5 ml-8 text-[0.85rem]">
          <strong>Notions :</strong> {p.notions.join(", ")}
        </p>
      )}
      {p.tendance && (
        <p className="mt-1.5 ml-8 text-[0.85rem] italic">
          {`La plupart de ces fautes (${p.tendance.nombre} sur ${p.tendance.total}) relèvent ${RELEVE_DE[p.tendance.type]}.`}
        </p>
      )}
      {p.commentaire && (
        <p className="mt-2 rounded-[8px] bg-fond-doux px-3 py-2 text-[0.9rem] whitespace-pre-line text-encre">
          {p.commentaire}
        </p>
      )}
      <ListeFautes fautes={exemples} />
      {/* « À reprendre » du chapitre : seulement quand ses exemples ne le
          disent pas déjà chacun. */}
      {p.aReprendre && exemples.every((f) => !f.amelioration) && (
        <p className="mt-2 ml-8 text-[0.9rem] font-bold text-encre">{`→ À reprendre : ${p.aReprendre}`}</p>
      )}
      {reste.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-[0.85rem] font-bold text-primaire">
            Voir les {reste.length} autre{reste.length > 1 ? "s" : ""} faute
            {reste.length > 1 ? "s" : ""} sur ce point
          </summary>
          <ListeFautes fautes={reste} />
        </details>
      )}
    </div>
  );
}

/** Une faute par bloc : la question et sa notion, puis les rubriques en colonne. */
function ListeFautes({ fautes }: { fautes: PointPlan["toutes"] }) {
  const rubrique = "w-24 shrink-0 pt-px text-[0.7rem] font-bold tracking-[.04em] uppercase";
  return (
    <ul className="text-[0.88rem]">
      {fautes.map((f) => (
        <li key={cleFaute(f)} className="mt-3 border-t border-ligne pt-3">
          <p className="mb-1 text-[0.8rem] opacity-70">
            <span className="font-bold text-encre opacity-100">
              {f.source ? `${f.source}, question ${f.numero}` : `Question ${f.numero}`}
            </span>
            {f.sansReponse && (
              <span className="ml-1.5 rounded-[4px] bg-soleil/25 px-1.5 py-px text-[0.72rem] font-bold text-encre opacity-100">
                Sans réponse
              </span>
            )}
            {f.chapitre && <> · {f.chapitre}</>}
            {f.notion && <> · {f.notion}</>}
          </p>
          {f.erreur && (
            <p className="flex gap-2">
              <span className={`${rubrique} text-negatif`}>Erreur</span>
              <span>{f.erreur}</span>
            </p>
          )}
          {f.amelioration && (
            <p className="flex gap-2">
              <span className={`${rubrique} text-positif`}>À reprendre</span>
              <span>{f.amelioration}</span>
            </p>
          )}
          {f.methode && (
            <p className="flex gap-2">
              <span className={`${rubrique} text-primaire`}>Méthode</span>
              {/* Une méthode rédigée en étapes garde ses retours à la ligne. */}
              <span className="whitespace-pre-line">{f.methode}</span>
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
