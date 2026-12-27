"use client";

import { Button, Checkbox, Modal, Switch, Table, toast } from "@heroui/react";
import { ayAdiYil, devredenHesapla } from "@shared/lib/devredenKdv";
import { formatTL, isoToTrDate } from "@shared/lib/format";
import { bekleyenler, donemAciklamasi, gonderimDonemi, gonderimOzeti, paketAdi } from "@shared/lib/gonderim";
import { haricKumesi } from "@shared/lib/haricFaturalar";
import { kdvAyHesapla } from "@shared/lib/kdvAy";
import { todayIso } from "@shared/lib/taxCalendar";
import { buildEFaturaWorkbook } from "@shared/services/efatura/efaturaWorkbook";
import type { PaketEki } from "@shared/services/export/accountingPackage";
import { buildKdvOzeti } from "@shared/services/export/kdvOzeti";
import { Package, Send } from "lucide-react";
import { useMemo, useState } from "react";
import { SentDateDialog } from "@/components/closing/sent-date-dialog";
import { useFisler } from "@/hooks/use-giderler";
import { ayKdvSonucu, kdvDonemiYukle } from "@/lib/kdv-donemi";
import { exportPackage } from "@/lib/receiptExport";
import { markReceiptsSent } from "@/lib/receipts";
import { useUserExtras } from "@/lib/user-extras";

/**
 * Muhasebeciye gönderme tek akışta: bekleyen fişler seçili gelir → paket iner → "gönderdiniz mi" sorulur.
 * İşaretleme yalnızca kullanıcı "Evet" derse yapılır.
 */
