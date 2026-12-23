import { buildEnvelope, isLoginFault, parseFault, QNB_URL } from '../supabase/functions/qnb-efatura/soap.ts';

const e = (k: string) => (process.env[k] ?? '').trim();
const HERKESE_ACIK = '6220529513'; // Migros Ticaret A.Ş.
const kendi = e('QNB_VKN');

async function sor(ad: string, op: string, alan: string, vkn: string, goster: boolean) {
  const t = Date.now();
  const res = await fetch(QNB_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: '""' },
    body: buildEnvelope(op, { [alan]: vkn }, e('QNB_USER'), e('QNB_PASS'), { wrap: false }),
    signal: AbortSignal.timeout(60_000),
  });
  const xml = await res.text();
  const fault = parseFault(xml);
  const alanlar: Record<string, number> = {};
  for (const m of xml.matchAll(/<(\w+)>[^<]+<\/\1>/g)) alanlar[m[1]!] = (alanlar[m[1]!] ?? 0) + 1;
  console.log(`\n## ${ad} ${op}: HTTP ${res.status}, ${Date.now() - t} ms, ${xml.length} karakter`);
  if (fault) {
    console.log('hata:', fault.replace(/\d{10,11}/g, '#').split(e('QNB_USER')).join('#').slice(0, 300));
    if (isLoginFault(fault)) process.exit(1); // hesap kilitlenmesin
    return;
  }
  console.log('dolu alanlar:', JSON.stringify(alanlar));
  if (goster) console.log(xml.replace(/^[\s\S]*?<(\w+:)?Body>/, '').slice(0, 2500));
}

await sor('şirket', 'getGibMukellefAllInfo', 'vknTckn', HERKESE_ACIK, true);
await sor('şirket', 'efaturaKullaniciBilgisi', 'vergiTcKimlikNo', HERKESE_ACIK, true);
await sor('kendi', 'getGibMukellefAllInfo', 'vknTckn', kendi, false);
await sor('kendi', 'efaturaKullaniciBilgisi', 'vergiTcKimlikNo', kendi, false);
await sor('olmayan', 'getGibMukellefAllInfo', 'vknTckn', '1234567890', true);
