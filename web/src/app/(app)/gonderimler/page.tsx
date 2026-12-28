import type { Metadata } from "next";
import { GonderimlerView } from "@/components/closing/gonderimler-view";

export const metadata: Metadata = { title: "Gönderimler · Fiş Tarayıcı" };

export default function Page() {
  return <GonderimlerView />;
}
