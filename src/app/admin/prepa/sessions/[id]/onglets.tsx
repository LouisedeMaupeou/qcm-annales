"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Les onglets d'une session (réorganisation du back-office, étape 4). */
export function OngletsSession({ sessionId }: { sessionId: string }) {
  const chemin = usePathname();
  const base = `/admin/prepa/sessions/${sessionId}`;
  const onglets = [
    { href: base, libelle: "Épreuves" },
    { href: `${base}/planning`, libelle: "Planning" },
    { href: `${base}/copies`, libelle: "Copies et correction" },
    { href: `${base}/derogations`, libelle: "Dérogations" },
    { href: `${base}/bilans`, libelle: "Bilans" },
    { href: `/admin/oraux?session=${sessionId}`, libelle: "Oraux" },
  ];
  return (
    <nav aria-label="Onglets de la session" className="mb-7 flex flex-wrap gap-1 border-b border-ligne text-sm font-bold">
      {onglets.map((o) => {
        const actif = o.href === base ? chemin === base : chemin.startsWith(o.href);
        return (
          <Link
            key={o.href}
            href={o.href}
            aria-current={actif ? "page" : undefined}
            className={`-mb-px rounded-t-[10px] border border-b-0 px-4 py-2 no-underline ${
              actif ? "border-ligne bg-white text-primaire" : "border-transparent text-encre hover:bg-fond-doux"
            }`}
          >
            {o.libelle}
          </Link>
        );
      })}
      {/* Un téléchargement, pas une page : à droite, à part. */}
      <a href={`${base}/export`} className="ml-auto self-center px-2 py-2 text-primaire no-underline hover:underline">
        Export XLSX
      </a>
    </nav>
  );
}
