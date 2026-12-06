# Briefing: Gewinnspiel-Mechanik für die instant-Plattform (Gutscheine, Tanzschulen, Studios)

Zum Einfügen in ein anderes Claude-Projekt. Beschreibt, wie das Gewinnspiel der Weihnachtsmarkt-Lounge
gebaut ist (Stack: Vite + React + TypeScript, Supabase mit Postgres/Edge Functions/pg_cron, Brevo für Mails),
und wie es auf ein Gutschein-System übertragen wird. Abschnitt 1–6 = so ist es gebaut. Abschnitt 7–9 =
Übertragung und Vorschläge für die instant-Plattform (noch nicht gebaut, bitte als Entwurf verstehen).

---

## 1. Idee in einem Satz

Wer mitmacht, meldet sich zum Newsletter an (eigenes Double-Opt-in) und ist damit automatisch bei **jeder
wöchentlichen Ziehung** im Lostopf. Freunde einladen bringt Extra-Lose. Nach jeder Ziehung bekommen **alle
Verlierer einen persönlichen Rabattcode, der nur 48 Stunden gilt**. Das macht aus Reichweite Buchungen.

Ziele: (1) Leads/Newsletter-Adressen sammeln, (2) Reichweite über Freundes-Links, (3) Conversion durch den
knappen Trostpreis-Code, (4) Daten für Wiederansprache.

## 2. Der Trichter (Ablauf aus Sicht der Gäste)

1. **Einstiege** (alle führen auf dieselbe Teilnahme):
   - Laufende Gold-Leiste ganz oben auf der Seite: „Jetzt eine Lounge gewinnen · Ziehung Sonntag, 18:00 Uhr ·
     Noch 3 T 04:12:09 · Kostenlos mitmachen“ (Ticker mit Countdown).
   - Geschenk-Symbol „Lounge gewinnen“ in der mobilen Kopfzeile.
   - Gewinnspiel-Band mit Countdown auf der Startseite.
   - Pop-up „Jetzt Lounge gewinnen“ nach **5 Sekunden** auf der Startseite: Countdown + Anmeldeformular,
     **einmal je Sitzung** (sessionStorage-Merker, kein Tracking), **nicht**, wenn jemand gerade bucht
     (`?code=`, `#buchen`) oder in ein Feld tippt. Focus-Trap, Esc schließt.
   - Eigene Seite `/gewinnspiel` mit Erklärung, nächster Ziehung, Countdown, Formular.
2. **Formular:** Vorname, Nachname, E-Mail, Firma (optional), Pflicht-Haken „Teilnahme = Newsletter“ und
   „ab 18“ (nicht vorausgewählt), Honigtopf-Feld. Abschicken ruft die Edge Function `giveaway` (`join`).
3. **Double-Opt-in-Mail** („Bitte bestätige deine Teilnahme …“) mit Link `/gewinnspiel/bestaetigt?token=…`.
4. **Bestätigungsseite:** „Du bist im Lostopf, <Vorname>!“ + Block **„Extra-Los: Lade Freunde ein“** mit
   persönlichem Link `/gewinnspiel?ref=CODE`, Button „Per WhatsApp teilen“, Kopieren-Knopf, vorformulierter
   Teilen-Text. Erst jetzt landet die Person im Lostopf und in der Brevo-Newsletter-Liste.
5. **Freund öffnet `?ref=CODE`**, trägt sich ein, bestätigt per Mail → Werber bekommt **+1 Los**
   (nur bestätigte Freunde zählen, das verhindert Fake-Adressen).
6. **Ziehung jeden Sonntag 18:00 Uhr** (Europe/Berlin), vollautomatisch.
7. **Mails nach der Ziehung:**
   - **Gewinner:** „Du hast gewonnen“ + Code `GEWINN-…` (100 %), ein freier Abend nach Wahl.
   - **Alle anderen:** „Nur 48 Stunden: 10 % auf deinen Lounge-Abend“ + persönlicher Code `LOUNGE-…`,
     Hinweis „du bleibst im Lostopf, nächste Ziehung am …“, Button „Lounge buchen“.
8. **Einlösen:** Feld „Gewinnspiel-Code“ im Buchungsformular oder Direktlink `/?code=…#buchen`. Preis
   rechnet nur der Server.

