This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Web Application (`web/` — Next.js 16 + HeroUI v3)

The web dashboard is a modern desktop-first Next.js 16 (App Router) application located in the `web/` subfolder. It is statically exported and published to GitHub Pages (`https://mylifer.github.io/scan/`). Detailed handover context is in `CLAUDE_CODE_HANDOVER.md`.

### Web Commands
```bash
cd web
npm run dev        # Next.js development server
npm run typecheck  # TypeScript check
npm run lint       # ESLint check
npm test           # Vitest unit tests (13 test files, 56 tests)
npm run build      # Static export build (out/)
# from the repo root: browser tests of the panel (mock backend, needs Playwright)
npm run test:e2e:web
```

### Design Standards for Web
- **Typography:** Use only `Geist Sans` with `tabular-nums` for amounts and numbers. No `font-mono`.
- **Badges:** Emojis are deprecated; use `CategoryBadge` (`components/category-badge.tsx`, HeroUI `Chip` with dotColor status dot + 2-letter uppercase monogram). Other badges use HeroUI `Chip`.
- **UI library:** All design components come from **HeroUI v3** (`@heroui/react`, compound API: `Card.Header`, `Modal.Backdrop`, `Table.Content`…; styles via `@import "@heroui/styles"` in `globals.css`). There is no `components/ui/` folder and no shadcn/Radix/sonner — don't reintroduce them. HeroUI has no sidebar: `components/layout/sidebar-shell.tsx` provides it (HeroUI `Drawer` on mobile). Toasts: `toast` from `@heroui/react` (`toast.danger`, not `error`). Docs: https://heroui.com/docs/react
- **Tokens:** HeroUI semantics — `text-muted` = secondary text (old `text-muted-foreground`), `bg-default` = neutral fill, `bg-accent` = turquoise brand, `bg-surface` = cards, `bg-overlay` = popovers, `danger` = destructive. Theme overrides live in `globals.css` (`:root` / `.dark`).
- **Tables:** HeroUI `Table` is React Aria based — every table needs one `Table.Column isRowHeader`, row checkboxes must use `slot="selection"` with `selectionMode` on `Table.Content`, and clickable rows use `onAction`.
- **Native look (mandatory):** Components must look exactly like heroui.com. Never pass appearance classes (bg, border, rounded, shadow, padding, height, font size/weight, text colour, transitions) to HeroUI components or override their BEM classes in `globals.css` — that breaks HeroUI's look and its built-in animations (tab indicator, press scale, overlay transitions). Only layout classes (width, margin, gap, flex/grid placement, alignment, `whitespace-nowrap`) are allowed. Use props for variants (`variant`, `color`, `size`, `fullWidth`). Cards are plain `Card`, tables are plain `Table` (not wrapped in a `Card`), search boxes are `SearchField`, progress is `ProgressBar`, removable filters are `TagGroup`. The only theme override is the turquoise brand `--accent`. Fields (`Input`, `TextArea`, `Select`, `SearchField`) inside a `Card`, `Modal` or other surface use `variant="secondary"` (grey fill) — the default white field disappears on a white surface; fields on the page background keep the default. Neutral `Chip`s use `variant="secondary"` (never default-colour `soft`, which is invisible on white); coloured status chips use `variant="soft"` with a `color`. Status/warning banners are `Alert`.
- **KDV period:** Receipts sent to the accountant in month M are deducted in M−1; unsent receipts in (current month − 1); never earlier than the receipt's own month. Single source: `fisKdvAyi` / `kdvFisFiltresi` in `src/lib/kdvAy.ts` (shared by mobile and web). VAT of a receipt dated in year Y is deductible only up to the December Y+1 period (`kdvSuresiGecti`); expired receipts are excluded and reported in `fis.suresiGecen`.
- **Two different "devreden":** late receipts (`fis.devredenler`, labelled "Ocak tarihli fişler") are NOT the official "önceki dönemden devreden KDV". The latter starts from the amount the user enters from the last declaration (`user_extras`, migration 010) and is chained month by month in `src/lib/devredenKdv.ts`; if any month in between is unavailable, show a notice, never a guessed number.
- **Receipt marks:** "Faaliyet dışı" (reminder only) and "KDV'ye dahil değil" (left out of the KDV calculation, still in spending) are two reserved entries of `etiketler`, defined in `src/lib/fisIsareti.ts`; no DB column. Compare with `isaretli`, write with `isaretleReceipts` (it re-reads tags first), and subtract `kdvDisiToplam` wherever a "KDV alacağı" total is shown.
- **Amounts must be exact (official use):** never read an unparseable amount as 0 (`tutarHatasi`), never drop something silently (missing months, unknown VAT, foreign-currency invoices go through `kdvUyarilari` and are shown above the result), and ask before saving a receipt whose VAT does not fit its total (`fisTutarlilik.ts`, `confirmTutar`; bulk approval skips it). Any change to VAT, expenses or profit must keep `src/__tests__/hesapCekirdegi.test.ts` green: it recomputes random businesses independently of the app code. Extend its oracle when a rule changes.
- **Receipt ↔ e-invoice matching:** only `src/lib/eslestirme.ts` (`eslestir`, `tekilFaturalar`); VAT, expenses and profit share it. "KDV'ye dahil değil" and the personal part also apply when the receipt has an e-invoice (`dahilDegil`).
- **Refund receipts (migration 013):** saved with negative amounts; the form always shows positive amounts plus the "İade fişi" switch. All amounts of one receipt have the same sign (DB check).
- **Personal part (migration 013):** `receipts.kisisel` (`{t0,t1,t10,t20,kalemler?}`, VAT-included amounts per rate). Its VAT is not deductible and its net is not an expense in profit; it stays in total spending. Rules: `src/lib/kisisel.ts`, shared form logic `src/lib/kisiselForm.ts`. Send the column only when set or cleared (works before the migration).
- **Editing a sent receipt:** if a change affects the accountant (`muhasebeyiEtkiler`), both mobile and web ask whether the corrected receipt will be sent again.
- **Automatic activity check (migration 011):** the user writes their activity in Settings (`user_extras.faaliyet`; empty = off; never hard-code it or put a real one in this public repo). The rule text and schemas live in `supabase/functions/_shared/faaliyet.ts`. Receipts are checked in the same read request (items get `faaliyetDisi`, the receipt gets `faaliyet dışı` or the third reserved tag `kısmen faaliyet dışı` before saving; saved receipts are never re-tagged). Incoming e-invoices are checked once by `qnb-efatura` (`islem: 'faaliyet'`) through the shared store `src/services/efatura/faturaIsaretleri.ts` and kept in `efatura_isaretleri`; rows with `kaynak: 'elle'` are the user's decision and are never overwritten. These marks never change any total.
- **Official title by VKN:** `qnb-efatura` `islem: 'unvan'` asks QNB `efaturaKullaniciBilgisi` (registered e-Fatura users only; `getGibMukellefAllInfo` answers only for the account's own number). Shared logic: `src/lib/unvan.ts` (name comparison, texts) and `src/services/efatura/unvanSorgu.ts`. It is a hint in the receipt form: it never blocks saving and never changes the firm name by itself (except the empty name after a QR scan). Failures stay silent. A buyer number is compared only with a number of the same kind (TCKN/VKN).
- **Invalid VKN never blocks saving (user's decision):** a VKN/TCKN that fails its length or check digit is dropped by `gecerliVkn` in `fromFormValues` and `parseReceiptJson`, the form shows a warning, and the save message says it was removed (`vknSilindiNotu`). Never add it back to `validateForm`. A valid number whose official title differs from the firm name is kept (it can be a shop name).
- **"Sorun Değil" on data checks:** duplicate and invalid-VKN warnings come only from `src/lib/kontrol.ts` (`mukerrerGruplari`, `hataliVknler`; web Fişler page and Ay Kapanışı on both apps). A dismissal is a reserved tag per check (`mükerrer değil`, `VKN kontrol edildi`), never changes a total, and a duplicate group stays hidden only while every receipt in it has the tag.
- **Leaving a screen with unsaved changes:** use `useConfirmLeave` only. In Expo Router 58 a blocked exit continues with `repeat()`; `navigation.dispatch(data.action)` is blocked again forever (React #185, blank screen). Never filter an error out of the e2e tests.
- **Expenses:** "Toplam Gider", budget, categories and estimated profit = receipts + incoming e-invoices with duplicates counted once; single source `src/lib/giderler.ts` (web hook `useGiderler`). "Tüm Zamanlar" and the web Fişler page are receipts only. Never query QNB in the background except through `donemGetirArkaPlan` (mobile) / `fetchDonemArkaPlan` (web): they stop after a login error so the account is not locked.
- **Scheduled scan (migration 012):** `supabase/functions/planli-tarama` reads due drafts on the server and stores the raw text in `receipt_drafts.ham`; the client parses it with `parseReceiptJson`. Don't add a second parser. The app takes a server-planned draft over only through `claimDrafts`.
- **iCloud backup (phone):** "Tam Yedek Al" and the weekly automatic backup write to an iCloud Drive folder the user picks once. Native part: local Expo module `modules/icloud-yedek` (security-scoped bookmark, no iCloud entitlement, so signing is unchanged); rules `src/lib/icloudYedek.ts`; flow `src/services/backup/icloudYedek.ts`. A backup counts as taken only when iOS reports the file as uploaded; old ones are deleted only after that, and only files this phone recorded. Builds before 1.67.0 lack the module: always go through `icloudModulu.ts` (null when missing).
- **Native package versions:** Expo's precompiled iOS parts only work together in the versions released with the installed `expo` (1.66.0's first TestFlight build crashed at launch because `expo-modules-core` was newer than `react-native`). They are pinned exactly in `package.json`; `src/__tests__/yerelSurumler.test.ts` guards this. Never bump one alone (also not through `npm audit fix`): upgrade `expo` and all of them together, then try a TestFlight build.
- **Opening animation:** `src/components/AcilisOrtusu.tsx` must use React Native's own `Animated`, not Reanimated (cold-start crash, reanimated #11502).
- **Send date:** marking a receipt as sent defaults to today; another day can be chosen (or a saved one corrected) through `SentDateHost` (mobile) / `SentDateDialog` (web). Rules live in `src/lib/gonderim.ts` (`gonderimAni`, `gonderimGunuHatasi`): never a future day, never before the receipt's own date. The day decides the KDV period.
- **Shipments list ("Gönderimler"):** no package is stored; `src/lib/gonderimler.ts` (mobile and web) derives it from `muhasebe_gonderildi_at`, grouped by send month (Türkiye time) and then by day. The title is the send month; the KDV period is written next to it because it is usually the month before.
- **"Farklı Fiş, Kaydet":** the answer is kept (`farkliFisYaz` in `src/lib/kontrol.ts`): with exactly one certain match both receipts get `mükerrer değil`.
- **Reviews and feature suggestions:** besides screens, walk through what happens when the user does something late, by mistake, partially, in reverse (undo, return, cancel) or on the other device, and list those gaps first.
- **Bulk actions:** the same four everywhere, mobile and web: Kategori, İşaretle, Gönderildi, Sil.
- **Currency:** `formatTL` already returns "₺1.234,56"; never append " TL".
- **e-Fatura:** The UBL KDV fallback lives in `supabase/functions/qnb-efatura/index.ts` (`tutarlariTamamla`); there is no `ublFallback.ts`. "Tümünü Göster" (`fetchAllFaturalar` in `web/src/lib/efatura.ts`) must keep 3-way concurrency, surface failed months/warnings, and never cache incomplete results.
- **Version skew:** Keep `VersionGuard`, `(app)/error.tsx` and the `_next/static` cache step in `deploy-web.yml`; GitHub Pages can't use Next's `deploymentId` protection. In Next 16, `error.tsx` receives `retry` (not `reset`).
- Always run root tests (`npm test -- --run`) and web tests (`cd web && npm test && npm run typecheck`) before committing.

## Devir teslim (bütün yapay zekâ araçları için)

Bu projede farklı zamanlarda farklı araçlar çalışır (Claude, Codex, Antigravity).
Ortak hafıza sohbetler değil, bu depodur.

- **Başlarken:** depoyu güncelle, `DURUM.md`'yi ve son commit'leri oku. Not kodla
  çelişirse koda güven ve notu düzelt.
- **İş bitince ya da yarım kalınca**, son yanıttan önce `DURUM.md`'yi güncelle: şu anki
  durum, yarım kalanlar, denenip işe yaramayanlar, kullanıcının kararları ve nedenleri,
  sıradaki adım. Kullanıcıdan hatırlatma ya da onay bekleme.
- `DURUM.md` değişiklik listesi değildir, onu git tutar. En üstte güncel durum durur;
  eskiyen ayrıntı kısaltılır ya da silinir (git geçmişinde kalır).
- Kalıcı kurallar `DURUM.md`'ye değil bu dosyaya yazılır.
- Not, kodla aynı commit'te gider. Yalnızca not değiştiyse commit ve birleştirme başlığına
  `[skip ci]` yazılır; yoksa web ve iPhone boş yere yeniden yayınlanır.
- Depo **herkese açık**: şifre, anahtar, gerçek kişisel veri (ad, e-posta, konum, tutar) yazılmaz.
- `.devir/denetle.sh` bunu kendiliğinden denetler: kod değişip not güncellenmediyse
  işi bitirmeden seni bir kez geri gönderir. Kaldırma, devre dışı bırakma.
