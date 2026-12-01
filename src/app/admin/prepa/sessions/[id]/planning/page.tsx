import { exigerPrepa } from "@/lib/admin";
import { chargerEpreuves } from "@/lib/sessions-cb";
import { FormulairePlanning } from "./formulaire-planning";

export const dynamic = "force-dynamic";

/**
 * Le planning d'une session : toutes ses épreuves sur un seul écran, avec leur
 * ouverture et leur fermeture, réglables d'un coup. Avant, chaque épreuve se
 * dépliait et s'enregistrait seule. L'ordre de passage n'est pas un champ à
 * part : c'est l'ordre des dates d'ouverture, la liste se réordonne à
 * l'enregistrement.
 */
export default async function PagePlanning({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await exigerPrepa();
  const { id } = await params;
  const epreuves = await chargerEpreuves(id);

  // Sans ouverture en dernier : ce sont celles qu'il reste à planifier.
  const triees = [...epreuves].sort((a, b) => {
    if (a.fenetreDebut && b.fenetreDebut) {
      return new Date(a.fenetreDebut).getTime() - new Date(b.fenetreDebut).getTime();
    }
    if (a.fenetreDebut) return -1;
    if (b.fenetreDebut) return 1;
    return `${a.concours} ${a.matiere}`.localeCompare(`${b.concours} ${b.matiere}`, "fr");
  });

  return (
    <>
      <p className="mb-6 max-w-[70ch]">
        Fixe l&apos;ouverture et la fermeture de toutes les épreuves de la session,
        puis enregistre une seule fois. L&apos;ordre de passage suit les dates
        d&apos;ouverture : après l&apos;enregistrement, la liste se réordonne. Les
        heures sont celles de Paris.
      </p>

      {triees.length === 0 ? (
        <p className="rounded-carte border border-dashed border-ligne p-8 text-center">
          Aucune épreuve dans cette session.
        </p>
      ) : (
        <FormulairePlanning
          sessionId={id}
          epreuves={triees.map((e) => ({
            id: e.id,
            concours: e.concours,
            matiere: e.matiere,
            dureeMinutes: e.dureeMinutes,
            statut: e.statut,
            fenetreDebut: e.fenetreDebut,
            fenetreFin: e.fenetreFin,
            copies: e.suivi.remis + e.suivi.corriges + e.suivi.enCours,
            chronoPartage:
              typeof e.regles.chrono_partage === "string" ? e.regles.chrono_partage : null,
          }))}
        />
      )}
    </>
  );
}
