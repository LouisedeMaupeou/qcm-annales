import Link from "next/link";
import { grilleMois, type Famille } from "@/lib/planning";
import { COULEURS } from "@/components/planning-semaine";

const NOMS_MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/**
 * Le mois, comme le bloc calendrier de Moodle : les jours de prépa
 * surlignés, un point par matière les jours d'épreuve, aujourd'hui cerclé.
 * Un clic sur un jour ouvre sa semaine.
 */
export function PlanningMois({
  annee,
  mois,
  points,
  joursPrepa,
  aujourdhui,
  lienJour,
  lienMois,
  compact = false,
}: {
  annee: number;
  mois: number;
  points: Record<string, Famille[]>;
  joursPrepa: string[];
  aujourdhui: string;
  lienJour: (jour: string) => string;
  lienMois?: (annee: number, mois: number) => string;
  compact?: boolean;
}) {
  const semaines = grilleMois(annee, mois);
  const prefixe = `${annee}-${String(mois).padStart(2, "0")}`;
  const precedent = mois === 1 ? [annee - 1, 12] : [annee, mois - 1];
  const suivant = mois === 12 ? [annee + 1, 1] : [annee, mois + 1];

  return (
    <div className="rounded-carte border border-ligne p-3">
      <div className="mb-2 flex items-center justify-between text-sm font-bold">
        {lienMois ? (
          <Link href={lienMois(precedent[0], precedent[1])} className="px-2 text-encre no-underline" aria-label="Mois précédent">
            ‹
          </Link>
        ) : (
          <span />
        )}
        <span className="capitalize">{`${NOMS_MOIS[mois - 1]} ${annee}`}</span>
        {lienMois ? (
          <Link href={lienMois(suivant[0], suivant[1])} className="px-2 text-encre no-underline" aria-label="Mois suivant">
            ›
          </Link>
        ) : (
          <span />
        )}
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-[0.75rem]">
        {["L", "M", "M", "J", "V", "S", "D"].map((j, i) => (
          <span key={i} className="font-bold text-encre/50">
            {j}
          </span>
        ))}
        {semaines.flat().map((jour) => {
          const dehors = !jour.startsWith(prefixe);
          const prepa = joursPrepa.includes(jour);
          const pts = [...new Set(points[jour] ?? [])];
          return (
            <Link
              key={jour}
              href={lienJour(jour)}
              className={`flex flex-col items-center rounded-[6px] no-underline ${compact ? "py-0.5" : "py-1.5"} ${
                prepa ? "bg-primaire/10 font-bold text-encre" : dehors ? "text-encre/30" : "text-encre"
              } ${jour === aujourdhui ? "ring-2 ring-negatif" : ""} hover:bg-fond-doux`}
            >
              {Number(jour.slice(8))}
              <span className="flex h-1.5 gap-0.5">
                {pts.slice(0, 4).map((f) => (
                  <i key={f} className="block size-1.5 rounded-full" style={{ background: COULEURS[f].texte }} />
                ))}
              </span>
            </Link>
          );
        })}
      </div>
      <p className="mt-2 text-[0.72rem] text-encre/60">
        <span className="mr-1 inline-block h-2 w-3 rounded-sm bg-primaire/10 align-middle" />
        semaine de prépa
      </p>
    </div>
  );
}