Wichtig für den Effekt: Der Trostpreis-Code ist **personalisiert, einmalig, zeitlich knapp (48 h)** und
kommt **bei jeder Ziehung neu**. Wer nicht gewinnt, bekommt jede Woche einen neuen Kaufanreiz und bleibt
im Lostopf (kein „Verlierer-Gefühl“, sondern Wiederholung).

## 3. Mechanik im Detail

**Lostopf & Gewichtung.** Im Topf ist, wer bestätigt, nicht abgemeldet, noch nicht Gewinner und nicht
anonymisiert ist. Lose je Person = `1 + Anzahl bestätigter Freunde (referred_by)`. Ziehung per
gewichtetem Zufall in der Datenbank (`giveaway_draw()`, security definer). Jede Ziehung wird in
`giveaway_draws` protokolliert (Zeitpunkt, Gewinner, Topfgröße, Lose, versendete Mails). Gewinner kommen
danach nicht mehr in den Topf.

**Automatik.** `pg_cron` ruft stündlich sonntags `invoke_giveaway_draw()` auf. Die Funktion startet zur
Ziehungsstunde (Einstellungen `giveaway_draw_isodow`, `giveaway_draw_hour`, Berliner Zeit) per HTTP die
Edge Function `giveaway-draw` (Secret aus Vault, Header `x-cron-secret`). Schutz: höchstens eine
automatische Ziehung in 12 Stunden. Im Admin gibt es einen Knopf „Ziehung nachholen“.

**Countdown.** Öffentliche Funktion `next_giveaway_draw()` liefert den nächsten Ziehungszeitpunkt (oder
null, wenn Aktion aus/zu Ende). Frontend: `useCountdown`, tickt pro Sekunde, Ticker bei
`prefers-reduced-motion` ohne Animation.

**Codes.** Tabelle `discount_codes` (code, kind `trostpreis|gewinn`, percent, entry_id, weekdays,
allow_specials, valid_until, `redeem_by`). Zufällige, lesbare Codes ohne verwechselbare Zeichen
(`generate_short_code`: kein 0/O, 1/I/L). Gültigkeit:
- `redeem_by` = Ziehung + `settings.giveaway_code_hours` (48 h): bis dahin muss **gebucht** werden; der
  gebuchte Termin selbst darf später in der Saison liegen.
- Einmal einlösbar: partieller Unique-Index auf `bookings(discount_code)` für `pending`/`paid`.
- Trostpreis-Prozent aus `settings.giveaway_discount_percent` (aktuell 10 %, früher 30 % → 25 %; im Admin änderbar).
- Gewinn-Code 100 %: Buchung ohne Zahlungsanbieter, sofort bezahlt (`payment_method='kostenlos'`).
- Preisberechnung ausschließlich serverseitig (`discount_pricing()`), Client zeigt nur Vorschau
  (`preview_discount()`).

**Abmelden/Opt-out.** Link `/gewinnspiel/abmelden?token=…` in jeder Mail; Abgemeldete bekommen keine
Ziehungen/Mails mehr. Unbestätigte Einträge werden nach 30 Tagen gelöscht. Nach der Saison werden alle
Teilnahmen anonymisiert (Stichtag 31. März).

**Missbrauchsschutz.** Honigtopf-Feld, max. 5 Anmeldungen/Stunde und Gerät (gehashte IP, nicht
gespeichert im Klartext), bereits bestätigte Adressen bekommen gleiche Antwort ohne neue Mail (keine
Auskunft über bestehende Adressen), Freund zählt erst nach Bestätigung, Code einmalig + befristet.

## 4. Datenmodell (Kern)

- `giveaway_entries`: id, email (unique, lowercase), first_name, last_name, company, `ref_code` (8 Zeichen,
  unique), `confirm_token` (unique, zugleich Abmelde-Token), `referred_by` → entries, consent_version,
  created_at, confirmed_at, unsubscribed_at, won_draw_id, anonymized_at.
- `giveaway_draws`: id, drawn_at, drawn_by (null = automatisch), winner_entry_id, pool_size, lots, mails_sent.
- `discount_codes`: siehe oben.
- `settings`: `giveaway_active`, `giveaway_end`, `giveaway_discount_percent`, `giveaway_draw_isodow`,
  `giveaway_draw_hour`, `giveaway_code_hours`.
