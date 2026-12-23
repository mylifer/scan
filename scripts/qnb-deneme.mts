// Yalnızca sayıları yazdırır; hiçbir unvan ve vergi numarası günlüğe girmez.
import { isValidTckn, isValidVkn } from '../src/lib/receiptExtras.ts';
import { buildEnvelope, isLoginFault, parseFault, parseReturns, QNB_URL } from '../supabase/functions/qnb-efatura/soap.ts';

const e = (k: string) => (process.env[k] ?? '').trim();
async function cagir(op: string, alan: string, vkn: string) {
  const res = await fetch(QNB_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: '""' },
    body: buildEnvelope(op, { [alan]: vkn }, e('QNB_USER'), e('QNB_PASS'), { wrap: false }),
    signal: AbortSignal.timeout(30_000),
  });
  const xml = await res.text();
  const fault = parseFault(xml);
  if (fault && isLoginFault(fault)) { console.log('giriş hatası'); process.exit(1); }
  return { fault: fault?.replace(/\d{10,11}/g, '#') ?? null, unvan: parseReturns(xml)[0]?.unvan ?? '' };
}
const r = await fetch(`https://api.supabase.com/v1/projects/${e('PROJECT_REF')}/database/query/read-only`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${e('SUPABASE_ACCESS_TOKEN')}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: "select vkn, count(*)::int n, array_agg(distinct firma_adi) adlar from receipts where coalesce(vkn,'')<>'' group by vkn" }),
});
const rows = (await r.json()) as { vkn: string; n: number; adlar: string[] }[];
const say = (s: string) => new Set(s.toLocaleUpperCase('tr-TR').normalize('NFD').replace(/\p{M}/gu, '').replace(/İ|ı/g, 'I').split(/[^A-Z0-9]+/).filter((w) => w.length > 2 && !/^(SAN|TIC|LTD|STI|VE|SANAYI|TICARET|LIMITED|SIRKETI|ANONIM|GIDA|TUR|TURIZM|RESTORAN|RESTAURANT|INSAAT|INS|PAZ|HIZ)$/.test(w)));
const ozet: Record<string, number> = {};
const art = (k: string, n = 1) => (ozet[k] = (ozet[k] ?? 0) + n);
const sira = [...rows];
await Promise.all([1, 2, 3].map(async () => {
  for (let x = sira.pop(); x; x = sira.pop()) {
    const tur = x.vkn.length === 11 ? 'TCKN' : 'VKN';
    const gecerli = tur === 'VKN' ? isValidVkn(x.vkn) : isValidTckn(x.vkn);
    if (!gecerli) { art('hane hatalı'); continue; }
    const k = await cagir('efaturaKullaniciBilgisi', 'vergiTcKimlikNo', x.vkn);
    art(`${tur} ${k.unvan ? 'unvan var' : k.fault ? `hata: ${k.fault.slice(0, 60)}` : 'kayıt yok'}`);
    if (k.unvan) {
      art('unvanı bulunan fiş', x.n);
      const u = say(k.unvan);
      art(x.adlar.some((a) => [...say(a)].some((w) => u.has(w))) ? 'ad benziyor' : 'ad benzemiyor');
    } else if ((ozet.denenen ?? 0) < 12) {
      art('denenen');
      const g = await cagir('getGibMukellefAllInfo', 'vknTckn', x.vkn);
      art(`GİB kaydı ${tur}: ${g.unvan ? 'unvan var' : (g.fault ?? 'boş').slice(0, 60)}`);
    }
  }
}));
console.log('farklı numara', rows.length, 'fiş', rows.reduce((t, x) => t + x.n, 0), 'kendi numara uzunluğu türü', e('QNB_VKN').length === 11 ? 'TCKN' : 'VKN');
console.log(JSON.stringify(ozet, null, 1));
