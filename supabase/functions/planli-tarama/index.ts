// Supabase Edge Function: planlanan saati gelen taslak fişleri uygulama açılmadan okur, bitince telefona bildirim gönderir.
//
// Zamanlayıcı (pg_cron, 012 kurulumu) 5 dakikada bir, yalnızca zamanı gelmiş taslak varsa `x-kalem-cron` başlığıyla çağırır.
// Okuma kuralları (istek) planlama anında uygulama tarafından taslağa yazılır; burada yalnızca Gemini'ye iletilir.
// Okunan metin `ham` alanına yazılır, uygulama ilk açılışta çözümler (parseReceiptJson): iki ayrı çözümleyici olmaz.
// Fişin kendisi burada kaydedilmez; kullanıcı onaylayınca uygulama kaydeder.
// Yayın: "Supabase fonksiyonunu yayınla" iş akışı (--no-verify-jwt; kimlik doğrulaması burada yapılır).

const GEMINI_KEY = Deno.env.get('GEMINI_API_KEY') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const BUCKET = 'receipt-images';
/** analyze-receipt ile aynı zincir */
const MODELS = ['gemini-2.5-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest'];
const TRANSIENT = new Set([429, 500, 502, 503, 504]);
const GEMINI_SURE_MS = 40_000;
/** Fonksiyonun sınırı 150 sn: yeni bir istek, en uzun süresi bu bütçeye sığıyorsa başlatılır */
const BUTCE_MS = 130_000;
const ISTEK_PAYI_MS = GEMINI_SURE_MS + 10_000;
/** Dakikalık istek sınırına takılmamak için iki fiş arası */
const ARALIK_MS = 4_000;
const MAX_DENEME = 3;
const ADET = 40;
/** Yarıda kalan okuma bu süreden sonra yeniden alınır (draftProcessor.ts → SUNUCU_KILIT_MS ile aynı) */
const KILIT_MS = 10 * 60_000;
/** Kota/yoğunluk: bekleyen fişler bu kadar ertelenir */
const ERTELEME_MS = 60 * 60_000;

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));

function rest(path: string, init: RequestInit & { prefer?: string } = {}) {
  const { prefer, ...kalan } = init;
  const headers: Record<string, string> = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' };
  if (prefer) headers.Prefer = prefer;
  return fetch(`${SUPABASE_URL}${path}`, { ...kalan, headers });
}

async function cronDogrula(gizli: string): Promise<boolean> {
  const res = await rest('/rest/v1/rpc/kalem_cron_dogrula', { method: 'POST', body: JSON.stringify({ p_gizli: gizli }) });
  return res.ok && (await res.json().catch(() => false)) === true;
}

interface Taslak {
  id: string;
  user_id: string;
  image_path: string;
  deneme: number;
  istek: { system?: unknown; user?: unknown; schema?: unknown };
}

/** Zamanı gelmiş ya da okuması yarıda kalmış taslaklar */
function bekleyenFiltresi(): string {
  const eski = new Date(Date.now() - KILIT_MS).toISOString();
  return `(status.eq.scheduled,and(status.eq.processing,islem_at.lt."${eski}"))`;
}

function bekleyenler(ek: Record<string, string>): URLSearchParams {
  return new URLSearchParams({ istek: 'not.is.null', scheduled_for: `lte.${new Date().toISOString()}`, or: bekleyenFiltresi(), ...ek });
}

