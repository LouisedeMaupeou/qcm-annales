import {
  construireAgenda,
  type EpreuveAgenda,
  type JourAgenda,
} from "@/lib/agenda-cb";

/**
 * Agenda de l'élève (§4.2) : ses épreuves rangées par jour, comme l'agenda de
 * Moodle mais sans grille mensuelle — une liste qui se lit d'un coup d'œil sur
 * téléphone. Les lignes renvoient vers la carte détaillée de l'épreuve, plus
 * bas, où se trouve le bouton pour composer.
 *
 * Aucun état : composant serveur, les jours sont calculés à l'heure de Paris.
 */

const FUSEAU = "Europe/Paris";

const heure = (iso: string) =>
  new Date(iso).toLocaleTimeString("fr-FR", {
    timeZone: FUSEAU,
    hour: "2-digit",
    minute: "2-digit",
  });

const jourCourt = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", {
    timeZone: FUSEAU,
    weekday: "short",
    day: "numeric",
    month: "short",
  });

export function Agenda({ epreuves }: { epreuves: EpreuveAgenda[] }) {
  const { aComposer, aVenir, passees } = construireAgenda(epreuves);
  if (aComposer.length + aVenir.length + passees.length === 0) return null;

  return (
    <section aria-labelledby="titre-agenda" className="mb-10">
      <h2 id="titre-agenda" className="mb-4 text-xl font-black text-encre">
        Mon agenda
      </h2>

      {aComposer.length > 0 && (
        <Bloc titre="À composer maintenant" accent>
          {aComposer.map((jour) => (
            <Jour key={jour.cle} jour={jour} prefixe="Avant le " dateDe="fin" />
          ))}
        </Bloc>
      )}

      {aVenir.length > 0 && (
        <Bloc titre="À venir">
          {aVenir.map((jour) => (
            <Jour key={jour.cle} jour={jour} prefixe="" dateDe="debut" />
          ))}
        </Bloc>
      )}

      {passees.length > 0 && (
        <details className="rounded-carte border border-ligne bg-white/70 p-4">
          <summary className="cursor-pointer text-sm font-extrabold tracking-[.08em] text-encre uppercase">
            Passées ({passees.length})
          </summary>
          <ul className="mt-3 space-y-2">
            {passees.map((e) => (
              <li key={e.id} className="flex flex-wrap items-baseline gap-x-3 text-[0.95rem]">
                <a href={`#epreuve-${e.id}`} className="font-bold text-encre underline">
                  {e.concours} — {e.matiere}
                </a>
                <span className="text-[0.85rem] opacity-75">
                  {e.statut === "terminee" ? "copie remise" : "fenêtre fermée"}
                  {e.fenetreFin && ` · ${jourCourt(e.fenetreFin)}`}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function Bloc({
  titre,
  accent = false,
  children,
}: {
  titre: string;
  accent?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`mb-4 rounded-carte border p-4 sm:p-5 ${
        accent ? "border-primaire/30 bg-primaire/5" : "border-ligne bg-white/70"
      }`}
    >
      <h3
        className={`mb-3 text-sm font-extrabold tracking-[.08em] uppercase ${
          accent ? "text-primaire-fonce" : "text-encre"
        }`}
      >
        {titre}
      </h3>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

function Jour({
  jour,
  prefixe,
  dateDe,
}: {
  jour: JourAgenda<EpreuveAgenda>;
  prefixe: string;
  dateDe: "debut" | "fin";
}) {
  const sansDate = jour.cle === "sans-date";
  return (
    <div>
      <p className="mb-1.5 font-bold text-encre first-letter:uppercase">
        {sansDate ? jour.libelle : `${prefixe}${jour.libelle}`}
      </p>
      <ul className="space-y-1.5 border-l-2 border-ligne pl-4">
        {jour.epreuves.map((e) => {
          const instant = dateDe === "fin" ? e.fenetreFin : e.fenetreDebut;
          return (
            <li key={e.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              {instant && (
                <span className="w-14 shrink-0 text-[0.9rem] tabular-nums opacity-75">
                  {heure(instant)}
                </span>
              )}
              <a href={`#epreuve-${e.id}`} className="font-bold text-encre underline">
                {e.concours} — {e.matiere}
              </a>
              <span className="text-[0.85rem] opacity-75">
                {e.dureeMinutes} min
                {dateDe === "debut" && e.fenetreFin && ` · ferme le ${jourCourt(e.fenetreFin)}`}
              </span>
              {e.enCours && (
                <span className="rounded-full bg-soleil/25 px-2 py-0.5 text-[0.72rem] font-bold">
                  copie commencée
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
