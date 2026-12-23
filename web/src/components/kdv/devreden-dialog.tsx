"use client";

import { ayAdiYil, beyanAySecenekleri } from "@shared/lib/devredenKdv";
import { amountToInput, parseAmount } from "@shared/lib/format";
import { simdikiIstanbulAyi } from "@shared/lib/kdvAy";
import type { DevredenKayit } from "@shared/lib/userExtras";
import { Button, Input, Label, ListBox, Modal, Select, toast } from "@heroui/react";
import { useState } from "react";
import { saveDevredenKdv } from "@/lib/user-extras";

/** Son KDV beyannamesindeki "sonraki döneme devreden KDV" girişi */
export function DevredenDialog({
  kayit,
  onClose,
  onSaved,
}: {
  kayit: DevredenKayit | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const aylar = beyanAySecenekleri(simdikiIstanbulAyi(), kayit?.ay);
  const [ay, setAy] = useState(kayit?.ay ?? aylar[1]!);
  const [tutar, setTutar] = useState(kayit ? amountToInput(kayit.tutar) : "");
  const [saving, setSaving] = useState(false);

  const kaydet = async (yeni: DevredenKayit | null) => {
    setSaving(true);
    try {
      await saveDevredenKdv(yeni);
      await onSaved();
      toast.success(yeni ? "Devreden KDV kaydedildi." : "Devreden KDV kaldırıldı.");
      onClose();
    } catch (err) {
      toast.danger(err instanceof Error ? err.message : "Kaydedilemedi.");
      setSaving(false);
    }
  };

  return (
    <Modal.Backdrop isOpen onOpenChange={(open) => !open && onClose()}>
      <Modal.Container className="sm:w-full">
        <Modal.Dialog className="sm:max-w-md">
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>Önceki Dönemden Devreden KDV</Modal.Heading>
            <p className="text-sm text-muted">
              Son verilen KDV beyannamenizdeki &quot;Sonraki Döneme Devreden KDV&quot; satırını yazın; muhasebecinizden de
              öğrenebilirsiniz. Uygulama sonraki ayları bu tutardan başlayarak hesaplar.
            </p>
          </Modal.Header>
          <form
            className="space-y-4 pt-2"
            onSubmit={(e) => {
              e.preventDefault();
              void kaydet({ ay, tutar: parseAmount(tutar) });
            }}
          >
            <Select fullWidth variant="secondary" value={ay} onChange={(key) => key && setAy(String(key))}>
              <Label>Beyanname dönemi (ait olduğu ay)</Label>
              <Select.Trigger>
                <Select.Value />
                <Select.Indicator />
              </Select.Trigger>
              <Select.Popover>
                <ListBox>
                  {aylar.map((a) => (
                    <ListBox.Item key={a} id={a} textValue={ayAdiYil(a)}>
                      {ayAdiYil(a)}
                      <ListBox.ItemIndicator />
                    </ListBox.Item>
                  ))}
                </ListBox>
              </Select.Popover>
            </Select>
            <div className="space-y-2">
              <Label htmlFor="devreden-tutar">Sonraki döneme devreden KDV (₺)</Label>
              <Input
                fullWidth
                variant="secondary"
                id="devreden-tutar"
                className="tabular-nums"
                inputMode="decimal"
                placeholder="Yoksa 0 yazın"
                value={tutar}
                onChange={(e) => setTutar(e.target.value)}
              />
            </div>
            <Modal.Footer>
              {kayit ? (
                <Button size="sm" type="button" variant="danger-soft" className="mr-auto" isDisabled={saving} onPress={() => void kaydet(null)}>
                  Kaldır
                </Button>
              ) : null}
              <Button size="sm" type="button" variant="outline" isDisabled={saving} onPress={onClose}>
                Vazgeç
              </Button>
              <Button size="sm" type="submit" isDisabled={saving || !/\d/.test(tutar)}>
                Kaydet
              </Button>
            </Modal.Footer>
          </form>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
