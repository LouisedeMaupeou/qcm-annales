import Link from "next/link";
import {
  libelleHeure,
  libelleJour,
  type CreneauPlace,
  type EtatCreneau,
  type Famille,
} from "@/lib/planning";

/**
 * Une semaine en colonnes, heure par heure, façon emploi du temps
 * (planning de la semaine de prépa). Composant serveur : chaque créneau est
 * placé en position absolue d'après ses minutes, côte à côte quand deux se
 * chevauchent.
 */

export const COULEURS: Record<Famille, { fond: string; texte: string }> = {
  maths: { fond: "#DCE7F7", texte: "#1F3A63" },
  physique: { fond: "#E3F1E6", texte: "#15713C" },
  anglais: { fond: "#FCEFD8", texte: "#8a5a00" },
  francais: { fond: "#F3E3F0", texte: "#7A2E6B" },
  documents: { fond: "#E6E3F5", texte: "#433A8A" },
  lv2: { fond: "#FBE4E1", texte: "#9B2C1F" },
  digital: { fond: "#E0F0F3", texte: "#1F6170" },
  culture: { fond: "#EFEBDD", texte: "#6B5A1E" },
  oral: { fond: "#EDEFF3", texte: "#3D4B5C" },
  autre: { fond: "#EDEFF3", texte: "#3D4B5C" },
};

const ETATS: Record<EtatCreneau, string> = {
  a_venir: "à venir",
  ouvert: "● ouvert — composer",
  remis: "✓ remis",
  ferme: "fermé",
};

const PX_PAR_HEURE = 64;

export function PlanningSemaine({
  jours,
  places,
  plage,
  maintenant,
  joursPrepa = [],
}: {
  jours: string[];
  places: Record<string, CreneauPlace[]>;
  plage: { de: number; a: number };
  maintenant?: { jour: string; minutes: number } | null;
  joursPrepa?: string[];
}) {
  const hauteur = (plage.a - plage.de) * PX_PAR_HEURE;
  const y = (minutes: number) => ((minutes - plage.de * 60) / 60) * PX_PAR_HEURE;
  // Un jour sans créneau se resserre : la place va aux jours d'épreuves.
  const colonnes = `3rem ${jours.map((j) => ((places[j] ?? []).length ? "minmax(0, 1fr)" : "minmax(3.5rem, 0.35fr)")).join(" ")}`;
  const heures = Array.from({ length: plage.a - plage.de + 1 }, (_, i) => plage.de + i);

  return (
    <div className="overflow-x-auto rounded-carte border border-ligne">
      <div className="min-w-[720px]">
        <div className="grid border-b border-ligne bg-fond-doux/70" style={{ gridTemplateColumns: colonnes }}>
          <div />
          {jours.map((j) => (
            <div
              key={j}
              className={`truncate px-2 py-2 text-[0.8rem] font-bold first-letter:uppercase ${
                maintenant?.jour === j ? "text-primaire" : joursPrepa.includes(j) ? "text-encre" : "text-encre/50"
              }`}
            >
              {/* Jour resserré : le nom et le numéro suffisent. */}
              {(places[j] ?? []).length ? libelleJour(j) : libelleJour(j).split(" ").slice(0, 2).join(" ")}
            </div>
          ))}
        </div>
        <div className="relative grid" style={{ gridTemplateColumns: colonnes, height: hauteur }}>
          {heures.map((h) => (
            <div key={h} className="pointer-events-none absolute right-0 left-0" style={{ top: y(h * 60) }}>
              <span className="absolute left-0 w-[2.6rem] -translate-y-1/2 text-right text-[0.68rem] text-encre/50">{`${h} h`}</span>
              <div className="ml-12 border-t border-ligne/70" />
            </div>
          ))}
          <div />
          {jours.map((j) => (
            <div key={j} className={`relative border-l border-ligne ${joursPrepa.includes(j) ? "" : "bg-fond-doux/40"}`}>
              {(places[j] ?? []).map((c) => {
                const couleur = COULEURS[c.famille];
                // Un créneau court (une épreuve de 30 min) tient sur une ligne.
                const court = c.finMin - c.debutMin < 50;
                const contenu = court ? (
                  <span className="block truncate">
                    <b>{c.titre}</b>
                    {` · ${libelleHeure(c.debutMin)}`}
                    {c.etat ? ` · ${ETATS[c.etat]}` : ""}
                  </span>
                ) : (
                  <>
                    <span className="block truncate font-bold">{c.titre}</span>
                    <span className="block truncate opacity-80">{`${libelleHeure(c.debutMin)} – ${libelleHeure(c.finMin)}`}</span>
                    {c.detail && <span className="block truncate opacity-80">{c.detail}</span>}
                    {c.etat && <span className="mt-auto block truncate font-bold">{ETATS[c.etat]}</span>}
                  </>
                );
                const style = {
                  top: y(c.debutMin) + 1,
                  height: Math.max(18, y(c.finMin) - y(c.debutMin) - 2),
                  left: `calc(${c.gauche * 100}% + 2px)`,
                  width: `calc(${c.largeur * 100}% - 4px)`,
                  background: couleur.fond,
                  color: couleur.texte,
                  borderLeft: `4px solid ${couleur.texte}`,
                };
                const classe = `absolute flex flex-col overflow-hidden rounded-[6px] px-1.5 py-1 text-[0.72rem] leading-tight no-underline ${
                  c.etat === "ferme" ? "opacity-60" : ""
                } ${c.etat === "ouvert" ? "ring-2 ring-primaire" : ""}`;
                return c.href ? (
                  <Link key={`${c.id}-${j}`} href={c.href} className={`${classe} hover:brightness-95`} style={style} title={c.titre}>
                    {contenu}
                  </Link>
                ) : (
                  <div key={`${c.id}-${j}`} className={classe} style={style} title={c.titre}>
                    {contenu}
                  </div>
                );
              })}
              {maintenant?.jour === j && maintenant.minutes >= plage.de * 60 && maintenant.minutes <= plage.a * 60 && (
                <div className="pointer-events-none absolute right-0 left-0 z-10 border-t-2 border-negatif" style={{ top: y(maintenant.minutes) }} />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