async function zamaniGelenler(): Promise<Taslak[]> {
  const res = await rest(`/rest/v1/receipt_drafts?${bekleyenler({ select: 'id,user_id,image_path,deneme,istek', order: 'scheduled_for.asc,created_at.asc', limit: String(ADET) })}`);
  if (!res.ok) throw new Error(`Taslaklar alınamadı: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return ((await res.json()) as Taslak[]).map((t) => ({ ...t, deneme: Number(t.deneme ?? 0) }));
}

/** Taslağı bu çalışma için kilitler; kullanıcı iptal ettiyse ya da başka bir çalışma aldıysa false */
async function kilitle(id: string): Promise<boolean> {
  const res = await rest(`/rest/v1/receipt_drafts?${bekleyenler({ id: `eq.${id}` })}`, {
    method: 'PATCH',
    prefer: 'return=representation',
    body: JSON.stringify({ status: 'processing', islem_at: new Date().toISOString(), error: null }),
  });
  return res.ok && ((await res.json().catch(() => [])) as unknown[]).length === 1;
}

async function yaz(id: string, degerler: Record<string, unknown>): Promise<void> {
  const res = await rest(`/rest/v1/receipt_drafts?id=eq.${id}&status=eq.processing`, { method: 'PATCH', body: JSON.stringify(degerler) });
  if (!res.ok) throw new Error(`Taslak yazılamadı: ${res.status}`);
}

const ertele = (id: string) => yaz(id, { status: 'scheduled', scheduled_for: new Date(Date.now() + ERTELEME_MS).toISOString(), islem_at: null });

/** Kalıcı hata: üçüncü denemede "okunamadı" olur (kullanıcı elle yeniden taratabilir) */
async function hataYaz(t: Taslak, mesaj: string): Promise<void> {
  const deneme = t.deneme + 1;
  await yaz(
    t.id,
    deneme >= MAX_DENEME
      ? { status: 'failed', error: mesaj, deneme, istek: null, scheduled_for: null, islem_at: new Date().toISOString() }
      : { status: 'scheduled', deneme, islem_at: null },
  );
}

function base64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Hizmet anahtarı bütün klasörleri okuyabilir: yalnızca taslak sahibinin kendi klasöründeki fotoğraf okunur */
const kendiFotografi = (t: Taslak) => t.image_path.startsWith(`${t.user_id}/`) && !t.image_path.split('/').includes('..');

async function fotograf(path: string): Promise<string> {
  const res = await rest(`/storage/v1/object/${BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Fotoğraf indirilemedi: ${res.status}`);
  return base64(new Uint8Array(await res.arrayBuffer()));
}

type Sonuc = { text: string } | { status: number; message: string };

async function generate(model: string, image: string, istek: Taslak['istek']): Promise<Sonuc> {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      signal: AbortSignal.timeout(GEMINI_SURE_MS),
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: istek.system }] },
        contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/jpeg', data: image } }, { text: istek.user }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: istek.schema, temperature: 0 },
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { status: res.status, message: json?.error?.message ?? `HTTP ${res.status}` };
    const text = json?.candidates?.[0]?.content?.parts?.find((p: { text?: string }) => p.text)?.text;
    return text ? { text } : { status: 502, message: 'Gemini boş yanıt döndürdü.' };
  } catch (e) {
    return { status: 504, message: e instanceof Error ? e.message : String(e) };
  }
}

/** Modelleri sırayla dener; süre bütçesi yetmezse zinciri keser */
async function oku(image: string, istek: Taslak['istek'], basla: number): Promise<Sonuc> {
  let gecici: Sonuc | null = null;
  let son: Sonuc = { status: 504, message: 'Süre yetmedi' };
  for (const [i, model] of MODELS.entries()) {
    if (i && Date.now() - basla + ISTEK_PAYI_MS > BUTCE_MS) return gecici ?? son;
    son = await generate(model, image, istek);
    if ('text' in son) return son;
    if (TRANSIENT.has(son.status)) {
      gecici ??= son;
      continue;
    }
    if (i === 0 || son.status === 401 || son.status === 403) break;
  }
  return gecici ?? son;
}

const jsonMu = (text: string) => {
  try {
    const o = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    return !!o && typeof o === 'object';
  } catch {
    return false;
  }
};

async function sayi(filtre: Record<string, string>): Promise<number> {
  const res = await rest(`/rest/v1/receipt_drafts?${new URLSearchParams({ select: 'id', limit: '1', ...filtre })}`, { prefer: 'count=exact' });
  await res.body?.cancel();
  return Number(res.headers.get('content-range')?.split('/')[1]) || 0;
}

/** Kullanıcının zamanı gelmiş fişi kalmadıysa tek bildirim gönderir (firma adı ve tutar yazılmaz) */
async function bildir(userId: string, okunamayan: number): Promise<boolean> {
  const kisi = `eq.${userId}`;
  const [kalan, hazir] = await Promise.all([
    sayi(Object.fromEntries(bekleyenler({ user_id: kisi }))),
    sayi({ user_id: kisi, status: 'eq.ready', ham: 'not.is.null' }),
  ]);
  if (kalan || !(hazir || okunamayan)) return false;
  const res = await rest(`/rest/v1/bildirim_cihazlari?select=token&user_id=${kisi}`);
  const cihazlar = res.ok ? ((await res.json()) as { token: string }[]).map((c) => c.token).slice(0, 100) : [];
  if (!cihazlar.length) return false;
  const body = [hazir ? `${hazir} fiş okundu, onayınızı bekliyor.` : '', okunamayan ? `${okunamayan} fiş okunamadı.` : ''].filter(Boolean).join(' ');
  const push = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(cihazlar.map((to) => ({ to, title: 'Planlı tarama bitti', body, data: { kind: 'planli-tarama' } }))),
  });
  const biletler = ((await push.json().catch(() => ({}))) as { data?: { status?: string; details?: { error?: string } }[] }).data ?? [];
  // Uygulaması kaldırılmış telefonlar listeden düşer
  await Promise.all(
    biletler.map((b, i) =>
      b.details?.error === 'DeviceNotRegistered' && cihazlar[i]
        ? rest(`/rest/v1/bildirim_cihazlari?${new URLSearchParams({ user_id: kisi, token: `eq.${cihazlar[i]}` })}`, { method: 'DELETE' })
        : null,
    ),
  );
  return push.ok;
}

async function calistir() {
  const basla = Date.now();
  const ozet = { okundu: 0, hata: 0, ertelendi: 0, bildirim: 0 };
  const kisiler = new Map<string, number>();
  const liste = await zamaniGelenler();
  let sonIstek = 0;
  let durdu = false;
  for (const t of liste) {
    const bekleme = Math.max(0, sonIstek + ARALIK_MS - Date.now());
    if (!durdu && Date.now() - basla + bekleme + ISTEK_PAYI_MS > BUTCE_MS) break; // kalanlar 5 dakika sonraki çağrıda
    if (!(await kilitle(t.id))) continue;
    if (!kisiler.has(t.user_id)) kisiler.set(t.user_id, 0);
    if (durdu) {
      await ertele(t.id);
      ozet.ertelendi += 1;
      continue;
    }
    const hata = async (mesaj: string) => {
      ozet.hata += 1;
      if (t.deneme + 1 >= MAX_DENEME) kisiler.set(t.user_id, kisiler.get(t.user_id)! + 1);
      await hataYaz(t, mesaj);
    };
    if (!kendiFotografi(t) || typeof t.istek?.system !== 'string' || typeof t.istek.user !== 'string') {
      await hata('Fotoğraf okunamadı.');
      continue;
    }
    let image: string;
    try {
      image = await fotograf(t.image_path);
    } catch {
      await hata('Fotoğraf indirilemedi.');
      continue;
    }
    if (bekleme) await bekle(bekleme);
    sonIstek = Date.now();
    const r = await oku(image, t.istek, basla);
    if ('text' in r) {
      if (!jsonMu(r.text)) {
        await hata('Fiş okunamadı.');
        continue;
      }
      await yaz(t.id, { status: 'ready', ham: r.text, result: null, istek: null, scheduled_for: null, error: null });
      ozet.okundu += 1;
    } else if (TRANSIENT.has(r.status) || r.status === 401 || r.status === 403) {
      // Kota, yoğunluk ya da anahtar sorunu: kalanları denemek boşuna; hepsi ertelenir, deneme hakkı yanmaz
      durdu = true;
      await ertele(t.id);
      ozet.ertelendi += 1;
    } else {
      await hata('Fiş okunamadı.');
    }
  }
  for (const [userId, okunamayan] of kisiler) {
    // Bildirim gönderilemese de okunan fişler hazırdır
    if (await bildir(userId, okunamayan).catch(() => false)) ozet.bildirim += 1;
  }
  return ozet;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return reply(405, { message: 'Yalnızca POST' });
  if (!SUPABASE_URL || !SERVICE_KEY) return reply(500, { message: 'Sunucuda SUPABASE_SERVICE_ROLE_KEY yok.' });
  const cron = req.headers.get('x-kalem-cron');
  if (!cron || !(await cronDogrula(cron))) return reply(401, { message: 'Geçersiz zamanlayıcı anahtarı.' });
  if (!GEMINI_KEY) return reply(500, { message: 'Sunucuda GEMINI_API_KEY tanımlı değil.' });
  try {
    return reply(200, await calistir());
  } catch (e) {
    return reply(500, { message: e instanceof Error ? e.message : String(e) });
  }
});
