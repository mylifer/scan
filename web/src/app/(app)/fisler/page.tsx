import type { Metadata } from "next";
import { ReceiptsPage } from "@/components/receipts/receipts-view";

export const metadata: Metadata = { title: "Fişler · Fiş Tarayıcı" };

export default function Page() {
  return <ReceiptsPage />;
}