- RLS auf allen Tabellen, Schreiben nur über Edge Functions mit service_role, Lesen nur Admin (mit 2FA).
  Händler-Rolle sieht eine Gewinnspiel-Übersicht ohne E-Mail-Adressen.

## 5. Edge Functions & Mails

- `giveaway` – `join` (Formular → Entry + Double-Opt-in-Mail), `confirm` (setzt confirmed_at, trägt in
  Brevo-Newsletter-Liste ein ohne zweite Mail, liefert refCode/shareUrl), `unsubscribe`.
- `giveaway-draw` – von pg_cron, führt `runGiveawayDraw` aus (Ziehung + Mails an alle).
- Mails über Brevo (transaktional), HTML + Text, einheitlicher Rahmen, Abmelde-Link im Footer:
  Bestätigung, Gewinn, Trostpreis/„Diesmal nicht“.
- Alle URLs über `PUBLIC_SITE_URL`, nichts hart codiert.

## 6. Freunde-Link: zwei verschiedene Mechaniken

1. **Gewinnspiel-Freundeslink** (`/gewinnspiel?ref=CODE`): Extra-Los je bestätigtem Freund. Der Link
   erscheint erst **nach** der Bestätigung (der Moment der höchsten Motivation), mit WhatsApp-Button.
2. **„Sag deiner Runde Bescheid“** nach der Buchung (`InviteFriends`): WhatsApp/Teilen-Menü/Text kopieren
   mit Datum und Uhrzeit, damit die Gäste wissen, wann sie kommen. Das ist Organisation, keine Werbung.

## 7. Übertragung auf die instant-Plattform (Vorschlag, noch nicht gebaut)

Die Mechanik passt 1:1 auf Gutscheine. Was sich ändert:

| Lounge | instant-Plattform |
|---|---|
| Hauptpreis: 1 Lounge-Abend | Hauptpreis: **1 Jahr Paartanzen** für ein Paar in der Tanzschule (je Tanzschule/Studio eigener Hauptpreis möglich) |
| Wöchentliche Ziehung | **Eine große Ziehung** zum Aktionsende (Hauptpreis 1 Jahr Paartanzen), optional kleine wöchentliche Zwischenziehungen |
| Trostpreis 10 % auf Buchung, 48 h | **Trostpreis: X % bzw. Bonus auf den nächsten Gutscheinkauf, 48 h gültig** |
| Gewinner-Code 100 % | Gewinner bekommt Gutschein-Code (100 %) für den Hauptpreis, vom Studio einzulösen |
| Konversion = Lounge buchen | Konversion = **Gutschein kaufen** oder **Probestunde/Kurs buchen** |

**Vorschläge für die Conversion zum Tanzkurs** (nicht Teil des Lounge-Projekts, nur Ideen):
- Teilnahme-Mail und Trostpreis-Mail enthalten zusätzlich „Schnupperstunde / Tanzkurs für Paare ab …“
  mit eigenem Link und ggf. festem Probestunden-Angebot (wie die Probestunden-Strecke der Tanzschule).
- Freundeslink als **„Tanzpartner einladen“**: Das Paar-Thema macht den Freundeslink natürlich (Partner
  einladen = Extra-Los für beide).
- Gewinner-Mail führt in Terminvereinbarung für den Einstieg in den Kurs (Gewinn nur einlösbar mit
  Erstgespräch/Probestunde, rechtlich prüfen).
- Mehrere Studios: `studio_id` an Entry und Code, damit jedes Studio die Leads seiner Region bekommt.
- Trostpreis-Code als **„Gutschein-Bonus“** (z. B. 10 % oder 10 € Zugabe) mit Countdown im Checkout.

## 8. Konkrete Bauschritte für das Zielprojekt

1. Tabellen `giveaway_entries`, `giveaway_draws`, `discount_codes` (+ `studio_id`, + Settings) per Migration.
2. Funktion `giveaway_draw()` (Gewichtung 1 + bestätigte Freunde) und `next_giveaway_draw()`.
3. Edge Functions `giveaway` und `giveaway-draw`, pg_cron-Job, Cron-Secret im Vault.
4. Frontend: Formular-Komponente, Bestätigungsseite mit Freundeslink, Ticker, Countdown, Pop-up (5 s,
   einmal je Sitzung, nicht im Checkout), Gewinnspiel-Seite, Teilnahmebedingungen.
