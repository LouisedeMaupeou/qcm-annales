import { notFound } from "next/navigation";
import { exigerPrepa } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { chargerCohortes } from "@/lib/cohortes";
import { chargerEpreuves, epreuvesDisponibles } from "@/lib/sessions-cb";
import { FormulaireAjout } from "./formulaire-ajout";
import { CarteEpreuve } from "./carte-epreuve";
import { ZoneSuppression } from "../../zone-suppression";
import { supprimerSession } from "../actions";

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

  // Ce que la suppression emporterait, pour l'annoncer avant de confirmer.
  const idsEpreuves = epreuves.map((e) => e.id);
  const [copies, bilans, bilansEnvoyes] = await Promise.all([
    idsEpreuves.length === 0
      ? Promise.resolve(0)
      : admin
          .from("passages")
          .select("id", { count: "exact", head: true })
          .in("epreuve_cb_id", idsEpreuves)
          .then((r) => r.count ?? 0),
    admin
      .from("bilans")
      .select("id", { count: "exact", head: true })
      .eq("session_cb_id", id)
      .then((r) => r.count ?? 0),
    admin
      .from("bilans")
      .select("id", { count: "exact", head: true })
      .eq("session_cb_id", id)
      .not("envoye_le", "is", null)
      .then((r) => r.count ?? 0),
  ]);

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

      <div className="mt-10">
        <ZoneSuppression
          action={supprimerSession}
          champ="sessionId"
          id={id}
          nom={session.nom as string}
          titre="Supprimer cette session…"
          libelleBouton="Supprimer définitivement la session"
        >
          <p>
            <strong>Supprimé définitivement</strong>, sans retour possible :{" "}
            {epreuves.length} épreuve(s), {copies} copie(s) d&apos;élèves avec leurs réponses
            et photos, {bilans} bilan(s)
            {bilansEnvoyes > 0 && <> dont {bilansEnvoyes} déjà envoyé(s)</>}, les
            dérogations, reprises et oraux de la session.
          </p>
          <p>
            <strong>Conservé</strong> : les questions (elles restent dans la banque des Sujets),
            les cohortes et les comptes des élèves. Les emails de bilan déjà partis ne sont
            évidemment pas rappelés.
          </p>
          {session.statut === "ouverte" && (
            <p className="rounded-[14px] bg-soleil/15 p-3 font-bold text-encre">
              Cette session est ouverte : des élèves peuvent être en train de composer.
            </p>
          )}
        </ZoneSuppression>
      </div>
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
