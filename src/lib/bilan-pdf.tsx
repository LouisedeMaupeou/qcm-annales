import "server-only";

import path from "node:path";
import {
  Document,
  Font,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import {
  diagnosticParMatiere,
  LIBELLE_AVIS,
  LIBELLE_NIVEAU,
  erreursDuPoint,
  minusculeInitiale,
  pointsPerdus,
  premieresActions,
} from "@/lib/bilan-cb";
import type { BilanAssemble, ColonneBilan } from "@/lib/bilans-generation";

/**
 * Bilan de session au format PDF (module concours blancs, §5.4).
 *
 * ⚠ Seconde mise en page du même document : celle-ci et `BilanV10` doivent
 * évoluer ensemble. C'est un coût assumé — le §5.4 demande un PDF joint à
 * l'email, et l'impression du navigateur ne peut pas produire une pièce
 * jointe côté serveur. Les deux rendus partent des mêmes données
 * (`BilanAssemble`), donc seule la présentation est dupliquée, jamais un
 * calcul.
 *
 * V11 (retours de la responsable des prépas, novembre 2026) : portrait, police
 * Rubik, une carte par épreuve plutôt qu'un tableau de tableur. Chaque carte
 * se lit d'un coup d'œil — la note et sa jauge face à la moyenne du groupe, la
 * place, la barre réussies / ratées / sans réponse —, puis nomme ce qui est
 * acquis et ce qui ne l'est pas. Le plan de travail suit, une faute par bloc,
 * ses intitulés en colonne.
 */

// Rubik, licence OFL (voir `polices/LICENSE-Rubik-OFL.txt`). Les fichiers
// sont inclus au déploiement par `outputFileTracingIncludes` (next.config).
const POLICES = path.join(process.cwd(), "src", "lib", "polices");
Font.register({
  family: "Rubik",
  fonts: [
    { src: path.join(POLICES, "rubik-latin-400-normal.woff"), fontWeight: 400 },
    { src: path.join(POLICES, "rubik-latin-500-normal.woff"), fontWeight: 500 },
    { src: path.join(POLICES, "rubik-latin-700-normal.woff"), fontWeight: 700 },
    { src: path.join(POLICES, "rubik-latin-800-normal.woff"), fontWeight: 800 },
  ],
});
// Repli pour ce que Rubik ne dessine pas : flèches, lettres grecques,
// opérateurs (√, ≤, ≈, ℝ). Les textes du référentiel en contiennent.
Font.register({
  family: "NotoMath",
  src: path.join(POLICES, "noto-sans-math-latin-400-normal.woff"),
});
// Pas de césure automatique : un « Compré-hension » coupé se lit mal.
Font.registerHyphenationCallback((mot) => [mot]);

const C = {
  encre: "#12263A",
  texte: "#3D4B5C",
  pale: "#8592A3",
  ligne: "#E2E8F3",
  doux: "#F1F5FD",
  // Bleu nuit, plus sobre que le bleu de l'application (retour de la
  // responsable : « moins électrique, moins enfantin ») — c'est un document
  // envoyé aux familles.
  primaire: "#2B4A7A",
  primaireFonce: "#1F3A63",
  positif: "#15713C",
  positifDoux: "#E6F2EA",
  negatif: "#C43D2F",
  negatifDoux: "#FAE9E7",
  soleil: "#E0A31A",
  soleilDoux: "#FFF4D6",
  gris: "#C9D2DE",
};

const s = StyleSheet.create({
  page: {
    paddingTop: 0,
    paddingBottom: 36,
    fontSize: 9,
    lineHeight: 1.35,
    color: C.texte,
    fontFamily: ["Rubik", "NotoMath"],
  },
  corps: { paddingHorizontal: 32 },
  bandeau: {
    backgroundColor: C.primaireFonce,
    paddingHorizontal: 32,
    paddingTop: 26,
    paddingBottom: 20,
    marginBottom: 18,
  },
  bandeauSur: { color: "#B9C6DA", fontSize: 8, fontWeight: 500, letterSpacing: 1.2, textTransform: "uppercase" },
  bandeauNom: { color: "#FFFFFF", fontSize: 20, fontWeight: 700, marginTop: 4, lineHeight: 1.2 },
  bandeauSous: { color: "#DCE4EF", fontSize: 10, marginTop: 4 },
  titreSection: { fontSize: 11, fontWeight: 800, color: C.encre, marginBottom: 8, marginTop: 6 },
  intro: { fontSize: 8.5, color: C.pale, marginBottom: 10 },
  encadre: {
    backgroundColor: C.doux,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: C.primaire,
  },
  encadreTitre: {
    fontSize: 8,
    fontWeight: 700,
    color: C.primaireFonce,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  carte: { borderWidth: 1, borderColor: C.ligne, borderRadius: 4, padding: 10, marginBottom: 8 },
  ligne: { flexDirection: "row" },
  pastille: { borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2, fontSize: 8, fontWeight: 700 },
  gras: { fontWeight: 700, color: C.encre },
  petit: { fontSize: 7.5, color: C.pale },
  piedDePage: {
    position: "absolute",
    bottom: 16,
    left: 32,
    right: 32,
    fontSize: 7,
    color: C.pale,
    flexDirection: "row",
    justifyContent: "space-between",
  },
});

const EXPOSANTS: Record<string, string> = {
  "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9",
  "⁺": "+", "⁻": "-", "ⁿ": "n",
};
const INDICES: Record<string, string> = {
  "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9",
  "₊": "+", "₋": "-", "ₙ": "n",
};

/**
 * Les textes du référentiel, tels qu'une police de PDF sait les dessiner.
 *
 * Ni Rubik ni le repli mathématique ne rendent proprement les exposants et
 * les indices Unicode (xⁿ, uₙ₊₁) ni « ≠ » : ils s'y superposaient. On les
 * écrit comme on les écrit au clavier — u(n+1), x^(-1), 10^5 — sans rien
 * changer au sens. Les carrés et cubes (², ³), que Rubik connaît, restent.
 * L'écran, lui, affiche le texte d'origine.
 */
function pourPdf(texte: string): string {
  return texte
    .replace(/[₀-₉₊₋ₙ]+/g, (m) => `(${[...m].map((c) => INDICES[c]).join("")})`)
    .replace(/[⁰¹⁴-⁹⁺⁻ⁿ][⁰-⁹⁺⁻ⁿ¹²³]*/g, (m) => {
      const brut = [...m].map((c) => EXPOSANTS[c] ?? c).join("");
      return brut.length > 1 ? `^(${brut})` : `^${brut}`;
    })
    .replace(/≠/g, " différent de ");
}

const virgule = (n: number | null, suffixe = "") =>
  n === null ? "—" : `${String(n).replace(".", ",")}${suffixe}`;

/** Couleur d'une note : la même échelle que le niveau de maîtrise. */
const couleurNote = (n: number | null) =>
  n === null ? C.pale : n >= 15 ? C.positif : n >= 8 ? C.primaire : C.negatif;

// ---------------------------------------------------------------------------
// Résultats : un tableau de synthèse, une ligne par épreuve
// ---------------------------------------------------------------------------

/** Largeurs des colonnes, en points : le tableau tient sur la largeur d'un A4 portrait. */
// Tableau réduit aux chiffres (maquette v3) : l’épreuve prend la place restante.
const COL = { epreuve: 0, note: 58, moyenne: 56, place: 46, nombre: 50 };

function Cellule({
  largeur,
  children,
  centre = true,
  style,
}: {
  largeur: number;
  children: React.ReactNode;
  centre?: boolean;
  style?: Record<string, unknown>;
}) {
  return (
    <View
      style={{
        ...(largeur ? { width: largeur } : { flex: 1 }),
        paddingHorizontal: 4,
        paddingVertical: 5,
        justifyContent: "center",
        alignItems: centre ? "center" : "flex-start",
        ...style,
      }}
    >
      {children}
    </View>
  );
}

function EnTete({ largeur, texte, centre = true }: { largeur: number; texte: string; centre?: boolean }) {
  return (
    <Cellule largeur={largeur} centre={centre}>
      <Text style={{ color: "#FFFFFF", fontSize: 7, fontWeight: 700, textAlign: centre ? "center" : "left" }}>
        {texte}
      </Text>
    </Cellule>
  );
}

function TableauResultats({ colonnes }: { colonnes: ColonneBilan[] }) {
  return (
    <View style={{ borderRadius: 8, overflow: "hidden", borderWidth: 1, borderColor: C.ligne }}>
      <View style={[s.ligne, { backgroundColor: C.encre }]} fixed>
        <EnTete largeur={COL.epreuve} texte="Épreuve" centre={false} />
        <EnTete largeur={COL.note} texte="Note" />
        <EnTete largeur={COL.moyenne} texte="Moy. groupe" />
        <EnTete largeur={COL.place} texte="Place" />
        <EnTete largeur={COL.nombre} texte="Quest." />
        <EnTete largeur={COL.nombre} texte="Réuss." />
        <EnTete largeur={COL.nombre} texte="Ratées" />
        <EnTete largeur={COL.nombre} texte="Sans rép." />
      </View>
      {colonnes.map((c, i) => (
        <View
          key={c.epreuveCbId}
          wrap={false}
          style={[s.ligne, { backgroundColor: i % 2 ? C.doux : "#FFFFFF", borderTopWidth: 0.5, borderTopColor: C.ligne }]}
        >
          <Cellule largeur={COL.epreuve} centre={false}>
            <Text style={{ fontSize: 9, color: C.encre }}>
              <Text style={{ fontWeight: 700 }}>{c.concours}</Text> {c.matiere.toLowerCase()}
            </Text>
          </Cellule>
          {c.absent ? (
            <Cellule largeur={COL.note + COL.moyenne + COL.place + COL.nombre * 4}>
              <Text style={{ color: C.pale }}>Non composée</Text>
            </Cellule>
          ) : (
            <>
              <Cellule largeur={COL.note}>
                <Text style={{ fontSize: 12, fontWeight: 800, color: couleurNote(c.noteSur20) }}>
                  {virgule(c.noteSur20)}
                </Text>
                <Text style={{ fontSize: 6.5, color: C.pale }}>/20</Text>
              </Cellule>
              <Cellule largeur={COL.moyenne}>
                <Text>{virgule(c.moyenneGroupe)}</Text>
              </Cellule>
              <Cellule largeur={COL.place}>
                <Text>{c.rang === null ? "—" : `${c.rang}/${c.participants}`}</Text>
              </Cellule>
              <Cellule largeur={COL.nombre}>
                <Text>{c.nbQuestions}</Text>
              </Cellule>
              <Cellule largeur={COL.nombre}>
                <Text style={{ color: C.positif, fontWeight: 700 }}>{c.nbBonnes}</Text>
              </Cellule>
              <Cellule largeur={COL.nombre}>
                <Text style={{ color: C.negatif, fontWeight: 700 }}>{c.nbFausses}</Text>
              </Cellule>
              <Cellule largeur={COL.nombre}>
                <Text style={{ color: C.pale }}>{c.nbAbstentions}</Text>
              </Cellule>
            </>
          )}
        </View>
      ))}
    </View>
  );
}

/** Les commentaires de méthode et de reprise, quand la responsable en a écrit. */
function CommentairesEpreuves({ colonnes }: { colonnes: ColonneBilan[] }) {
  // Les textes écrits à la main par épreuve : le tableau, réduit aux
  // chiffres, ne les porte plus.
  const avec = colonnes.filter(
    (c) => c.forces.trim() || c.ameliorations.trim() || c.methode.trim() || c.conseils.trim(),
  );
  if (avec.length === 0) return null;
  return (
    <View style={{ marginTop: 10 }}>
      {avec.map((c) => (
        <View key={c.epreuveCbId} style={{ marginBottom: 4 }} wrap={false}>
          <Text style={s.gras}>{`${c.concours} — ${c.matiere}`}</Text>
          {c.forces.trim() && <Rubrique libelle="Acquis" couleur={C.positif} texte={c.forces.trim()} />}
          {c.ameliorations.trim() && (
            <Rubrique libelle="À reprendre" couleur={C.negatif} texte={c.ameliorations.trim()} />
          )}
          {c.methode.trim() && <Rubrique libelle="Méthode" couleur={C.primaire} texte={c.methode.trim()} />}
          {c.conseils.trim() && <Rubrique libelle="Conseils" couleur={C.primaire} texte={c.conseils.trim()} />}
        </View>
      ))}
    </View>
  );
}

/** « 1 absence, 2 retards la semaine du compte rendu » (suivi en classe). */
function absencesEtRetards(absences: number, retards: number): string {
  return [
    absences > 0 ? `${absences} absence${absences > 1 ? "s" : ""}` : null,
    retards > 0 ? `${retards} retard${retards > 1 ? "s" : ""}` : null,
  ]
    .filter(Boolean)
    .join(", ") + " la semaine du compte rendu";
}

/** Un intitulé en colonne, son texte à droite : l'œil retrouve chaque rubrique. */
function Rubrique({ libelle, couleur, texte }: { libelle: string; couleur: string; texte: string }) {
  return (
    <View style={[s.ligne, { marginTop: 2 }]}>
      <Text
        style={{ width: 62, fontSize: 7.5, fontWeight: 700, color: couleur, textTransform: "uppercase", letterSpacing: 0.4, paddingTop: 0.5 }}
      >
        {libelle}
      </Text>
      <Text style={{ flex: 1 }}>{pourPdf(texte)}</Text>
    </View>
  );
}

type PointPlanPdf = BilanAssemble["plan"][number]["points"][number];

/**
 * Partie 3, l'analyse des fautes, condensée pour le PDF (retour de la
 * responsable, 02/12/2026 : « peut être un peu développée dans le PDF ») :
 * par matière, les trois chapitres où les fautes pèsent le plus, chacun avec
 * ses chiffres, ses notions, deux erreurs tirées des copies et ce qu'il faut
 * reprendre. Le détail question par question et le type de faute restent en
 * ligne, comme dans BilanV10 — mêmes données, même ordre.
 */
function AnalysePdf({ plan }: { plan: BilanAssemble["plan"] }) {
  return (
    <View break>
      <Text style={s.titreSection}>3 · Analyse des fautes</Text>
      <Text style={s.intro}>
        Pour chaque matière, les trois chapitres où les fautes pèsent le plus (nombre de fautes × importance
        au programme), toutes épreuves confondues.
      </Text>
      {plan.map((e) => (
        <View key={e.epreuve} style={{ marginBottom: 6 }}>
          <View wrap={false}>
            <Text
              style={{
                backgroundColor: C.encre,
                color: "#FFFFFF",
                fontSize: 9.5,
                fontWeight: 700,
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 3,
                marginBottom: 5,
              }}
            >
              {pourPdf(e.epreuve)}
            </Text>
            {e.commentaire && <Text style={{ fontSize: 8.5, marginBottom: 4 }}>{pourPdf(e.commentaire)}</Text>}
            {e.points[0] && <PointPdf point={e.points[0]} rang={1} />}
          </View>
          {e.points.slice(1).map((p, i) => (
            <PointPdf key={`${p.domaine}-${p.libelle}`} point={p} rang={i + 2} />
          ))}
          {e.autresPoints.length > 0 && (
            <Text style={[s.petit, { marginTop: 1 }]}>
              {pourPdf(
                `Autres chapitres à revoir : ${e.autresPoints.map((p) => `${minusculeInitiale(p.libelle)} (${p.fautes})`).join(", ")}.`,
              )}
            </Text>
          )}
        </View>
      ))}
      <View style={[s.encadre, { marginTop: 6 }]} wrap={false}>
        <Text style={s.encadreTitre}>Toutes tes fautes, en ligne</Text>
        <Text style={{ fontSize: 9 }}>
          Dans ton espace Admissible, rubrique « Concours blancs » : chaque faute, question par question,
          avec l’erreur, ce qu’il faut reprendre et la méthode. Chaque épreuve s’y relit corrigée et se refait
          autant de fois que tu veux.
        </Text>
      </View>
    </View>
  );
}

function PointPdf({ point: p, rang }: { point: PointPlanPdf; rang: number }) {
  const erreurs = erreursDuPoint(p, 2);
  const gravite = p.precision?.split(" · ")[0];
  const aReprendre = p.aReprendre ?? p.toutes.find((f) => f.amelioration)?.amelioration ?? null;
  const chiffres =
    p.posees !== undefined && p.posees > 0
      ? `${p.fautes} faute${p.fautes > 1 ? "s" : ""} sur ${p.posees} question${p.posees > 1 ? "s" : ""} (${Math.round(((p.posees - p.fautes) / p.posees) * 100)} % de réussite)`
      : `${p.fautes} faute${p.fautes > 1 ? "s" : ""}`;
  return (
    <View
      wrap={false}
      style={{ borderLeftWidth: 2, borderLeftColor: C.primaireFonce, paddingLeft: 7, marginBottom: 6, marginLeft: 2 }}
    >
      <Text style={{ fontSize: 9, color: C.encre }}>
        <Text style={{ fontWeight: 700 }}>{pourPdf(`${rang}. ${p.libelle}`)}</Text>
        <Text style={{ color: C.pale, fontSize: 8 }}>
          {pourPdf(` — ${chiffres}${gravite ? ` · ${minusculeInitiale(gravite)}` : ""}`)}
        </Text>
      </Text>
      {p.notions && p.notions.some((n) => n !== p.libelle) && (
        <Text style={{ fontSize: 8, marginTop: 1.5 }}>
          <Text style={{ fontWeight: 700 }}>Notions : </Text>
          {pourPdf(p.notions.join(", "))}
        </Text>
      )}
      {p.commentaire && <Text style={{ fontSize: 8, marginTop: 1.5 }}>{pourPdf(p.commentaire)}</Text>}
      {erreurs.length > 0 && (
        <View style={{ marginTop: 2 }}>
          <Text style={{ fontSize: 8, fontWeight: 700 }}>Tes erreurs :</Text>
          {erreurs.map((f) => (
            <Text key={`${f.source ?? ""}#${f.numero}`} style={{ fontSize: 8, marginTop: 1 }}>
              <Text style={{ color: C.negatif }}>• </Text>
              <Text style={{ color: C.pale }}>{pourPdf(f.source ?? `Question ${f.numero}`)}</Text>
              {pourPdf(` — ${f.erreur}`)}
            </Text>
          ))}
        </View>
      )}
      {aReprendre && (
        <Text style={{ fontSize: 8, marginTop: 2, color: C.primaireFonce }}>
          <Text style={{ fontWeight: 700 }}>→ À reprendre : </Text>
          {pourPdf(aReprendre)}
        </Text>
      )}
    </View>
  );
}

function DocumentBilan({ bilan }: { bilan: BilanAssemble }) {
  const titre = `${bilan.eleve.prenom} ${bilan.eleve.nom}`;
  return (
    <Document title={`Bilan ${titre} — ${bilan.session}`} author="Parkours">
      <Page size="A4" style={s.page}>
        <View style={s.bandeau}>
          <Text style={s.bandeauSur}>Bilan des concours blancs</Text>
          <Text style={s.bandeauNom}>{titre}</Text>
          <Text style={s.bandeauSous}>
            {bilan.session}
            {bilan.cohorte ? ` · ${bilan.cohorte.nom}` : ""}
          </Text>
        </View>

        <View style={s.corps}>
          {/* Trois parties (02/12/2026), comme BilanV10 : diagnostic, résultats,
              puis l'analyse des fautes condensée (AnalysePdf). Le détail
              question par question reste en ligne. */}
          <Text style={s.titreSection}>1 · Diagnostic</Text>
          <View style={s.encadre} wrap={false}>
            {bilan.avis && (
              <Text
                style={{
                  alignSelf: "flex-start",
                  backgroundColor: C.primaireFonce,
                  color: "#FFFFFF",
                  fontSize: 9,
                  fontWeight: 700,
                  paddingHorizontal: 6,
                  paddingVertical: 2,
                  borderRadius: 3,
                  marginBottom: 5,
                }}
              >
                {LIBELLE_AVIS[bilan.avis]}
              </Text>
            )}
            <Text style={{ fontSize: 9.5, color: C.encre }}>{pourPdf(bilan.enQuelquesMots)}</Text>
          </View>
          <View style={[s.ligne, { flexWrap: "wrap", justifyContent: "space-between" }]}>
            {diagnosticParMatiere(bilan.plan).map((m) => (
              <View key={m.matiere} style={[s.carte, { width: "32%" }]} wrap={false}>
                <Text style={{ fontSize: 10, fontWeight: 700, color: C.encre }}>{m.matiere}</Text>
                <Text
                  style={{
                    fontSize: 8,
                    fontWeight: 700,
                    marginTop: 2,
                    color: m.niveau === "solide" ? C.positif : m.niveau === "fragile" ? "#8a5a00" : C.negatif,
                  }}
                >
                  {LIBELLE_NIVEAU[m.niveau]}
                </Text>
                <Text style={s.petit}>{`${m.justes} bonnes réponses sur ${m.posees} (${Math.round((m.justes / m.posees) * 100)} %)`}</Text>
                {m.priorites.length > 0 && (
                  <Text style={{ fontSize: 8, marginTop: 3 }}>
                    <Text style={{ fontWeight: 700 }}>À reprendre d’abord : </Text>
                    {pourPdf(m.priorites.map(minusculeInitiale).join(", "))}
                  </Text>
                )}
              </View>
            ))}
          </View>
          {pointsPerdus(bilan.colonnes) && (
            <View style={s.carte} wrap={false}>
              <Text style={{ fontSize: 9.5, fontWeight: 700, color: C.encre, marginBottom: 2 }}>Ce qui t’a coûté des points</Text>
              <Text style={{ fontSize: 9 }}>{pointsPerdus(bilan.colonnes)}</Text>
            </View>
          )}
          {premieresActions(diagnosticParMatiere(bilan.plan)).length > 0 && (
            <View style={s.carte} wrap={false}>
              <Text style={{ fontSize: 9.5, fontWeight: 700, color: C.encre, marginBottom: 2 }}>Ce qu’il faut faire d’abord</Text>
              {premieresActions(diagnosticParMatiere(bilan.plan)).map((a, i) => (
                <Text key={a.matiere} style={{ fontSize: 9, marginBottom: 1.5 }}>
                  {`${i + 1}. `}
                  <Text style={{ fontWeight: 700 }}>{a.matiere}</Text>
                  {pourPdf(` : ${a.texte}`)}
                </Text>
              ))}
            </View>
          )}
          {bilan.commentaireProfs && (
            <View style={s.encadre} wrap={false}>
              <Text style={s.encadreTitre}>Le mot des professeurs</Text>
              <Text style={{ fontSize: 9.5, color: C.encre }}>{pourPdf(bilan.commentaireProfs)}</Text>
            </View>
          )}

          <Text style={s.titreSection}>2 · Tes résultats</Text>
          <TableauResultats colonnes={bilan.colonnes} />
          <Text style={[s.petit, { marginTop: 4 }]}>
            Note sur 20, en vert à partir de 15, en rouge sous 8. Place : ton rang parmi les élèves du groupe
            qui ont composé. Une note négative est ramenée à 0.
          </Text>
          <CommentairesEpreuves colonnes={bilan.colonnes} />

          {/* Oraux en fin de document, après le plan de travail des écrits
              (retours de la responsable des prépas, novembre 2026). */}
          {bilan.oraux.oraux.some((o) => o.note !== null) && (
            <View break>
              <Text style={s.titreSection}>
                Oraux blancs
                {bilan.oraux.complet && bilan.oraux.noteGlobale !== null
                  ? ` — note globale ${virgule(bilan.oraux.noteGlobale, "/20")}`
                  : ""}
              </Text>
              {/* Damier : les oraux deux par deux (retour de la responsable). */}
              <View style={[s.ligne, { flexWrap: "wrap", justifyContent: "space-between" }]}>
              {bilan.oraux.oraux.map((o) => (
                <View key={o.nom} style={[s.carte, { width: "49%" }]} wrap={false}>
                  <View style={[s.ligne, { justifyContent: "space-between", alignItems: "flex-end" }]}>
                    <Text style={{ fontSize: 10, fontWeight: 700, color: C.encre, flex: 1 }}>
                      {o.nom}
                      {o.contexte ? <Text style={{ fontWeight: 400, color: C.pale }}> — {o.contexte}</Text> : null}
                    </Text>
                    <Text style={{ fontSize: 12, fontWeight: 800, color: C.encre }}>
                      {o.note === null ? "non évalué" : `${virgule(o.note)}/${o.maximum}`}
                      <Text style={{ fontSize: 7.5, fontWeight: 400, color: C.pale }}>
                        {o.note === null
                          ? ""
                          : o.ponderation > 0
                            ? `  ${Math.round(o.ponderation * 100)} %`
                            : "  hors moyenne"}
                      </Text>
                    </Text>
                  </View>
                  {o.note !== null && (
                    <>
                      <View style={[s.ligne, { flexWrap: "wrap", marginTop: 5 }]}>
                        {o.criteres.map((critere) => (
                          <View
                            key={critere.libelle}
                            style={[s.ligne, { width: "100%", marginBottom: 2, alignItems: "center" }]}
                          >
                            <Text style={{ flex: 1, fontSize: 8 }}>{critere.libelle}</Text>
                            <View style={{ width: 40, height: 4, backgroundColor: C.doux, borderRadius: 2, marginRight: 4 }}>
                              {critere.note !== null && (
                                <View
                                  style={{
                                    height: 4,
                                    borderRadius: 2,
                                    width: `${(critere.note / critere.maximum) * 100}%`,
                                    backgroundColor: C.primaire,
                                  }}
                                />
                              )}
                            </View>
                            <Text style={{ width: 30, fontSize: 8, textAlign: "right" }}>
                              {critere.note === null ? "—" : `${virgule(critere.note)}/${critere.maximum}`}
                            </Text>
                          </View>
                        ))}
                      </View>
                      {o.pointFort && <Rubrique libelle="Point fort" couleur={C.positif} texte={o.pointFort} />}
                      {o.progresPrioritaire && (
                        <Rubrique libelle="À progresser" couleur={C.negatif} texte={o.progresPrioritaire} />
                      )}
                      {o.commentaireJury && <Rubrique libelle="Jury" couleur={C.primaire} texte={o.commentaireJury} />}
                    </>
                  )}
                </View>
              ))}
              </View>
            </View>
          )}

          {/* Le suivi en classe : fiches « Au bilan » des comptes rendus de
              la semaine (étape 3). Même contenu que BilanV10. */}
          {bilan.suiviEnClasse.length > 0 && (
            <View wrap={false}>
              <Text style={s.titreSection}>Le suivi en classe</Text>
              <View style={[s.ligne, { flexWrap: "wrap", justifyContent: "space-between" }]}>
                {bilan.suiviEnClasse.map((f) => (
                  <View key={f.matiere} style={[s.carte, { width: "49%" }]} wrap={false}>
                    <Text style={{ fontSize: 10, fontWeight: 700, color: C.encre, marginBottom: 3 }}>{f.matiere}</Text>
                    {f.criteres.length > 0 && (
                      <Text style={{ fontSize: 8, marginBottom: 2 }}>
                        {f.criteres.map((c) => `${c.critere} : ${c.niveau.toLowerCase()}`).join(" · ")}
                      </Text>
                    )}
                    {(f.absences > 0 || f.retards > 0) && (
                      <Text style={s.petit}>{absencesEtRetards(f.absences, f.retards)}</Text>
                    )}
                    {f.pointFort && <Rubrique libelle="Point fort" couleur={C.positif} texte={f.pointFort} />}
                    {f.aTravailler && <Rubrique libelle="À travailler" couleur={C.negatif} texte={f.aTravailler} />}
                    {f.objectif && <Rubrique libelle="Objectif" couleur={C.primaire} texte={f.objectif} />}
                  </View>
                ))}
              </View>
            </View>
          )}
          {bilan.plan.length > 0 && <AnalysePdf plan={bilan.plan} />}
        </View>

        <View style={s.piedDePage} fixed>
          <Text>
            Parkours · {titre} · {bilan.session}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

/** Rend le bilan en PDF. Le nom de fichier est calculé par l'appelant. */
export async function bilanEnPdf(bilan: BilanAssemble): Promise<Buffer> {
  return renderToBuffer(<DocumentBilan bilan={bilan} />);
}

export function nomFichierBilan(bilan: BilanAssemble): string {
  return `bilan-${bilan.eleve.nom}-${bilan.eleve.prenom}-${bilan.session}`
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9-]+/g, "-")
    .toLowerCase()
    .replace(/-+/g, "-");
}
