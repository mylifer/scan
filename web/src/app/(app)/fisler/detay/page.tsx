"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card, Skeleton, toast } from "@heroui/react";
import { ReceiptForm } from "@/components/receipts/receipt-form";
import { ReceiptItemsCard } from "@/components/receipts/receipt-items-card";
import { PageHeader } from "@/components/layout/page-header";
import { fisKalemleri } from "@/lib/kalemler";
import { getReceipt } from "@/lib/receipts";
import type { FisKalemi, ReceiptRecord } from "@shared/types/receipt";

function ReceiptDetailLoader() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id");

  const [state, setState] = useState<{
    record: ReceiptRecord | null;
    loading: boolean;
    error: string | null;
  }>(() => ({
    record: null,
    loading: Boolean(id),
    error: id ? null : "Fiş kimliği belirtilmedi.",
  }));

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void getReceipt(id)
      .then((data) => {
        if (!cancelled) setState({ record: data, loading: false, error: null });
      })
      .catch((err) => {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : "Fiş bulunamadı.";
          setState({ record: null, loading: false, error: msg });
          toast.danger(msg);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Okunan ürünler: hem listede gösterilir hem kişisel kısım bunlardan seçilir
  const [kalemler, setKalemler] = useState<FisKalemi[]>([]);
  useEffect(() => {
    if (!id) return;
    let iptal = false;
    void fisKalemleri(id).then((k) => {
      if (!iptal) setKalemler(k);
    });
    return () => {
      iptal = true;
    };
  }, [id]);

  if (state.error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Fiş Bulunamadı" description={state.error} />
        <Card>
          <Card.Content className="text-center text-sm text-muted">
            {state.error}
          </Card.Content>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ReceiptForm
        key={state.record?.id ?? "loading"}
        initialRecord={state.record ?? undefined}
        loadingRecord={state.loading}
        kalemler={kalemler}
      />
      {state.record && <ReceiptItemsCard record={state.record} kalemler={kalemler} />}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <PageHeader title="Fiş Yükleniyor…" />
          <Card>
            <Card.Content className="space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </Card.Content>
          </Card>
        </div>
      }
    >
      <ReceiptDetailLoader />
    </Suspense>
  );
}
