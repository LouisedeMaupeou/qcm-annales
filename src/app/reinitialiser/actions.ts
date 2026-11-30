"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { schemaNouveauMotDePasse } from "@/lib/validation";

export type EtatNouveauMotDePasse = { message?: string };

export async function definirMotDePasse(
  _precedent: EtatNouveauMotDePasse,
  donnees: FormData,
): Promise<EtatNouveauMotDePasse> {
  const analyse = schemaNouveauMotDePasse.safeParse({
    motDePasse: String(donnees.get("motDePasse") ?? ""),
    confirmation: String(donnees.get("confirmation") ?? ""),
  });
  if (!analyse.success) {
    return { message: analyse.error.issues[0]?.message };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/connexion?erreur=lien_expire");

  const { error } = await supabase.auth.updateUser({
    password: analyse.data.motDePasse,
  });
  if (error) {
    return { message: "Le mot de passe n'a pas pu être changé. Réessaie." };
  }

  // Un membre de l'équipe invité arrive ici depuis son email : on l'envoie au
  // back-office plutôt que sur l'espace élève, où il ne trouverait rien.
  const { data: profil } = await supabase.from("users").select("role").eq("id", user.id).maybeSingle();
  redirect(profil?.role && profil.role !== "eleve" ? "/admin" : "/tableau-de-bord?motdepasse=1");
}
