import type { Metadata } from "next";
import { ClosingView } from "@/components/closing/closing-view";

export const metadata: Metadata = { title: "Ay Kapanışı · Fiş Tarayıcı" };

export default function Page() {
  return <ClosingView />;
}
