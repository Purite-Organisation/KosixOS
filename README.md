# KosixOS — strona projektu

Strona KosixOS działająca na **Cloudflare Workers**: statyczne pliki z `public/`, backend w `src/`,
baza **D1** (wpisy, ankiety, komentarze…) i **R2** (zdjęcia i PDF-y).

> Polityka projektu: **KosixOS znowu jest projektem anty-AI** — do kodu systemu operacyjnego nie jest
> przyjmowany kod generowany przez AI. Zasada dotyczy kodu źródłowego systemu.

## Co jest na stronie

| Adres | Co to |
|---|---|
| `/` | strona główna (galeria, najnowsze wpisy, linki społeczności) |
| `/blog`, `/blog/<slug>` | blog rozwoju systemu + komentarze |
| `/polls` | głosowania rozwoju (ankiety ze zdjęciami) |
| `/docs` | dokumentacja PDF do pobrania (z licznikiem pobrań) |
| `/admin/` | panel administratora |

Panel: blog (Markdown z podglądem), ankiety (otwieranie/zamykanie, zdjęcia przy odpowiedziach, wyniki,
zerowanie), galeria, dokumentacja PDF, biblioteka plików, moderacja komentarzy, usuwanie spamu, bany,
linki (Discord, Reddit, GitHub, YouTube…), ustawienia antyspamu.

## Pierwsze wdrożenie

Wymagany Node.js 20+.

```sh
npm install
npx wrangler login

# 1. Baza i magazyn plików
npx wrangler d1 create kosixos            # skopiuj database_id do wrangler.toml
npx wrangler r2 bucket create kosixos-media
npm run db:init                           # tworzy tabele w D1

# 2. Hasło administratora, klucz szyfrowania i 2FA
npm run setup -- --apply                  # pyta o hasło i wgrywa sekrety do Cloudflare

# 3. Domena: odkomentuj `routes` w wrangler.toml (albo podepnij domenę w panelu Cloudflare)
npm run deploy
```

Skrypt `setup` wyświetli klucz 2FA — dodaj go w aplikacji (Aegis, Google Authenticator, Bitwarden…).
Bez 2FA panel też zadziała, ale zdecydowanie lepiej z nim.

### Lokalnie

```sh
npm run setup -- --dev      # zapisuje .dev.vars (jest w .gitignore)
npm run db:init:local
npm run dev                 # http://localhost:8787  (panel: /admin/)
```

## Bezpieczeństwo panelu

- Hasło przechowywane tylko jako hash **PBKDF2-SHA256** (100 000 iteracji, losowa sól) w sekretach Workera — nie ma go w repo ani w bazie.
- Opcjonalne **2FA (TOTP)** z ochroną przed ponownym użyciem kodu.
- Po **5 błędnych próbach** z jednego adresu (lub 30 łącznie) logowanie jest blokowane na 15 minut.
- Sesja: losowy 256-bitowy token w ciasteczku `__Host-`, `HttpOnly`, `Secure`, `SameSite=Strict`; w bazie trzymany jest tylko jego hash SHA-256. Wygasa po 12 h, można wylogować wszystkie urządzenia.
- Ochrona **CSRF**: każda zmiana wymaga zgodnego nagłówka `Origin` i nagłówka `X-KX-CSRF`.
- Nagłówki: ścisły **CSP** (bez skryptów inline), HSTS, `X-Frame-Options: DENY`, `nosniff`.
- E-maile komentujących szyfrowane **AES-256-GCM**; adresy IP nigdy nie są zapisywane — tylko ich skrót HMAC (do banów, limitów i jednego głosu na osobę).
- Upload: typ pliku sprawdzany po zawartości (PNG/JPG/GIF/WebP/PDF), SVG/HTML blokowane, pliki serwowane z `CSP: sandbox`.
- Komentarze: pułapka na boty (honeypot), limit 3 komentarzy / 10 min, lista słów spamowych, limit linków, moderacja ręczna lub automatyczna, opcjonalnie Cloudflare **Turnstile** (`TURNSTILE_SITE_KEY` + sekret `TURNSTILE_SECRET`).

**Zalecane dodatkowo:** w Cloudflare Zero Trust dodaj aplikację **Access** dla ścieżek `/admin*` i `/api/admin*`
(darmowe do 50 osób) — wtedy do panelu nie dojdzie nikt spoza Twojego e-maila, jeszcze przed hasłem.

Zmiana hasła: `npm run setup -- --apply` (generuje nowe sekrety). Uwaga: nowy `APP_SECRET`
unieważnia zaszyfrowane e-maile, bany i blokadę podwójnych głosów — jeśli chcesz zmienić tylko hasło,
wgraj ręcznie samo `ADMIN_PASSWORD_HASH` (`npx wrangler secret put ADMIN_PASSWORD_HASH`).

Plan Free Workers ma limit 10 ms CPU na żądanie; samo sprawdzenie hasła PBKDF2 może go czasem przekroczyć.
Jeśli logowanie zwraca błąd 1102 / „exceeded CPU”, przejdź na plan Paid (5 $/mies.).

## Struktura

```
public/          strona (HTML, CSS, JS, obrazy) + public/admin/ (panel)
src/worker.js    router, nagłówki bezpieczeństwa, cron sprzątający
src/auth.js      logowanie, sesje, CSRF, blokada brute-force
src/admin.js     API panelu
src/public.js    publiczne API (blog, komentarze, ankiety, dokumentacja, galeria, linki)
src/media.js     upload do R2, serwowanie plików, pobieranie PDF
src/crypto.js    PBKDF2, HKDF, AES-GCM, HMAC, TOTP
schema.sql       schemat bazy D1
scripts/setup-secrets.mjs   generator hasła / kluczy / 2FA
```
