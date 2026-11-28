// Mails zum Gewinnspiel: Bestätigung (Double-Opt-in), Gewinn, Trostpreis nach jeder Ziehung.
import { escapeHtml } from './emailTemplates.ts';
import { formatLongDate } from './format.ts';

export interface MailParts {
  subject: string;
  html: string;
  text: string;
}

function frame(eyebrow: string, title: string, body: string, footer: string): string {
  return `<!doctype html><html lang="de"><body style="margin:0;padding:24px;background:#FBF7EF;font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#23201B;">
<div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E4D8C2;border-radius:16px;overflow:hidden;">
<div style="height:8px;background:#C6A45C;"></div>
<div style="padding:28px;">
<p style="margin:0 0 6px;color:#7A5A1E;font-size:12px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;">${eyebrow}</p>
<h1 style="margin:0 0 16px;font-size:24px;font-weight:normal;line-height:1.3;">${title}</h1>
${body}
</div>
<div style="padding:18px 28px;background:#24221E;color:#F8F3E8;font-size:12px;line-height:1.6;">${footer}</div>
</div></body></html>`;
}

const button = (href: string, label: string) =>
  `<p style="margin:24px 0;text-align:center;"><a href="${escapeHtml(href)}" style="display:inline-block;background:#C6A45C;color:#23201B;text-decoration:none;font-weight:bold;padding:14px 30px;border-radius:999px;">${label}</a></p>`;

const legalFooter = (unsubscribeUrl: string) =>
  `Gewinnspiel der Händler – Werbegemeinschaft Detmold e. V. · Powered by STUDIO/F<br>Du bekommst diese Mail, weil du am Gewinnspiel teilnimmst und dem Newsletter zugestimmt hast. <a href="${escapeHtml(unsubscribeUrl)}" style="color:#F8F3E8;">Abmelden</a>`;

export function renderGiveawayConfirm(d: { firstName: string; confirmUrl: string }): MailParts {
  const subject = 'Bitte bestätige deine Teilnahme am Lounge-Gewinnspiel';
  const html = frame(
    'Gewinnspiel Weihnachtsmarkt-Lounge',
    `Fast geschafft, ${escapeHtml(d.firstName)}!`,
    `<p style="margin:0 0 12px;line-height:1.6;">Bitte bestätige mit einem Klick deine E-Mail-Adresse. Erst dann bist du im Lostopf – für alle wöchentlichen Ziehungen bis zum Ende der Aktion – und bekommst unseren Newsletter.</p>
${button(d.confirmUrl, 'Teilnahme bestätigen')}
<p style="margin:0;color:#5F574B;font-size:13px;line-height:1.6;">Du hast dich nicht angemeldet? Dann ignoriere diese Mail einfach – ohne Bestätigung speichern wir nichts weiter und löschen den Eintrag.</p>`,
    'Gewinnspiel der Händler – Werbegemeinschaft Detmold e. V. · Powered by STUDIO/F',
  );
  const text = [
    `Fast geschafft, ${d.firstName}!`,
    '',
    'Bitte bestätige deine Teilnahme am Lounge-Gewinnspiel (und den Newsletter):',
    d.confirmUrl,
    '',
    'Du hast dich nicht angemeldet? Dann ignoriere diese Mail einfach.',
  ].join('\n');
  return { subject, html, text };
}

export function renderGiveawayWin(d: {
  firstName: string;
  code: string;
  validUntil: string;
  bookUrl: string;
  unsubscribeUrl: string;
}): MailParts {
  const subject = 'Du hast gewonnen: ein Abend in der Weihnachtsmarkt-Lounge';
  const html = frame(
    'Gewinnspiel Weihnachtsmarkt-Lounge',
    `Herzlichen Glückwunsch, ${escapeHtml(d.firstName)}!`,
    `<p style="margin:0 0 12px;line-height:1.6;">Du hast in dieser Woche gewonnen: <strong>einen Abend in der Lounge der Händler</strong> für bis zu 10 Personen – mit Freiverzehr in Weihnachtsmarkt-Talern und Tischservice der Tanzschule Fricke.</p>
<p style="margin:0 0 8px;line-height:1.6;">Such dir einfach einen freien Abend aus und gib bei der Buchung diesen Code ein:</p>
<p style="margin:16px 0;text-align:center;font-family:Courier New,monospace;font-size:24px;font-weight:bold;letter-spacing:3px;background:#F3EBDC;padding:14px;border-radius:10px;">${escapeHtml(d.code)}</p>
<p style="margin:0;color:#5F574B;font-size:13px;line-height:1.6;">Gültig für einen freien Abend bis ${escapeHtml(formatLongDate(d.validUntil))} (nicht für Sonderveranstaltungen). Einmal einlösbar, keine Barauszahlung.</p>
${button(d.bookUrl, 'Jetzt Abend aussuchen')}`,
    legalFooter(d.unsubscribeUrl),
  );
  const text = [
    `Herzlichen Glückwunsch, ${d.firstName}!`,
    '',
    'Du hast einen Abend in der Lounge der Händler gewonnen (bis zu 10 Personen, Freiverzehr, Tischservice).',
    `Dein Code: ${d.code}`,
    `Gültig für einen freien Abend bis ${formatLongDate(d.validUntil)} (nicht für Sonderveranstaltungen).`,
    '',
    `Abend aussuchen: ${d.bookUrl}`,
    '',
    `Abmelden: ${d.unsubscribeUrl}`,
  ].join('\n');
  return { subject, html, text };
}

