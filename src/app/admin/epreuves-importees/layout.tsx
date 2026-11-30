import { exigerContenu } from "@/lib/admin";

/**
 * Contenu (annales, relecture, banque) : réservé à l'admin, à la responsable
 * des prépas et au contributeur. Les pages qui lisent par la RLS seraient de
 * toute façon vides pour les autres rôles ; ce garde évite de les afficher.
 */
export default async function Garde({ children }: { children: React.ReactNode }) {
  await exigerContenu();
  return children;
}
