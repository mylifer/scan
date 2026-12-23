"use client";

import { YEDEK_HATIRLATMA_GUN, yedekGerekli, yedekGunu } from "@shared/lib/userExtras";
import { Alert, Button } from "@heroui/react";
import { useRouter } from "next/navigation";
import { useUserExtras } from "@/lib/user-extras";

/** Tam yedek hiç indirilmediyse ya da eskidiyse hatırlatır (yedek alınınca kendiliğinden kaybolur) */
export function BackupReminder() {
  const router = useRouter();
  const { extras } = useUserExtras();
  if (!yedekGerekli(extras)) return null;
  const gun = yedekGunu(extras?.sonYedekAt ?? null);
  return (
    <Alert status="accent">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>Yedek alma zamanı</Alert.Title>
        <Alert.Description>
          {gun === null ? "Fişlerinizin yedeği henüz indirilmedi." : `Son yedek ${gun} gün önce indirildi.`} {YEDEK_HATIRLATMA_GUN}{" "}
          günde bir ZIP yedeği indirip bilgisayarınızda ya da Drive&apos;da saklayın.
        </Alert.Description>
        <div className="mt-2">
          <Button size="sm" variant="secondary" onPress={() => router.push("/ayarlar/#yedekleme")}>
            Yedeklemeye Git
          </Button>
        </div>
      </Alert.Content>
    </Alert>
  );
}
