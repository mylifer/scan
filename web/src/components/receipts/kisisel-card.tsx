"use client";

import { formatTL } from "@shared/lib/format";
import {
  faaliyetDisiSecim,
  kalemSec,
  KISISEL_INDIRIM_NOTU,
  kisiselAlanlari,
  kisiselOzeti,
  kisiselYaz,
  secilebilir,
  seciliKalemler,
} from "@shared/lib/kisiselForm";
import { kisiselAnahtar } from "@shared/lib/kisisel";
import { bosKisisel, dilimAdi, setFormField, type ReceiptFormValues } from "@shared/lib/receiptForm";
import type { FisKalemi } from "@shared/types/receipt";
import { Button, Card, Checkbox, Input, Label, Switch } from "@heroui/react";

interface Props {
  form: ReceiptFormValues;
  onChange: (form: ReceiptFormValues) => void;
  /** Fişin okunan ürünleri; varsa kişisel olanlar işaretlenerek seçilebilir */
  kalemler: readonly FisKalemi[];
}

/** Fişin kişisel kısmı: KDV'si düşülmez, harcamalarda kalır */
export function KisiselCard({ form, onChange, kalemler }: Props) {
  const { kisisel } = form;
  const secili = kisisel ? seciliKalemler(form, kalemler) : [];
  const onerilen = faaliyetDisiSecim(kalemler);
  const yaz = (k: ReceiptFormValues["kisisel"]) => onChange(setFormField(form, "kisisel", k));

  return (
    <Card>
      <Card.Content className="space-y-4">
        <Switch isSelected={!!kisisel} onChange={(acik) => yaz(acik ? bosKisisel() : undefined)}>
          <Switch.Content>
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
            <span className="flex flex-col">
              <span className="text-sm">Bir kısmı kişisel</span>
              <span className="text-xs text-muted">Fişteki kişisel ürünlerin KDV&apos;si düşülmez.</span>
            </span>
          </Switch.Content>
        </Switch>

        {kisisel && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {kisiselAlanlari(form).map((d) => (
                <div key={d} className="space-y-2">
                  <Label htmlFor={`kisisel${d}`}>Kişisel, {dilimAdi(d)} (TL)</Label>
                  <Input
                    fullWidth
                    variant="secondary"
                    id={`kisisel${d}`}
                    placeholder="0,00"
                    className="tabular-nums"
                    value={kisisel[kisiselAnahtar(d)]}
                    onChange={(e) => yaz(kisiselYaz(form, d, e.target.value))}
                  />
                </div>
              ))}
            </div>
            <p className="text-sm text-muted">{kisiselOzeti(form)}</p>

            {kalemler.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium">Ya da kişisel ürünleri seçin</span>
                  {onerilen.length > 0 && (
                    <Button type="button" size="sm" variant="tertiary" onPress={() => yaz(kalemSec(form, kalemler, onerilen))}>
                      Faaliyet dışı görünenleri seç
                    </Button>
                  )}
                </div>
                <ul className="space-y-2">
                  {kalemler.map((k, i) => (
                    <li key={i} className="flex items-center justify-between gap-4">
                      <Checkbox
                        isSelected={secili.includes(i)}
                        isDisabled={!secilebilir(k)}
                        onChange={(acik) => yaz(kalemSec(form, kalemler, acik ? [...secili, i] : secili.filter((x) => x !== i)))}
                      >
                        <Checkbox.Content>
                          <Checkbox.Control>
                            <Checkbox.Indicator />
                          </Checkbox.Control>
                          <span className="flex flex-col">
                            <span className="text-sm">{k.ad}</span>
                            <span className="text-xs text-muted">
                              {secilebilir(k) ? `%${k.kdvOrani} KDV${k.faaliyetDisi ? " · Faaliyet dışı" : ""}` : "KDV oranı okunamadı; tutarı elle yazın"}
                            </span>
                          </span>
                        </Checkbox.Content>
                      </Checkbox>
                      <span className="text-sm tabular-nums whitespace-nowrap">{formatTL(k.tutar)}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted">{KISISEL_INDIRIM_NOTU}</p>
              </div>
            )}
          </>
        )}
      </Card.Content>
    </Card>
  );
}
