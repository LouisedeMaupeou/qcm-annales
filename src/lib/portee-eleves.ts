import "server-only";

import { notFound } from "next/navigation";
import type { Portee } from "@/lib/equipe";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Applique la portée d'un membre de l'équipe aux élèves : un coordinateur, un
 * professeur ou un jury d'oral ne voit que les élèves de ses cohortes.
 *
 * Les pages chargent leurs listes comme avant, puis les filtrent ici : un seul
 * endroit décide, et une page qui l'oublie ne montre rien de plus qu'avant à
 * la responsable, pour qui la portée est illimitée.
 */

export async function elevesAutorises(portee: Portee, ids: string[]): Promise<Set<string>> {
  if (portee.cohortes === null) return new Set(ids);
  if (ids.length === 0 || portee.cohortes.length === 0) return new Set();
  const autorises = new Set<string>();
  // Par paquets : une longue liste d'identifiants dépasse ce que l'URL accepte.
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await createAdminClient()
      .from("users")
      .select("id")
      .in("id", ids.slice(i, i + 150))
      .in("cohorte_id", portee.cohortes);
    for (const u of data ?? []) autorises.add(u.id as string);
  }
  return autorises;
}

export async function filtrerEleves<T>(portee: Portee, liste: T[], idDe: (e: T) => string): Promise<T[]> {
  if (portee.cohortes === null) return liste;
  const ok = await elevesAutorises(portee, liste.map(idDe));
  return liste.filter((e) => ok.has(idDe(e)));
}

export async function eleveAutorise(portee: Portee, userId: string): Promise<boolean> {
  return (await elevesAutorises(portee, [userId])).has(userId);
}

/** Pour une page : un élève hors de la portée n'existe pas. */
export async function exigerEleve(portee: Portee, userId: string): Promise<void> {
  if (!(await eleveAutorise(portee, userId))) notFound();
}
