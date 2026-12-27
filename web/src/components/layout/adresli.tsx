"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

/** Adresteki süzgeci okur ("/fisler/?ara=opet"); yoksa undefined */
export type AdresOku = (ad: string) => string | undefined;

function Icerik({ children }: { children: (p: AdresOku) => React.ReactNode }) {
  const params = useSearchParams();
  // Aynı sayfada başka bir sonuca gidilince ekran yeni süzgeçle baştan açılır
  return <div key={params.toString()}>{children((ad) => params.get(ad) ?? undefined)}</div>;
}

export function Adresli({ children }: { children: (p: AdresOku) => React.ReactNode }) {
  return (
    <Suspense>
      <Icerik>{children}</Icerik>
    </Suspense>
  );
}
