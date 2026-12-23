import { type FaturaKarari, MAX_FAALIYET_FATURA } from '../../../supabase/functions/_shared/faaliyet';
import { formatTL, round2 } from '../../lib/format';
import type { EFatura } from './qnbEfatura';

/*
 * Gelen e-Faturaların "faaliyet dışı" işaretleri (efatura_isaretleri, 011 kurulumu); mobil ve web ortak kullanır.
 * Faaliyet kayıtlıysa daha önce bakılmamış faturalar sırayla sunucuda (qnb-efatura, islem: 'faaliyet') kontrol edilir
 * ve sonuç saklanır: her fatura yalnızca bir kez sorulur. Kullanıcının elle verdiği karar (kaynak: 'elle') değişmez.
 * İşaret yalnızca bilgidir; hiçbir toplamı değiştirmez.
 */

export interface FaturaIsareti {
  /** Faturanın tamamı faaliyet dışı */
  faaliyetDisi: boolean;
  /** Faaliyet dışı satırların sırası (0'dan); faaliyetDisi false ise fatura kısmen faaliyet dışıdır */
  kalemler: number[];
  kaynak: 'otomatik' | 'elle';
}

export type FaturaIsaretDurumu = 'tam' | 'kismi' | 'yok';
export const faturaDurumu = (i: FaturaIsareti | undefined): FaturaIsaretDurumu => (!i ? 'yok' : i.faaliyetDisi ? 'tam' : i.kalemler.length ? 'kismi' : 'yok');

export type FaturaIsaretleri = ReadonlyMap<string, FaturaIsareti>;
export const faturaAnahtari = (ettn: string) => ettn.toLowerCase();
export const faturaIsareti = (isaretler: FaturaIsaretleri, f: Pick<EFatura, 'ettn'>) => isaretler.get(faturaAnahtari(f.ettn));

const TABLE = 'efatura_isaretleri';
/** Tek sorguda sorulan ETTN (adres çok uzamasın) */
const SORGU_ADET = 100;
/** Bir oturumda en çok bu kadar fatura kontrol edilir ("Tümünü Göster" yılların faturasını birden sormasın) */
export const OTURUM_SINIRI = 120;

type Hata = { code?: string; message: string } | null;
interface Sorgu {
  from(table: string): {
    select(columns: string): { in(column: string, values: string[]): PromiseLike<{ data: Record<string, unknown>[] | null; error: Hata }> };
    upsert(rows: Record<string, unknown>[], options: { onConflict: string; ignoreDuplicates?: boolean }): PromiseLike<{ error: Hata }>;
    delete(): { eq(column: string, value: string): PromiseLike<{ error: Hata }> };
  };
}
/** Supabase istemcisi; mobil ve web farklı supabase-js kopyası kullandığı için yalnızca `from` aranır */
interface Istemci {
  from(table: string): unknown;
}
const sorgu = (c: Istemci) => c as unknown as Sorgu;
const kurulumYok = (code?: string) => code === 'PGRST205' || code === '42P01';

/** Otomatik kararları siler (faaliyet değişince yeniden bakılsın); elle verilenler kalır */
async function otomatikIsaretleriSil(client: Istemci): Promise<void> {
  const { error } = await sorgu(client).from(TABLE).delete().eq('kaynak', 'otomatik');
  if (error && !kurulumYok(error.code)) throw new Error(error.message);
}

export interface IsaretDeposuDurumu {
  isaretler: FaturaIsaretleri;
  /** Sırada bekleyen (kontrol edilen dahil) fatura sayısı */
  kalan: number;
  /** Otomatik kontrol bu yüzden durdu */
  hata: string | null;
  /** Kurulum (011) yapılmış ve işaretler okunabildi; değilse ekranlarda işaretle ilgili hiçbir şey gösterilmez */
  hazir: boolean;
  /** Faaliyet değişince artar: açık ekranlar faturalarını yeniden yükler */
  surum: number;
}

export interface IsaretDeposuAyarlari {
  client: Istemci;
  faaliyetGetir: () => Promise<string | null>;
  kontrolEt: (ettnler: string[], faaliyet: string) => Promise<FaturaKarari[]>;
}

const BOS: IsaretDeposuDurumu = { isaretler: new Map(), kalan: 0, hata: null, hazir: false, surum: 0 };

/** Kontrol edilecek fatura: iptal, taslak ve iadeler (satışın iadesi, alış değil) hariç */
const kontrolEdilir = (f: EFatura) => !!f.ettn && !f.iptal && !f.taslak && f.tip !== 'IADE';

