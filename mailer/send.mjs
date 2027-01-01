// The GG games Wednesday email (GG Mini and GG Wordle). Run by .github/workflows/wednesday-email.yml, 8 am Toronto time.
// Built like GGChampagne's « Suivez-nous » mailer. No secrets in this file: they come from the repo's Actions secrets.
//   GMAIL_USER, GMAIL_APP_PASSWORD   Jamie's Gmail + an app password (Google account → Security → App passwords)
//   FIREBASE_SA                      a service-account key (JSON) for gg-mini-crossword, so the job can read the
//                                    private sign-ups (the public rules never let anyone list them)
//   LIST                             JSON, the fixed list: [{"name":"…","email":"…"}, …]
// The email: one block per game (icon, name, what's new, a Play button) and a "why am I getting this?" note. It never
// shows a puzzle, a clue or the leaderboard (owner, 1 Jan 2027). To add a game, add it to GAMES below.
// Sent only when a page gg-mini-<today>.html exists. The GG Wordle has a new word every day, so it's always ready.
// Usage:  node send.mjs                                 (the scheduled run: works out the day and hour itself)
//         node send.mjs --dry --date=2026-12-16         (no Firebase, no sending: writes a preview to ./out)
//         node send.mjs --test=you@example.com [--date=2026-12-16]   (sends one email to that address only)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..');
const SITE = process.env.SITE_URL || 'https://baxterjamie-source.github.io/GGMini/';
const WORDLE = 'https://baxterjamie-source.github.io/GGWordle/';
const arg = k => { const a = process.argv.find(x => x === `--${k}` || x.startsWith(`--${k}=`)); return a ? (a.includes('=') ? a.split('=').slice(1).join('=') : true) : null; };
const DRY = !!arg('dry'), TEST = arg('test');

/* ---------- when are we? (Toronto time) ---------- */
function torontoNow(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false, weekday: 'short' }).formatToParts(d).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour % 24, weekday: p.weekday };
}
const now = torontoNow();
const pages = fs.readdirSync(REPO).filter(f => /^gg-mini-\d{4}-\d\d-\d\d\.html$/.test(f)).sort();
let date = arg('date') || now.date;
if (TEST && !arg('date')) {   // a test with no date: today's puzzle, else the newest one already out, else the next one
  const out = pages.filter(f => f.slice(8, 18) <= now.date);
  date = (out.length ? out[out.length - 1] : pages[0]).slice(8, 18);
}
console.log(`Toronto ${now.date} ${now.weekday} ${now.hour}:00 · puzzle date ${date}`);
// GitHub often starts scheduled runs late (on 9 Dec 2026 the only run came at 8 pm), so any Wednesday run from 8 am on
// sends; the send log below makes sure only the first one does.
if (!DRY && !TEST && (now.weekday !== 'Wed' || now.hour < 8)) { console.log('not Wednesday after 8 am'); process.exit(0); }

/* ---------- the puzzle (read from its own page) ---------- */
const PUZZLE_ID = `gg-mini-${date}`;
const file = path.join(REPO, `${PUZZLE_ID}.html`);
if (!fs.existsSync(file)) { console.log('no puzzle today:', PUZZLE_ID); process.exit(0); }
const page = fs.readFileSync(file, 'utf8');
const dateLine = (/class="puzzle-date">([^<]*)</.exec(page)?.[1] || '').trim();       // "December 16, 2026 · Puzzle 18"
const label = (dateLine.split('·')[1] || 'New Puzzle').trim();                        // "Puzzle 18" or "Bonus Puzzle"

console.log(label);

