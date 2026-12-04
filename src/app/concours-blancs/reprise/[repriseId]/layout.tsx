import { FondUni } from "@/components/fond-uni";

/** Pendant une épreuve, un fond uni plutôt que la photo du site. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <FondUni>{children}</FondUni>;
}
