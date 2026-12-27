import type { EFatura, Yon } from '../../supabase/functions/qnb-efatura/soap';
import type { ReceiptRecord } from '../types/receipt';

/** KDV ekranında bir tutara dokununca açılan liste: o tutarı oluşturan fişler ya da faturalar (mobil ve web ortak) */
export interface KdvListe {
  baslik: string;
  /** Listenin neden böyle olduğu (ör. sayılmayan fişler) */
  aciklama?: string;
  fisler: ReceiptRecord[];
  faturalar: EFatura[];
  yon: Yon;
}

export const fisListesi = (baslik: string, fisler: ReceiptRecord[] = [], aciklama?: string): KdvListe => ({ baslik, fisler, faturalar: [], yon: 'gelen', ...(aciklama ? { aciklama } : {}) });

export const faturaListesi = (baslik: string, faturalar: EFatura[], yon: Yon, aciklama?: string): KdvListe => ({ baslik, fisler: [], faturalar, yon, ...(aciklama ? { aciklama } : {}) });

export const listeBos = (l: KdvListe) => !l.fisler.length && !l.faturalar.length;

export const SAYILMAYAN = {
  eslesen: 'Bu fişler bir e-Faturayla aynı alışveriş olduğu için iki kez sayılmadı.',
  suresiGecen: 'Bu fişlerin KDV indirim süresi doldu; hesaba katılmadı.',
  kdvDisi: "Bu fişleri “KDV'ye dahil değil” olarak işaretlediniz; hesaba katılmadı.",
  haric: 'Bu faturalar olağan dışı yüksek tutarlı olduğu için hesaba katılmadı.',
} as const;

/** Mobilde listeyi yeni ekrana taşımak için (adres çubuğuna sığmaz); ekran açılırken okunur */
let secim: KdvListe | null = null;
export const kdvListeSec = (l: KdvListe) => {
  secim = l;
};
export const secilenKdvListe = () => secim;
