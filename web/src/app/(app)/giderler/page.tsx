import type { Metadata } from "next";
import { ExpensesPage } from "@/components/expenses/expenses-view";

export const metadata: Metadata = { title: "Giderler · Fiş Tarayıcı" };

export default function Page() {
  return <ExpensesPage />;
}