export function isaretDeposuKur({ client, faaliyetGetir, kontrolEt }: IsaretDeposuAyarlari) {
  let durum = BOS;
  const dinleyenler = new Set<() => void>();
  /** Veritabanına sorulmuş ETTN'ler */
  const okunan = new Set<string>();
  /** Bu oturumda kontrole gönderilenler: yanıt gelmese de yeniden sorulup kota harcanmaz */
  const denenen = new Set<string>();
  let sira: string[] = [];
  /** QNB'ye faturanın özgün ETTN'si gönderilir (anahtarlar küçük harflidir) */
  const ozgun = new Map<string, string>();
  let calisiyor = false;
  /** QNB girişi reddedildi: hesap kilitlenmesin diye bu oturumda otomatik kontrol yapılmaz */
  let durdu = false;
  /** temizle() ile artar: önceki hesabın ya da faaliyetin sonucu yazılmaz */
  let nesil = 0;

  const yayinla = (yeni: Partial<IsaretDeposuDurumu>) => {
    durum = { ...durum, ...yeni };
    dinleyenler.forEach((d) => d());
  };
  const ekle = (girdiler: Iterable<[string, FaturaIsareti]>, ustune: boolean) => {
    const m = new Map(durum.isaretler);
    for (const [k, v] of girdiler) if (ustune || !m.has(k)) m.set(k, v);
    return m;
  };

  /** Kayıtlı işaretleri okur; kurulum yoksa false */
  async function oku(ettnler: string[], n: number): Promise<boolean> {
    for (let i = 0; i < ettnler.length; i += SORGU_ADET) {
      const parca = ettnler.slice(i, i + SORGU_ADET);
      const { data, error } = await sorgu(client).from(TABLE).select('ettn,faaliyet_disi,kalemler,kaynak').in('ettn', parca);
      if (n !== nesil) return false;
      if (error) {
        if (kurulumYok(error.code)) return false;
        throw new Error(error.message);
      }
      parca.forEach((e) => okunan.add(e));
      const satirlar = (data ?? []).map((r): [string, FaturaIsareti] => [
        String(r.ettn),
        { faaliyetDisi: r.faaliyet_disi === true, kalemler: Array.isArray(r.kalemler) ? r.kalemler.map(Number) : [], kaynak: r.kaynak === 'elle' ? 'elle' : 'otomatik' },
      ]);
      yayinla({ isaretler: ekle(satirlar, false), hazir: true });
    }
    return true;
  }

  async function calis(): Promise<void> {
    if (calisiyor || durdu || !sira.length) return;
    calisiyor = true;
    const n = nesil;
    try {
      const faaliyet = await faaliyetGetir();
      if (n !== nesil) return;
      if (!faaliyet) {
        // Faaliyet yazılmamış: kontrol yapılmaz (yazılınca temizle() ile yeniden başlar)
        sira = [];
        return;
      }
      while (sira.length && n === nesil) {
        const parca = sira.slice(0, MAX_FAALIYET_FATURA);
        yayinla({ kalan: sira.length, hata: null });
        parca.forEach((e) => denenen.add(e));
        const kararlar = await kontrolEt(parca.map((e) => ozgun.get(e) ?? e), faaliyet);
        if (n !== nesil) return;
        const gelen = kararlar.map((k) => ({ ...k, ettn: faturaAnahtari(k.ettn) })).filter((k) => parca.includes(k.ettn));
        if (gelen.length) {
          // Bu arada elle (ya da başka cihazda) verilmiş karar varsa ona dokunulmaz
          const { error } = await sorgu(client)
            .from(TABLE)
            .upsert(gelen.map((k) => ({ ettn: k.ettn, faaliyet_disi: k.faaliyetDisi, kalemler: k.kalemler, kaynak: 'otomatik' })), {
              onConflict: 'user_id,ettn',
              ignoreDuplicates: true,
            });
          if (n !== nesil) return;
          if (error) throw new Error(error.message);
        }
        sira = sira.slice(parca.length);
        yayinla({
          isaretler: ekle(gelen.map((k) => [k.ettn, { faaliyetDisi: k.faaliyetDisi, kalemler: k.kalemler, kaynak: 'otomatik' }]), false),
          kalan: sira.length,
        });
      }
    } catch (e) {
      // Kota, bağlantı ya da QNB sorunu: sıradakileri denemek boşuna; kontrol sonraki açılışta sürer
      if (n === nesil) {
        sira = [];
        if ((e as { loginFailed?: boolean } | null)?.loginFailed) durdu = true;
        yayinla({ hata: e instanceof Error ? e.message : String(e) });
      }
    } finally {
      calisiyor = false;
      if (n === nesil) yayinla({ kalan: sira.length });
      // temizle() sırasında yeni istek geldiyse yeni nesil için sürdür
      else void calis();
    }
  }

  return {
    abone(d: () => void) {
      dinleyenler.add(d);
      return () => {
        dinleyenler.delete(d);
      };
    },
    durum: () => durum,

    /**
     * Gelen faturaların işaretlerini getirir, bakılmamış olanları arka planda kontrol ettirir. Hata fırlatmaz.
     * `kontrol` false: yalnızca kayıtlı işaretler okunur (QNB'ye ulaşılamıyorken yeni istek atılmasın).
     */
    async yukle(faturalar: readonly EFatura[], kontrol = true): Promise<void> {
      const n = nesil;
      const kontrolluk = faturalar.filter(kontrolEdilir);
      kontrolluk.forEach((f) => ozgun.set(faturaAnahtari(f.ettn), f.ettn));
      const uygun = kontrolluk.map((f) => faturaAnahtari(f.ettn));
      const yeni = uygun.filter((e) => !okunan.has(e));
      try {
        if (yeni.length && !(await oku(yeni, n))) return;
      } catch {
        return;
      }
      if (n !== nesil || !kontrol) return;
      const bakilacak = uygun.filter((e) => okunan.has(e) && !durum.isaretler.has(e) && !denenen.has(e) && !sira.includes(e));
      sira.push(...bakilacak.slice(0, Math.max(0, OTURUM_SINIRI - denenen.size - sira.length)));
      await calis();
    },

    /** Kullanıcının kararı: hemen kaydedilir, otomatik kontrol bir daha değiştirmez */
    async degistir(ettn: string, faaliyetDisi: boolean): Promise<void> {
      const k = faturaAnahtari(ettn);
      const n = nesil;
      const { error } = await sorgu(client)
        .from(TABLE)
        .upsert([{ ettn: k, faaliyet_disi: faaliyetDisi, kalemler: [], kaynak: 'elle', updated_at: new Date().toISOString() }], { onConflict: 'user_id,ettn' });
      if (error) throw new Error(kurulumYok(error.code) ? 'Veritabanı güncellemesi henüz yapılmadı.' : error.message);
      if (n !== nesil) return;
      okunan.add(k);
      yayinla({ isaretler: ekle([[k, { faaliyetDisi, kalemler: [], kaynak: 'elle' }]], true) });
    },

    /**
     * Çıkışta ve faaliyet değişirken: bellektekiler unutulur, süren kontrolün sonucu yazılmaz.
     * `yenidenYukle`: açık ekranlar işaretleri baştan getirsin (yeni faaliyet kaydedildi).
     */
    temizle(yenidenYukle = false) {
      nesil++;
      okunan.clear();
      denenen.clear();
      ozgun.clear();
      durdu = false;
      sira = [];
      durum = { ...BOS, surum: durum.surum + (yenidenYukle ? 1 : 0) };
      dinleyenler.forEach((d) => d());
    },
  };
}
export type IsaretDeposu = ReturnType<typeof isaretDeposuKur>;

