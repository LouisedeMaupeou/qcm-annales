import Link from "next/link";
import { exigerStaff } from "@/lib/admin";
import { compteursMenu } from "@/lib/a-faire";
import { libelleRole } from "@/lib/equipe";
import { NavigationAdmin } from "./navigation";
import { seDeconnecter } from "@/app/connexion/actions";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { role } = await exigerStaff();
  const prepa = role === "admin" || role === "responsable_prepa";
  // Les pastilles du menu ne concernent que la responsable et l'admin.
  const compteurs = prepa ? await compteursMenu() : null;

  return (
    <div className="flex min-h-full flex-1 flex-col bg-white">
      <header className="border-b border-ligne">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4 px-4 sm:px-6 py-4">
          <div className="flex items-start gap-6">
            <Link href="/admin" className="text-encre no-underline">
              <span className="text-[1.2rem] leading-none font-black tracking-tight">
                Admissible<span className="text-primaire">.</span>
              </span>
              <small className="block text-[0.7rem] font-bold tracking-wider">
                back-office
              </small>
            </Link>
            <NavigationAdmin role={role} compteurs={compteurs} />
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="rounded-full bg-fond-doux px-3 py-1 font-bold">
              {libelleRole(role)}
            </span>
            <form action={seDeconnecter}>
              <button type="submit" className="cursor-pointer hover:underline">
                Se déconnecter
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 sm:px-6 py-8">
        {children}
      </main>
    </div>
  );
}
