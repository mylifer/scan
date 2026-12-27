import { Switch, TextInput } from 'react-native';

import { formatTL } from '../lib/format';
import { faaliyetDisiSecim, kalemSec, KISISEL_INDIRIM_NOTU, kisiselAlanlari, kisiselOzeti, kisiselYaz, secilebilir, seciliKalemler } from '../lib/kisiselForm';
import { kisiselAnahtar } from '../lib/kisisel';
import { bosKisisel, dilimAdi, type ReceiptFormValues, setFormField } from '../lib/receiptForm';
import { fontFamily, tabular, type as t, useTheme } from '../lib/theme';
import type { FisKalemi } from '../types/receipt';
import { Icon } from './ui/Icon';
import { FieldRow, ListRow, ListSection } from './ui/List';

interface Props {
  values: ReceiptFormValues;
  onChange: (values: ReceiptFormValues) => void;
  /** Fişin okunan ürünleri; varsa kişisel olanlar işaretlenerek seçilebilir */
  kalemler?: readonly FisKalemi[];
}

/** İade fişi ve fişin kişisel kısmı */
export function FisSecenekleri({ values, onChange, kalemler = values.kalemler ?? [] }: Props) {
  const theme = useTheme();
  const { iade, kisisel } = values;
  const secili = kisisel ? seciliKalemler(values, kalemler) : [];
  const onerilen = faaliyetDisiSecim(kalemler);
  const yaz = (k: ReceiptFormValues['kisisel']) => onChange(setFormField(values, 'kisisel', k));

  return (
    <>
      <ListSection
        footer={
          iade
            ? 'Mağazaya geri verdiğiniz ürünün fişi. Tutarları artı yazın; giderlerinizden ve düşeceğiniz KDV’den çıkarılır.'
            : kisisel
              ? kisiselOzeti(values)
              : undefined
        }>
        <ListRow
          title="İade Fişi"
          icon={{ sf: 'arrow.uturn.backward.circle.fill', ion: 'return-down-back', color: theme.orange }}
          accessory={<Switch value={!!iade} onValueChange={(on) => onChange(setFormField(values, 'iade', on))} accessibilityLabel="İade fişi" />}
        />
        {!iade ? (
          <ListRow
            title="Bir Kısmı Kişisel"
            icon={{ sf: 'person.crop.circle.fill', ion: 'person-circle', color: theme.purple }}
            accessory={<Switch value={!!kisisel} onValueChange={(on) => yaz(on ? bosKisisel() : undefined)} accessibilityLabel="Bir kısmı kişisel" />}
          />
        ) : null}
        {!iade && kisisel
          ? kisiselAlanlari(values).map((d) => (
              <FieldRow key={d} label={dilimAdi(d)}>
                <TextInput
                  value={kisisel[kisiselAnahtar(d)]}
                  onChangeText={(v) => yaz(kisiselYaz(values, d, v))}
                  accessibilityLabel={`Kişisel tutar, ${dilimAdi(d)}`}
                  placeholder="0,00"
                  placeholderTextColor={theme.tertiaryLabel}
                  keyboardType="decimal-pad"
                  selectTextOnFocus
                  style={[t.body, tabular, { color: theme.label, fontFamily, textAlign: 'right', paddingVertical: 11, minWidth: 120, width: '100%' }]}
                />
              </FieldRow>
            ))
          : null}
      </ListSection>
      {!iade && kisisel && kalemler.length ? (
        <ListSection
          header="Kişisel ürünleri seçin"
          headerAction={onerilen.length ? { label: 'Faaliyet Dışı Olanlar', onPress: () => yaz(kalemSec(values, kalemler, onerilen)) } : undefined}
          footer={`Seçtikleriniz yukarıdaki tutarlara yazılır. ${KISISEL_INDIRIM_NOTU}`}>
          {kalemler.map((k, i) => {
            const acik = secili.includes(i);
            const olur = secilebilir(k);
            return (
              <ListRow
                key={i}
                title={k.ad}
                subtitle={olur ? `%${k.kdvOrani} KDV${k.faaliyetDisi ? ' · Faaliyet dışı' : ''}` : 'KDV oranı okunamadı; tutarı elle yazın'}
                value={formatTL(k.tutar)}
                disabled={!olur}
                onPress={() => yaz(kalemSec(values, kalemler, acik ? secili.filter((x) => x !== i) : [...secili, i]))}
                accessory={
                  <Icon sf={acik ? 'checkmark.circle.fill' : 'circle'} ion={acik ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={acik ? theme.blue : theme.tertiaryLabel} />
                }
              />
            );
          })}
        </ListSection>
      ) : null}
    </>
  );
}