5. Code-Feld im Gutschein-Checkout (`?code=`), serverseitige Preisberechnung, Einmaligkeit per Unique-Index.
6. Brevo: Listen, Double-Opt-in-Mail, Gewinn- und Trostpreis-Mail.
7. Admin: Gewinnspiel an/aus, Ende, Prozentsatz, Ziehungsstunde, Code-Stunden, Teilnehmerübersicht,
   Ziehungsprotokoll, Knopf „Ziehung nachholen“.
8. Tests: Vitest (Countdown, Preis), SQL-Tests (RLS, Einmaligkeit), Edge-Function-Integrationstest.

## 9. Rechtliches, vor dem Livegang prüfen lassen

- **Kopplung „Teilnahme = Newsletter“:** In unserem Projekt bewusst so gebaut und mit „Anwalt prüfen“
  markiert (Kopplungsverbot DSGVO/UWG). Alternative: Teilnahme ohne Newsletter, Newsletter als separater,
  freiwilliger Haken.
- Veranstalter und Teilnahmebedingungen (Alter, Gewinnbeschreibung, Ziehung, Datenschutz) eigene Seite.
- Auf der Gewinnspiel-Seite **kein Hinweis auf den Trostpreis-Code** (Entscheidung Louis, 16.11.2026): Der
  Code kommt nur per Mail nach der Ziehung. Öffentlich auch keine Teilnehmerzahl.
- Freundeslink-Werbung: Teilen ist freiwillig, der Werber gibt keine fremden Adressen ein. Sonst Spam-Risiko.
- Tracking ohne Cookies, ohne IP-Speicherung; Daten nach der Aktion löschen/anonymisieren.
- Gewinn und Rabatte: Preisangaben, Gutscheinlaufzeiten und Einlösebedingungen klar nennen.

## 10. Zahlen und Entscheidungen aus dem Lounge-Projekt (Stand 06.12.2026)

- Erste Ziehung Samstag, 28.11., 20 Uhr, danach jeden Sonntag 18 Uhr.
- Trostpreis: 30 % (nur Mo–Do) → 25 % (alle Tage) → **10 %**; Code-Gültigkeit **48 Stunden**.
- Gewinner: 100 %, freier Abend nach Wahl bis Saisonende, nicht für Sonderveranstaltungen.
- Pop-up nach 5 Sekunden eingeführt am 16./17.11.2026.
- Die Lounge-Rabattregeln (Freiverzehr bleibt voll, Händler-Anteil 72 %) sind Lounge-spezifisch und
  für Gutscheine **nicht** zu übernehmen.

## Wo der Code liegt (Repo `frickeworld/weihnachtsmarkt-lounge`)

- Migrationen: `supabase/migrations/20261007140000_giveaway.sql`, `…150000_giveaway_privacy.sql`,
  `20261104180000_giveaway_auto_draw.sql`, `20261105140000_haendler_giveaway.sql`,
  `20261105180000_giveaway_first_draw.sql`
- Edge Functions: `supabase/functions/giveaway/`, `giveaway-draw/`, `_shared/giveawayDraw.ts`,
  `giveawayEmails.ts`, `giveawaySchema.ts`
- Frontend: `src/components/GiveawayPopup.tsx`, `GiveawayTicker.tsx`, `GiveawayCountdown.tsx`,
  `GiveawayJoinForm.tsx`, `InviteFriends.tsx`, `src/pages/GiveawayPage.tsx`, `GiveawayTokenPage.tsx`,
  `src/lib/drawCountdown.ts`, `src/sections/GiveawayBand.tsx`, `src/sections/booking/DiscountCodeField.tsx`
- Admin: `src/backoffice/admin/GiveawayAdminPage.tsx`; Händler: `src/backoffice/haendler/HaendlerGiveaway.tsx`
- Tests: `supabase/tests/13_giveaway.test.sql`, `17_haendler_giveaway.test.sql`,
  `supabase/functions/_tests/giveaway.integration.test.ts`, `tests/e2e/giveaway.spec.ts`