/** Faaliyeti kaydeder; e-Faturaların otomatik işaretleri yeni faaliyete göre baştan verilir (elle konanlar kalır) */
export async function faaliyetDegistir(client: Istemci, depo: Pick<IsaretDeposu, 'temizle'>, kaydet: () => Promise<void>): Promise<void> {
  // Önce süren kontrol durur: eski faaliyetin sonucu silmeden sonra yazılmasın
  depo.temizle();
  try {
    await kaydet();
    await otomatikIsaretleriSil(client);
  } finally {
    depo.temizle(true);
  }
}

/** Faaliyet dışı faturaların sayısı ve KDV'si (yalnızca ₺; iptal, taslak ve iadeler hariç) */
export function faaliyetDisiFaturalar(faturalar: readonly EFatura[], isaretler: FaturaIsaretleri): { adet: number; kdv: number; kismen: number } {
  const alis = faturalar.filter(kontrolEdilir);
  const tam = alis.filter((f) => faturaDurumu(faturaIsareti(isaretler, f)) === 'tam');
  return {
    adet: tam.length,
    kdv: round2(tam.reduce((t, f) => t + (f.paraBirimi === 'TRY' ? (f.kdv ?? 0) : 0), 0)),
    kismen: alis.filter((f) => faturaDurumu(faturaIsareti(isaretler, f)) === 'kismi').length,
  };
}

/** e-Fatura ve KDV ekranlarındaki açıklama; işaretli fatura yoksa null */
export function faturaIsaretNotu(faturalar: readonly EFatura[], isaretler: FaturaIsaretleri): string | null {
  const { adet, kdv, kismen } = faaliyetDisiFaturalar(faturalar, isaretler);
  const parcalar = [
    adet ? `${adet} gelen e-Fatura faaliyet dışı görünüyor (KDV ${formatTL(kdv)})` : '',
    kismen ? `${kismen} ${adet ? 'faturada' : 'gelen e-Faturada'} yalnızca bazı ürünler faaliyet dışı görünüyor` : '',
  ].filter(Boolean);
  return parcalar.length ? `${parcalar.join(', ')}. Bu yalnızca bilgidir; KDV'leri hesaba dahil.` : null;
}
