import type { Metadata } from "next";
import { ProfitView } from "@/components/expenses/profit-view";

export const metadata: Metadata = { title: "Tahmini Kâr · Fiş Tarayıcı" };

export default function Page() {
  return <ProfitView />;
}
