/**
 * Confirmation d'une suppression définitive par la saisie du nom (cohorte,
 * session). La comparaison pardonne la casse, les espaces en trop et les
 * tirets typographiques — l'enjeu est de prouver qu'on a lu le nom, pas de le
 * retaper au caractère près.
 */
function normaliser(texte: string): string {
  return texte
    .normalize("NFC")
    .replace(/[‐-―−]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("fr");
}

export function nomConfirme(saisi: string, attendu: string): boolean {
  const cible = normaliser(attendu);
  return cible.length > 0 && normaliser(saisi) === cible;
}
