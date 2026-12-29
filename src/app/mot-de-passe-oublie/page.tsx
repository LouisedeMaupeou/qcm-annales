import type { Metadata } from "next";
import Link from "next/link";
import { PiedDePage } from "@/components/pied-de-page";
import { FormulaireOubli } from "./formulaire";

export const metadata: Metadata = {
  title: "Mot de passe oublié — Admissible",
};

export default async function MotDePasseOublie({
  searchParams,
}: {
  searchParams: Promise<{ lien?: string }>;
}) {
  const { lien } = await searchParams;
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
          Mot de passe oublié
        </h1>
        {lien === "expire" && (
          <p
            role="status"
            className="mb-5 rounded-carte bg-soleil/25 p-4 text-[0.95rem] font-bold text-encre"
          >
            Ce lien a expiré ou a déjà servi. Pas d&apos;inquiétude : indique
            ton adresse email ci-dessous, tu reçois un nouveau lien tout de
            suite.
          </p>
        )}
        <p className="mb-6">
          Indique ton adresse email : nous t&apos;enverrons un lien pour en
          choisir un nouveau.
        </p>
        <FormulaireOubli />
      </main>

      <PiedDePage />
    </div>
  );
}
