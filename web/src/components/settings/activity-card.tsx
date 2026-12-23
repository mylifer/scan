"use client";

import { MAX_FAALIYET } from "@shared/lib/userExtras";
import { Button, Card, Label, TextArea, toast } from "@heroui/react";
import { BriefcaseBusiness } from "lucide-react";
import { useState } from "react";
import { saveFaaliyet } from "@/lib/fatura-isaretleri";
import { useUserExtras } from "@/lib/user-extras";

/** Vergi levhasındaki faaliyet: fiş ve e-Faturalardaki ilgisiz alışlar buna göre kendiliğinden işaretlenir */
export function ActivityCard() {
  const { extras, reload } = useUserExtras();
  const [text, setText] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Kurulum (011) yapılmadıysa ya da henüz okunmadıysa kart gösterilmez
  if (extras?.faaliyet === undefined) return null;
  const kayitli = extras.faaliyet ?? "";
  const value = text ?? kayitli;

  const kaydet = async (yeni: string | null) => {
    setSaving(true);
    try {
      await saveFaaliyet(yeni);
      await reload();
      setText(null);
      toast.success(yeni ? "Faaliyetiniz kaydedildi." : "Otomatik işaretleme kapatıldı.");
    } catch (err) {
      toast.danger(err instanceof Error ? err.message : "Kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <Card.Header>
        <div className="flex items-center gap-2">
          <BriefcaseBusiness className="size-5 text-accent" />
          <Card.Title>Faaliyetim</Card.Title>
        </div>
        <Card.Description>
          Yeni okunan fişlerde ve gelen e-Faturalarda bu faaliyetle ilişkilendirilemeyen ürünler kendiliğinden &quot;faaliyet dışı&quot; işaretlenir.
          İşaret yalnızca bilgidir, KDV hesabını değiştirmez; son karar muhasebecinizindir.
        </Card.Description>
      </Card.Header>
      <Card.Content>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void kaydet(value.trim());
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="faaliyet">Vergi levhanızdaki faaliyet (kodu ve adı)</Label>
            <TextArea
              fullWidth
              variant="secondary"
              id="faaliyet"
              rows={2}
              maxLength={MAX_FAALIYET}
              placeholder="ör. 561101 Lokanta faaliyetleri"
              value={value}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            {kayitli ? (
              <Button size="sm" type="button" variant="danger-soft" isDisabled={saving} onPress={() => void kaydet(null)}>
                Kapat
              </Button>
            ) : null}
            <Button size="sm" type="submit" isDisabled={saving || !value.trim() || value.trim() === kayitli}>
              Kaydet
            </Button>
          </div>
        </form>
      </Card.Content>
    </Card>
  );
}
