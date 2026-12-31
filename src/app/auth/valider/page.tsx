import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PiedDePage } from "@/components/pied-de-page";
import { validerLien } from "./actions";

export const metadata: Metadata = {
  title: "Continuer — Admissible",
  robots: { index: false },
};

/**
 * Étape intermédiaire des liens envoyés par email : la personne confirme d'un
 * clic, et c'est ce clic qui consomme le jeton (voir validerLien).
 */
export default async function ValiderLien({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string }>;
}) {
  const { token_hash: tokenHash, type } = await searchParams;
  if (!tokenHash || !type) redirect("/connexion?erreur=lien_invalide");

  const motDePasse = type === "recovery";
  return (
    <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col px-4 sm:px-6">
      <header className="py-5">
        <Link href="/" className="text-encre no-underline">
          <span className="text-[1.4rem] leading-none font-black tracking-tight">
            Admissible<span className="text-primaire">.</span>
          </span>
        </Link>
      </header>

      <main className="flex-1 py-8">
        <h1 className="mb-3 text-[clamp(1.8rem,4vw,2.4rem)] font-black">
          {motDePasse ? "Choisir mon mot de passe" : "Confirmer mon adresse"}
        </h1>
        <p className="mb-6">
          {motDePasse
            ? "Cliquez sur le bouton ci-dessous pour choisir votre mot de passe."
            : "Cliquez sur le bouton ci-dessous pour confirmer votre adresse email et accéder à votre compte."}
        </p>
        <form action={validerLien}>
          <input type="hidden" name="token_hash" value={tokenHash} />
          <input type="hidden" name="type" value={type} />
          <button
            type="submit"
            className="w-full cursor-pointer rounded-full bg-primaire px-9 py-4 text-lg font-extrabold text-white shadow-[0_6px_18px_rgba(37,99,235,.28)] transition hover:bg-primaire-fonce"
          >
            Continuer
          </button>
        </form>
      </main>

      <PiedDePage />
    </div>
  );
}
