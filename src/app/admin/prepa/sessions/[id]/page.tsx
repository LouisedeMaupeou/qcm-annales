import { notFound } from "next/navigation";
import { exigerPrepa } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { chargerCohortes } from "@/lib/cohortes";
import { chargerEpreuves, epreuvesDisponibles } from "@/lib/sessions-cb";
import { FormulaireAjout } from "./formulaire-ajout";
import { CarteEpreuve } from "./carte-epreuve";

export const dynamic = "force-dynamic";


export default async function FicheSession({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await exigerPrepa();
  const { id } = await params;

  const admin = createAdminClient();
  const [{ data: session }, epreuves, disponibles, cohortes] = await Promise.all([
    admin.from("sessions_cb").select("id, nom, statut").eq("id", id).maybeSingle(),
    chargerEpreuves(id),
    epreuvesDisponibles(id),
    chargerCohortes(),
  ]);

  if (!session) notFound();

  const total = epreuves.reduce(
    (s, e) => ({
      questions: s.questions + e.nbQuestions,
      relecture: s.relecture + e.nbEnRelecture,
      remis: s.remis + e.suivi.remis + e.suivi.corriges,
      attendus: s.attendus + e.suivi.attendus,
    }),
    { questions: 0, relecture: 0, remis: 0, attendus: 0 },
  );

  return (
    <>
      <div className="mb-8 grid gap-4 sm:grid-cols-4">
        <Compteur valeur={epreuves.length} libelle="épreuves" />
        <Compteur valeur={total.questions} libelle="questions" />
        <Compteur
          valeur={total.relecture}
          libelle="questions en relecture"
          alerte={total.relecture > 0}
        />
        <Compteur valeur={`${total.remis}/${total.attendus}`} libelle="copies remises" />
      </div>

      {epreuves.length === 0 ? (
        <p className="mb-8 rounded-carte border border-dashed border-ligne p-8 text-center">
          Aucune épreuve dans cette session.
        </p>
      ) : (
        <div className="mb-8 space-y-2.5">
          {epreuves.map((e) => (
            <CarteEpreuve
              key={e.id}
              sessionId={id}
              epreuve={e}
              cohortes={cohortes.map((c) => ({ id: c.id, nom: c.nom, nbEleves: c.nbEleves }))}
            />
          ))}
        </div>
      )}

      <FormulaireAjout sessionId={id} disponibles={disponibles} />
    </>
  );
}

function Compteur({
  valeur,
  libelle,
  alerte = false,
}: {
  valeur: number | string;
  libelle: string;
  alerte?: boolean;
}) {
  return (
    <div
      className={`rounded-carte border p-5 ${
        alerte ? "border-soleil bg-soleil/10" : "border-ligne"
      }`}
    >
      <p className="text-3xl font-black text-encre">{valeur}</p>
      <p className="text-[0.95rem]">{libelle}</p>
    </div>
  );
}
