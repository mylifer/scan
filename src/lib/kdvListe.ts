import type { EFatura, Yon } from '../../supabase/functions/qnb-efatura/soap';
import type { ReceiptRecord } from '../types/receipt';
import type { KdvAy } from './kdvAy';
import { eksikEslesmeNotu } from './kdvDonemi';
import { indirilecekFisKdv } from './kisisel';

/** KDV ekranında bir tutara dokununca açılan liste: o tutarı oluşturan fişler ya da faturalar (mobil ve web ortak) */
export interface KdvListe {
  baslik: string;
  /** Listenin neden böyle olduğu (ör. sayılmayan fişler) */
  aciklama?: string;
  fisler: ReceiptRecord[];
  faturalar: EFatura[];
  yon: Yon;
  /** Fişlerin yalnızca hesaba giren KDV'si toplanır (kişisel kısım hariç) */
  indirilecek?: boolean;
}

/** Listede fişin KDV'si */
export const listeKdv = (l: Pick<KdvListe, 'indirilecek'>, r: ReceiptRecord) => (l.indirilecek ? indirilecekFisKdv(r) : r.toplam_kdv);

/** Hesaba katılan fişler: KDV'leri kişisel kısımları çıkarılmış olarak toplanır */
export const sayilanFisler = (baslik: string, fisler: ReceiptRecord[] = []): KdvListe => ({ ...fisListesi(baslik, fisler), indirilecek: true });

export const fisListesi = (baslik: string, fisler: ReceiptRecord[] = [], aciklama?: string): KdvListe => ({ baslik, fisler, faturalar: [], yon: 'gelen', ...(aciklama ? { aciklama } : {}) });

export const faturaListesi = (baslik: string, faturalar: EFatura[], yon: Yon, aciklama?: string): KdvListe => ({ baslik, fisler: [], faturalar, yon, ...(aciklama ? { aciklama } : {}) });

export const listeBos = (l: KdvListe) => !l.fisler.length && !l.faturalar.length;

export const SAYILMAYAN = {
  eslesen: 'Bu fişler bir e-Faturayla aynı alışveriş olduğu için iki kez sayılmadı.',
  suresiGecen: 'Bu fişlerin KDV indirim süresi doldu; hesaba katılmadı.',
  kdvDisi: "Bu fişleri “KDV'ye dahil değil” olarak işaretlediniz; hesaba katılmadı.",
  dahilDegil: "Bu fişlerin e-Faturası da var. KDV faturadan sayıldığı için, fişte ayırdığınız kısım (ya da “KDV'ye dahil değil” işaretliyse tamamı) buradan ayrıca düşüldü.",
  haric: 'Bu faturalar olağan dışı yüksek tutarlı olduğu için hesaba katılmadı.',
} as const;

/** Dövizli faturalar sessizce atlanmaz */
export const dovizliNotu = (adet: number | undefined) =>
  adet ? `${adet} dövizli fatura hesaba katılmadı; KDV'sini muhasebeciniz ayrıca eklemeli.` : null;

export const KDV_KESIN_DEGIL = "Bu ayın KDV'si kesin değil";

/** KDV hesabının kesinliğini etkileyen, sessizce geçilmemesi gereken notlar (mobil ve web) */
export function kdvUyarilari(k: KdvAy, durum: { eksikEslesmeAylari?: readonly string[]; qnbUyarilari?: readonly string[] }): string[] {
  return [
    ...(durum.qnbUyarilari ?? []),
    eksikEslesmeNotu(durum.eksikEslesmeAylari ?? []),
    k.gelenEfatura.eksik ? `${k.gelenEfatura.eksik} gelen e-Faturanın KDV bilgisi QNB'den gelmedi; 0 sayıldı.` : null,
    k.gidenEksik ? `${k.gidenEksik} giden faturanın KDV bilgisi QNB'den gelmedi; 0 sayıldı.` : null,
    dovizliNotu(k.dovizli),
  ].filter((n): n is string => !!n);
}

/** Mobilde listeyi yeni ekrana taşımak için (adres çubuğuna sığmaz); ekran açılırken okunur */
let secim: KdvListe | null = null;
export const kdvListeSec = (l: KdvListe) => {
  secim = l;
};
export const secilenKdvListe = () => secim;
