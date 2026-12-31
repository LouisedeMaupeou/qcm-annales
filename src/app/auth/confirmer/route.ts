import { NextResponse, type NextRequest } from "next/server";

/**
 * Point d'arrivée des liens envoyés par email : double opt-in et
 * réinitialisation de mot de passe.
 *
 * Le jeton n'est pas consommé ici : les messageries ouvrent les liens pour les
 * analyser, et un jeton à usage unique consommé par leur robot laissait la
 * personne devant « lien expiré ». On renvoie vers /auth/valider, où c'est le
 * clic sur « Continuer » qui le consomme. L'adresse reste la même, pour que
 * les liens déjà envoyés continuent de fonctionner.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type");

  const url = request.nextUrl.clone();
  url.search = "";
  if (!tokenHash || !type) {
    url.pathname = "/connexion";
    url.searchParams.set("erreur", "lien_invalide");
  } else {
    url.pathname = "/auth/valider";
    url.searchParams.set("token_hash", tokenHash);
    url.searchParams.set("type", type);
  }
  return NextResponse.redirect(url);
}
