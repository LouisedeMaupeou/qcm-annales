/**
 * Fond uni des pages d'épreuve (composition, copie corrigée, reprise).
 *
 * Le site entier porte en fond la photo du hero, délavée. Pendant une
 * épreuve, elle distrait : la responsable des prépas a demandé un fond sans
 * photo. Ce calque fixe, sous le contenu, recouvre celui du `body` sur ces
 * seules pages.
 */
export function FondUni({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div aria-hidden className="fixed inset-0 -z-10 bg-fond-doux" />
      {children}
    </>
  );
}