/** „Dienstag, 8. Dezember 2026, 18:00 Uhr“ (Europe/Berlin) */
export function formatBerlinDateTime(iso: string): string {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);
  const time = new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
  return `${day}, ${time} Uhr`;
}

export function renderGiveawayConsolation(d: {
  firstName: string;
  code: string | null;
  percent: number;
  /** Bis wann gebucht werden muss (ISO-Zeitpunkt, 48 Stunden nach der Ziehung) */
  redeemBy: string;
  /** Nächste Ziehung (ISO-Zeitpunkt) oder null nach der letzten */
  nextDraw: string | null;
  bookUrl: string;
  unsubscribeUrl: string;
  /** Basis-URL der Website für das Lounge-Foto (public/email/lounge.jpg) */
  siteUrl?: string;
}): MailParts {
  const deadline = formatBerlinDateTime(d.redeemBy);
  const subject = d.code
    ? `${d.firstName}, deine Lounge ist bald fertig: ${d.percent} % für dich`
    : 'Diesmal nicht – du bleibst im Lostopf';
  const next = d.nextDraw
    ? `Du bleibst im Lostopf: Die nächste Ziehung ist am ${escapeHtml(formatBerlinDateTime(d.nextDraw))}.`
    : 'Danke fürs Mitmachen!';
  const photo = d.siteUrl
    ? `<img src="${escapeHtml(d.siteUrl)}/email/lounge.jpg" width="504" alt="Die Weihnachtsmarkt-Lounge der Händler" style="display:block;width:100%;max-width:504px;height:auto;border:0;border-radius:12px;margin:0 0 18px;">`
    : '';
  const html = frame(
    'Gewinnspiel Weihnachtsmarkt-Lounge',
    `Diesmal hat es nicht geklappt, ${escapeHtml(d.firstName)}`,
    `${photo}<p style="margin:0 0 12px;line-height:1.6;">${next}</p>
${
  d.code
    ? `<p style="margin:0 0 12px;line-height:1.6;">Dafür gibt es eine gute Nachricht: <strong>Die Lounge ist bald fertig und ab Montag einsatzbereit.</strong> Buch dir jetzt einen Termin in der ersten Woche auf dem Detmolder Weihnachtsmarkt (<strong>30.11. – 06.12.</strong>) und sei dabei.</p>
<p style="margin:0 0 8px;line-height:1.6;">Dein persönlicher Code, ${escapeHtml(d.firstName)}: <strong>${d.percent} %</strong> auf deinen Lounge-Abend – der Freiverzehr bleibt voll erhalten. <strong>Der Code gilt nur 48 Stunden.</strong></p>
<p style="margin:16px 0 6px;text-align:center;font-family:Courier New,monospace;font-size:24px;font-weight:bold;letter-spacing:3px;background:#F3EBDC;padding:14px;border-radius:10px;user-select:all;-webkit-user-select:all;">${escapeHtml(d.code)}</p>
<p style="margin:0 0 4px;text-align:center;color:#5F574B;font-size:12px;">Code antippen und halten zum Kopieren – oder einfach den Knopf nutzen: Der Code wird dann automatisch eingetragen.</p>
${button(d.bookUrl, 'Lounge buchen und Code einlösen')}
<p style="margin:0;color:#5F574B;font-size:13px;line-height:1.6;">Einlösbar bis ${escapeHtml(deadline)}. Der Termin selbst darf später in der Saison liegen. Gilt an allen Tagen außer an den Party-Abenden (22., 23., 29. und 30. Dezember) und an Heiligabend. Einmal einlösbar, keine Barauszahlung.</p>`
    : ''
}`,
    legalFooter(d.unsubscribeUrl),
  );
  const text = [
    `Diesmal hat es nicht geklappt, ${d.firstName}.`,
    '',
    d.nextDraw
      ? `Du bleibst im Lostopf: Die nächste Ziehung ist am ${formatBerlinDateTime(d.nextDraw)}.`
      : 'Danke fürs Mitmachen!',
    ...(d.code
      ? [
          '',
          'Die Lounge ist bald fertig und ab Montag einsatzbereit. Buch dir jetzt einen Termin in der ersten Woche (30.11. – 06.12.) auf dem Detmolder Weihnachtsmarkt.',
          `Dein persönlicher Code: ${d.code} – ${d.percent} % auf deinen Lounge-Abend (Freiverzehr bleibt voll).`,
          `Nur 48 Stunden einlösbar: bis ${deadline}. Der Termin darf später in der Saison liegen.`,
          'Gilt an allen Tagen außer an den Party-Abenden (22., 23., 29. und 30. Dezember) und an Heiligabend. Einmal einlösbar.',
          `Lounge buchen (Code wird automatisch eingetragen): ${d.bookUrl}`,
        ]
      : []),
    '',
    `Abmelden: ${d.unsubscribeUrl}`,
  ].join('\n');
  return { subject, html, text };
}
