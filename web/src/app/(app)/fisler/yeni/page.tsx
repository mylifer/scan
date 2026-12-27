import type { Metadata } from "next";
import { NewReceiptsPage } from "@/components/receipts/new-receipts";

export const metadata: Metadata = { title: "Yeni Fiş Ekle · Fiş Tarayıcı" };

export default function Page() {
  return <NewReceiptsPage />;
}
