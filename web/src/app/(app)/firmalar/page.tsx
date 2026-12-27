import type { Metadata } from "next";
import { FirmsPage } from "@/components/firms/firms-view";

export const metadata: Metadata = { title: "Firmalar · Fiş Tarayıcı" };

export default function Page() {
  return <FirmsPage />;
}