/* ---------- the email ---------- */
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const day = new Date(`${date}T12:00:00Z`).toLocaleDateString('en-CA', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
// Each game's own colour, and its icon as a PNG on its site (email apps don't show SVG).
const GAMES = [
  { name: 'The GG Mini', what: 'Crossword', news: `${label} is out today.`, play: `${SITE}${PUZZLE_ID}.html`, archive: `${SITE}archive.html`, icon: `${SITE}apple-touch-icon.png`, bg: '#c8e6ff', edge: '#9fcdf2' },
  { name: 'The GG Wordle', what: 'Word game', news: 'A new word every day.', play: WORDLE, archive: `${WORDLE}#archive`, icon: `${WORDLE}apple-touch-icon.png`, bg: '#cfebd5', edge: '#93cda0' },
];
const WHY = "You're on the list for the GG games, made by Jamie. This email goes out <b>on Wednesdays at 8 am</b> (Toronto time) when a new GG Mini unlocks, and only then.";
const SERIF = "font-family:'Times New Roman',Georgia,serif;font-weight:700";
const block = g => `<tr><td style="padding:0 20px 14px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${g.bg};border:1px solid ${g.edge};border-radius:10px"><tr>
    <td width="72" style="padding:16px 0 16px 16px"><a href="${g.play}"><img src="${g.icon}" width="72" height="72" alt="${esc(g.name)}" style="display:block;border:0;border-radius:8px"></a></td>
    <td style="padding:16px">
      <div style="${SERIF};font-size:23px;line-height:1.15">${esc(g.name)}</div>
      <div style="font-size:14px;line-height:1.4;color:#333;margin:3px 0 11px">${esc(g.what)}. ${esc(g.news)}</div>
      <a href="${g.play}" style="display:inline-block;background:#000;color:#fff;text-decoration:none;padding:10px 24px;border-radius:999px;font-weight:700;font-size:15px">Play</a>
      &nbsp; <a href="${g.archive}" style="color:#000;font-size:14px">Archive</a>
    </td>
  </tr></table>
</td></tr>`;
function html(name, token) {
  const manage = `${SITE}email.html?t=${token}`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;background:#f6f6f6;font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',Helvetica,Arial,sans-serif;color:#000">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="440" cellpadding="0" cellspacing="0" style="width:100%;max-width:440px;background:#fff;border:1px solid #d3d6da;border-radius:10px">
<tr><td align="center" style="padding:24px 20px 4px">
  <div style="${SERIF};font-size:30px;line-height:1.1">GG games are ready!</div>
  <div style="font-size:13px;color:#666;margin-top:6px">${esc(day)}</div>
</td></tr>
<tr><td style="padding:16px 20px 16px;font-size:16px;line-height:1.5">Hi ${esc(name)},<br>Time to play. Here's what's waiting for you:</td></tr>
${GAMES.map(block).join('\n')}
<tr><td style="padding:14px 20px 18px;font-size:12px;line-height:1.5;color:#555;border-top:1px solid #d3d6da">
  <b>Why am I getting this?</b> ${WHY}<br>
  <a href="${manage}" style="color:#000">Change or stop these emails</a>
</td></tr>
</table></td></tr></table></body></html>`;
}
const text = (name, token) => `Hi ${name},\n\nGG games are ready!\n\n${GAMES.map(g => `${g.name}: ${g.news}\nPlay: ${g.play}\nArchive: ${g.archive}`).join('\n\n')}\n\nWhy am I getting this? ${WHY.replace(/<\/?b>/g, '')}\nChange or stop these emails: ${SITE}email.html?t=${token}\n`;
// The date makes each week's email easy to find in a search (owner, 1 Jan 2027), e.g. "GG games ready for Jan 6, 2027".
const subject = `GG games ready for ${new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' })}`;

/* ---------- who gets it ---------- */
// The fixed list (secret LIST) is kept as subscriptions too, so their "change or stop" link works the same way.
const listToken = (email, salt) => 'lst' + crypto.createHash('sha256').update(`${salt}:${email.toLowerCase()}`).digest('hex').slice(0, 25);
async function recipients(db) {
  const list = JSON.parse(process.env.LIST || '[]');
  if (!db) return (list.length ? list : [{ name: 'Sample', email: 'sample@example.com' }]).map(p => ({ ...p, token: 'sample-token' }));
  const salt = JSON.parse(process.env.FIREBASE_SA || '{}').private_key_id || 'dev';
  const out = [];
  for (const p of list) {
    const t = listToken(p.email, salt), ref = db.collection('ggMini_subs').doc(t), s = await ref.get();
    if (!s.exists) await ref.set({ name: p.name, email: p.email.toLowerCase(), consent: true, list: true, created: new Date() });
    else if (s.data().unsubscribed) continue;
    out.push({ name: p.name, email: p.email, token: t });
  }
  const s = await db.collection('ggMini_subs').get();
  for (const d of s.docs) {
    const r = d.data();
    if (r.list || r.unsubscribed || !r.consent) continue;
    out.push({ name: r.name, email: r.email, token: d.id });
  }
  const seen = new Set();   // one email per address, even if someone is on the list and signed up too
  return out.filter(p => { const e = p.email.toLowerCase(); if (seen.has(e)) return false; seen.add(e); return true; });
}

/* ---------- go ---------- */
// The send log (ggMini_sendlog/<date>), rewritten 14 Dec 2026 so a failed send is retried by the next backup run:
// it records each address once its email has gone, and done: true only when everyone has it. A later run on the
// same day sends only to whoever is missing; a log from before this change (no "done" field) counts as finished.
let db = null, logRef = null, already = new Set(), FieldValue = null;
if (!DRY && !TEST) {
  const { initializeApp, cert } = await import('firebase-admin/app');
  const fsAdmin = await import('firebase-admin/firestore');
  FieldValue = fsAdmin.FieldValue;
  db = fsAdmin.getFirestore(initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SA)) }));
  logRef = db.collection('ggMini_sendlog').doc(date);
  const snap = await logRef.get();
  const log = snap.exists ? snap.data() : null;
  if (log && log.done !== false) { console.log('already sent', date); process.exit(0); }
  if (log) { already = new Set((log.sent || []).map(e => e.toLowerCase())); console.log(`resuming: ${already.size} already sent earlier today`); }
  else await logRef.set({ at: new Date(), puzzle: PUZZLE_ID, done: false, sent: [] });
}
const people = (TEST ? [{ name: 'Test', email: TEST, token: 'test' }] : await recipients(db)).filter(p => !already.has(p.email.toLowerCase()));
let mailer = null;
if (!DRY) {
  const nodemailer = (await import('nodemailer')).default;
  mailer = nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
}
let sent = 0;
const failed = [];
for (const p of people) {
  const msg = { from: `"GG Games" <${process.env.GMAIL_USER || 'jamie@example.com'}>`, to: `"${p.name}" <${p.email}>`, subject, html: html(p.name, p.token), text: text(p.name, p.token),
    headers: { 'List-Unsubscribe': `<${SITE}email.html?t=${p.token}>` } };
  if (DRY) {
    fs.mkdirSync(path.join(HERE, 'out'), { recursive: true });
    const f = path.join(HERE, 'out', `${date}_${p.name.replace(/\W+/g, '_')}.html`);
    fs.writeFileSync(f, `<!-- To: ${p.email} · Subject: ${subject} -->\n` + msg.html);
    console.log('preview', path.basename(f), '·', subject);
    continue;
  }
  try {
    await mailer.sendMail(msg); sent++;
    if (logRef) await logRef.update({ sent: FieldValue.arrayUnion(p.email.toLowerCase()) });
  } catch (e) { failed.push(p.email); console.log('FAILED', p.email, '·', e.message); }
  await new Promise(r => setTimeout(r, 1200));
}
if (DRY) console.log('dry run done');
else {
  console.log(`sent ${sent}${already.size ? ` (plus ${already.size} earlier today)` : ''}${failed.length ? `, FAILED ${failed.length}` : ''}`);
  // Any failure: the log stays open (the next backup run retries) and the run is marked failed, so GitHub emails Jamie.
  if (failed.length) process.exit(1);
  if (logRef) await logRef.update({ done: true, finished: new Date() });
}
