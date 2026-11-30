"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { PhotoCopie } from "@/lib/copie-manuscrite";
import { confirmerPhoto, preparerPhoto, supprimerPhoto } from "./actions";

/**
 * La copie sur papier d'une épreuve rédigée (GEIPI) : le document-réponse à
 * imprimer, puis les photos des feuilles, déposées avant la remise.
 *
 * Une photo de téléphone pèse 3 à 6 Mo : elle est réduite ici, dans le
 * navigateur (2 200 px de grand côté, JPEG), avant d'être envoyée directement
 * au stockage par une URL signée que le serveur délivre après avoir vérifié la
 * copie. Une feuille reste lisible, et l'envoi passe sur une connexion faible.
 */

const COMPARTIMENT = "copies-manuscrites";
const COTE_MAXIMUM = 2200;

const REFUS: Record<string, string> = {
  expire: "Le temps est écoulé : la photo n'a pas été ajoutée.",
  deja_remis: "Ta copie est déjà remise.",
  trop_de_photos: "Tu as atteint le nombre maximum de photos. Retire une photo ratée pour en ajouter une.",
  absente: "La photo n'est pas arrivée jusqu'au serveur. Réessaie.",
  stockage: "Le dépôt a échoué. Réessaie dans un instant.",
  interdit: "Ce dépôt n'est pas autorisé.",
  illisible: "Cette image n'a pas pu être lue. Prends la photo en JPEG (réglage « Le plus compatible » sur iPhone).",
};

/** Réduit la photo et la convertit en JPEG ; rend null si le navigateur ne sait pas la lire. */
async function reduire(fichier: File): Promise<Blob | null> {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(fichier, { imageOrientation: "from-image" });
  } catch {
    return null;
  }
  const echelle = Math.min(1, COTE_MAXIMUM / Math.max(image.width, image.height));
  const toile = document.createElement("canvas");
  toile.width = Math.round(image.width * echelle);
  toile.height = Math.round(image.height * echelle);
  const contexte = toile.getContext("2d");
  if (!contexte) return null;
  contexte.drawImage(image, 0, 0, toile.width, toile.height);
  image.close();
  return new Promise((resoudre) => toile.toBlob((b) => resoudre(b), "image/jpeg", 0.85));
}

export function CopieManuscrite({
  epreuveId,
  documentReponseUrl,
  photosInitiales,
  onPhotos,
}: {
  epreuveId: string;
  documentReponseUrl: string | null;
  photosInitiales: PhotoCopie[];
  onPhotos?: (n: number) => void;
}) {
  const [photos, setPhotos] = useState(photosInitiales);
  const [envoi, setEnvoi] = useState<{ fait: number; total: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const champ = useRef<HTMLInputElement>(null);

  const mettreAJour = (suivantes: PhotoCopie[]) => {
    setPhotos(suivantes);
    onPhotos?.(suivantes.length);
  };

  const ajouter = async (fichiers: FileList | null) => {
    if (!fichiers || fichiers.length === 0) return;
    setMessage(null);
    const liste = [...fichiers];
    const supabase = createClient();
    for (let i = 0; i < liste.length; i++) {
      setEnvoi({ fait: i, total: liste.length });
      const image = await reduire(liste[i]);
      if (!image) {
        setMessage(REFUS.illisible);
        continue;
      }
      const depot = await preparerPhoto(epreuveId);
      if (!depot.chemin || !depot.jeton) {
        setMessage(REFUS[depot.refus ?? "stockage"] ?? REFUS.stockage);
        break;
      }
      const { error } = await supabase.storage
        .from(COMPARTIMENT)
        .uploadToSignedUrl(depot.chemin, depot.jeton, image, { contentType: "image/jpeg" });
      if (error) {
        setMessage(REFUS.stockage);
        continue;
      }
      const resultat = await confirmerPhoto(epreuveId, depot.chemin);
      if (resultat.photos) mettreAJour(resultat.photos);
      else setMessage(REFUS[resultat.refus ?? "stockage"] ?? REFUS.stockage);
    }
    setEnvoi(null);
    if (champ.current) champ.current.value = "";
  };

  const retirer = async (id: string) => {
    if (!window.confirm("Retirer cette photo de ta copie ?")) return;
    const resultat = await supprimerPhoto(epreuveId, id);
    if (resultat.photos) mettreAJour(resultat.photos);
    else setMessage(REFUS[resultat.refus ?? "stockage"] ?? REFUS.stockage);
  };

  return (
    <section
      aria-label="Ta copie sur papier"
      className="mb-6 rounded-carte border-2 border-primaire/30 bg-white p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-black text-encre">Ta copie sur papier</h2>
          <p className="text-sm opacity-75">
            {photos.length === 0
              ? "Aucune photo déposée pour l'instant."
              : `${photos.length} photo${photos.length > 1 ? "s" : ""} déposée${photos.length > 1 ? "s" : ""}.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {documentReponseUrl && (
            <a
              href={documentReponseUrl}
              className="rounded-full border-2 border-primaire px-4 py-2 text-sm font-bold text-primaire"
            >
              Télécharger le document-réponse
            </a>
          )}
          <label
            className={`cursor-pointer rounded-full bg-primaire px-4 py-2 text-sm font-extrabold text-white ${
              envoi ? "pointer-events-none opacity-60" : ""
            }`}
          >
            {envoi ? `Envoi ${envoi.fait + 1} / ${envoi.total}…` : "Ajouter des photos"}
            <input
              ref={champ}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => ajouter(e.target.files)}
            />
          </label>
        </div>
      </div>

      <p className="mt-3 text-[0.85rem]">
        Compose sur le document-réponse (ou sur papier libre en reprenant les
        numéros I-1, I-2…), puis photographie chaque page, bien à plat et
        lisible, <strong>avant de remettre ta copie</strong>. Tu peux aussi taper
        une réponse dans les cadres ci-dessous : les deux sont lus.
      </p>

      {message && (
        <p role="alert" className="mt-3 rounded-[10px] border-2 border-negatif bg-negatif/5 p-3 text-sm text-negatif">
          {message}
        </p>
      )}

      {photos.length > 0 && (
        <ol className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
          {photos.map((p, i) => (
            <li key={p.id} className="relative">
              {p.url ? (
                <a href={p.url} target="_blank" rel="noopener noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire */}
                  <img
                    src={p.url}
                    alt={`Page ${i + 1} de ta copie`}
                    className="aspect-[3/4] w-full rounded-[10px] border border-ligne object-cover"
                  />
                </a>
              ) : (
                <div className="aspect-[3/4] w-full rounded-[10px] border border-ligne bg-fond-doux" />
              )}
              <span className="absolute top-1 left-1 rounded-full bg-encre/80 px-2 text-[0.75rem] font-bold text-white">
                {i + 1}
              </span>
              <button
                type="button"
                onClick={() => retirer(p.id)}
                className="mt-1 w-full cursor-pointer text-[0.75rem] font-bold text-negatif underline"
              >
                Retirer
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
