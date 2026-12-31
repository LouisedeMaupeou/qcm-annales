"use server";

import { redirect } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const TYPES: EmailOtpType[] = ["recovery", "signup", "invite", "email", "magiclink", "email_change"];

/**
 * Consomme le jeton d'un lien envoyé par email : double opt-in ou
 * réinitialisation de mot de passe.
 *
 * Ce n'est volontairement pas fait à l'ouverture du lien. Les messageries
 * (Outlook, Hotmail, antivirus d'entreprise) ouvrent chaque lien reçu pour
 * l'analyser : le jeton, à usage unique, était consommé par leur robot avant
 * que la personne clique, et elle tombait sur « lien expiré » en boucle. Un
 * robot suit les liens mais ne soumet pas de formulaire.
 */
export async function validerLien(donnees: FormData) {
  const tokenHash = String(donnees.get("token_hash") ?? "");
  const type = String(donnees.get("type") ?? "") as EmailOtpType;
  if (!tokenHash || !TYPES.includes(type)) redirect("/connexion?erreur=lien_invalide");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });

  if (error || !data.user) {
    // Un lien d'invitation ou de mot de passe expiré se remplace en un clic :
    // l'élève redemande lui-même un lien plutôt que d'écrire à la prépa.
    redirect(type === "recovery" ? "/mot-de-passe-oublie?lien=expire" : "/connexion?erreur=lien_expire");
  }

  // La session ouverte par le lien autorise le changement de mot de passe.
  if (type === "recovery") redirect("/reinitialiser");

  // Double opt-in confirmé : le trigger users_calculer_actif active le compte
  // dès que l'email est vérifié (et le compte non suspendu).
  const { data: profil } = await createAdminClient()
    .from("users")
    .update({ email_verifie: true })
    .eq("id", data.user.id)
    .select("actif")
    .single();

  // verifyOtp a ouvert une session. Si le compte reste inutilisable (compte
  // suspendu par un admin), on la referme aussitôt.
  if (profil && !profil.actif) {
    await supabase.auth.signOut();
    redirect("/connexion?erreur=compte_inactif");
  }

  redirect("/tableau-de-bord?bienvenue=1");
}