export function SendDialog({ onClose, onSent }: { onClose: () => void; onSent?: () => void }) {
  const bugun = todayIso();
  const donem = gonderimDonemi(bugun.slice(0, 7));
  const { fisler, hata } = useFisler();
  const { extras } = useUserExtras();
  const bekleyen = useMemo(() => bekleyenler(fisler ?? []), [fisler]);
  // Kapatılanlar tutulur: liste sonradan gelse de hepsi seçili başlar
  const [haricFisler, setHaricFisler] = useState<ReadonlySet<string>>(new Set());
  const [efatura, setEfatura] = useState(true);
  const [kdvOzeti, setKdvOzeti] = useState(true);
  const [durum, setDurum] = useState<string | null>(null);
  /** Paketi inen fişler: işaretleme sorusu */
  const [inen, setInen] = useState<string[] | null>(null);
  const [gunSec, setGunSec] = useState(false);
  const secili = useMemo(() => bekleyen.filter((r) => !haricFisler.has(r.id)), [bekleyen, haricFisler]);
  const o = gonderimOzeti(secili);

  async function hazirla() {
    setDurum("Hazırlanıyor…");
    try {
      const ekler: PaketEki[] = [];
      let eksik = false;
      if (efatura || kdvOzeti) {
        setDurum("e-Faturalar alınıyor…");
        const d = await kdvDonemiYukle(donem);
        eksik = !d.efaturaTamam;
        if (efatura) {
          for (const [yon, liste] of [
            ["gelen", d.gelen],
            ["giden", d.giden],
          ] as const) {
            const gecerli = liste.filter((f) => !f.taslak);
            if (gecerli.length) ekler.push({ ad: `e-Faturalar_${yon === "gelen" ? "Gelen" : "Giden"}_${donem}.xlsx`, veri: buildEFaturaWorkbook(gecerli, ayAdiYil(donem), yon) });
          }
        }
        if (kdvOzeti) {
          const haric = haricKumesi(extras?.haric);
          const devreden = extras?.devreden ? await devredenHesapla(extras.devreden, donem, (m) => ayKdvSonucu(m, haric)) : null;
          ekler.push({ ad: `KDV_Ozeti_${donem}.xlsx`, veri: buildKdvOzeti(donem, kdvAyHesapla(d.gelen, d.giden, d.fisler, haric, donem, undefined, d.onceki.gelen, d.onceki.giden), devreden, eksik) });
        }
      }
      if (!secili.length && !ekler.length) {
        toast.warning(eksik ? "e-Faturalar QNB'den alınamadı. Daha sonra tekrar deneyin." : `${ayAdiYil(donem)} için gönderilecek belge yok.`);
        return;
      }
      const ids = secili.map((r) => r.id);
      const { failed } = await exportPackage(
        secili,
        `Gönderim ${isoToTrDate(bugun)}`,
        undefined,
        (n, t) => setDurum(t ? `Fotoğraflar indiriliyor ${n}/${t}` : "Paketleniyor…"),
        { ekler, excelAdi: `Fisler_${bugun}.xlsx`, zipAdi: paketAdi(bugun) },
      );
      if (failed) toast.warning(`${failed} fotoğraf indirilemedi; paket onlarsız oluşturuldu.`);
      if (eksik) toast.warning("e-Faturaların bir kısmı alınamadı; paket onlarsız oluşturuldu.");
      if (ids.length) setInen(ids);
      else {
        toast.success("Paket indirildi.");
        onClose();
      }
    } catch (e) {
      toast.danger(e instanceof Error ? e.message : "Paket oluşturulamadı.");
    } finally {
      setDurum(null);
    }
  }

  async function isaretle(gun?: string) {
    setDurum("İşaretleniyor…");
    try {
      toast.success(`${await markReceiptsSent(inen!, true, gun)} fiş gönderildi olarak işaretlendi`);
      onSent?.();
      onClose();
    } catch (e) {
      toast.danger(e instanceof Error ? e.message : "İşaretlenemedi.");
      setDurum(null);
    }
  }

  if (inen && gunSec) {
    return (
      <SentDateDialog
        fisler={bekleyen.filter((r) => inen.includes(r.id))}
        onClose={() => setGunSec(false)}
        onSelect={(at) => {
          setGunSec(false);
          void isaretle(at);
        }}
      />
    );
  }

  return (
    <Modal.Backdrop isOpen onOpenChange={(a) => !a && !durum && onClose()}>
      <Modal.Container scroll="inside">
        <Modal.Dialog className="sm:max-w-2xl">
          <Modal.CloseTrigger />
          {inen ? (
            <>
              <Modal.Header>
                <Modal.Heading>Muhasebecinize gönderdiniz mi?</Modal.Heading>
              </Modal.Header>
              <Modal.Body>
                <p className="text-sm text-muted">
                  Paket bilgisayarınıza indirildi. E-posta ya da WhatsApp ile gönderdikten sonra onaylayın: {inen.length} fiş &quot;gönderildi&quot; olarak işaretlenir ve bir daha önünüze gelmez.
                </p>
              </Modal.Body>
              <Modal.Footer>
                <Button variant="tertiary" isDisabled={!!durum} onPress={onClose}>
                  Henüz Göndermedim
                </Button>
                <Button variant="secondary" isDisabled={!!durum} onPress={() => setGunSec(true)}>
                  Başka Bir Gün Gönderdim…
                </Button>
                <Button isDisabled={!!durum} onPress={() => void isaretle()}>
                  <Send className="size-4" /> {durum ?? `Evet, ${inen.length} Fişi İşaretle`}
                </Button>
              </Modal.Footer>
            </>
          ) : (
            <>
              <Modal.Header>
                <Modal.Heading>Muhasebeciye Gönder</Modal.Heading>
                <p className="text-sm text-muted">{donemAciklamasi(bugun.slice(0, 7))}</p>
              </Modal.Header>
              <Modal.Body className="space-y-4">
                <p className="text-sm tabular-nums">
                  <span className="font-semibold">{o.adet} fiş</span> · {formatTL(o.toplam)} · KDV {formatTL(o.kdv)}
                  {o.fotografsiz ? ` · ${o.fotografsiz} fişin fotoğrafı yok` : ""}
                </p>
                <div className="flex flex-col gap-3">
                  {(
                    [
                      [`e-Fatura listeleri (${ayAdiYil(donem)}, gelen ve giden)`, efatura, setEfatura],
                      [`KDV özeti (${ayAdiYil(donem)})`, kdvOzeti, setKdvOzeti],
                    ] as const
                  ).map(([ad, deger, yaz]) => (
                    <Switch key={ad} isSelected={deger} onChange={yaz}>
                      <Switch.Content>
                        <Switch.Control>
                          <Switch.Thumb />
                        </Switch.Control>
                        <span className="text-sm">{ad}</span>
                      </Switch.Content>
                    </Switch>
                  ))}
                </div>
                <Table>
                  <Table.ScrollContainer>
                    <Table.Content
                      aria-label="Gönderilmemiş fişler"
                      className="min-w-[440px]"
                      selectionMode="multiple"
                      selectedKeys={secili.map((r) => r.id)}
                      onSelectionChange={(k) => setHaricFisler(k === "all" ? new Set() : new Set(bekleyen.filter((r) => !k.has(r.id)).map((r) => r.id)))}
                    >
                      <Table.Header>
                        <Table.Column className="w-10">
                          <SecimKutusu etiket="Tümünü seç" />
                        </Table.Column>
                        <Table.Column isRowHeader>Firma</Table.Column>
                        <Table.Column>Tarih</Table.Column>
                        <Table.Column className="text-right">Tutar</Table.Column>
                      </Table.Header>
                      <Table.Body renderEmptyState={() => <p className="p-6 text-center text-sm text-muted">{hata ?? (fisler ? "Bekleyen fiş yok. İsterseniz yalnızca e-Faturaları ve KDV özetini indirebilirsiniz." : "Yükleniyor…")}</p>}>
                        {bekleyen.map((r) => (
                          <Table.Row key={r.id} id={r.id}>
                            <Table.Cell>
                              <SecimKutusu etiket={`${r.firma_adi} seç`} />
                            </Table.Cell>
                            <Table.Cell>{r.firma_adi}</Table.Cell>
                            <Table.Cell className="whitespace-nowrap tabular-nums">{isoToTrDate(r.tarih)}</Table.Cell>
                            <Table.Cell className="text-right whitespace-nowrap tabular-nums">{formatTL(r.toplam_tutar)}</Table.Cell>
                          </Table.Row>
                        ))}
                      </Table.Body>
                    </Table.Content>
                  </Table.ScrollContainer>
                </Table>
              </Modal.Body>
              <Modal.Footer>
                <Button isDisabled={!!durum || !fisler || (!secili.length && !efatura && !kdvOzeti)} onPress={() => void hazirla()}>
                  <Package className="size-4" /> {durum ?? "Paketi Hazırla ve İndir"}
                </Button>
              </Modal.Footer>
            </>
          )}
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}

function SecimKutusu({ etiket }: { etiket: string }) {
  return (
    <Checkbox slot="selection" aria-label={etiket} variant="secondary">
      <Checkbox.Content>
        <Checkbox.Control>
          <Checkbox.Indicator />
        </Checkbox.Control>
      </Checkbox.Content>
    </Checkbox>
  );
}
