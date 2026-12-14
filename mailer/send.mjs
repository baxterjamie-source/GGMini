// The GG Mini Wednesday email. Run by .github/workflows/wednesday-email.yml (GitHub Actions), 8 am Toronto time.
// Built like GGChampagne's « Suivez-nous » mailer. No secrets in this file: they come from the repo's Actions secrets.
//   GMAIL_USER, GMAIL_APP_PASSWORD   Jamie's Gmail + an app password (Google account → Security → App passwords)
//   FIREBASE_SA                      a service-account key (JSON) for gg-mini-crossword, so the job can read the
//                                    private sign-ups (the public rules never let anyone list them)
//   LIST                             JSON, the fixed list: [{"name":"…","email":"…"}, …]
// The email: the new puzzle (number, size), a mini empty grid, ONE teaser clue from a short (3–4 letter) word, a Play
// button, and a "why am I getting this?" note. No leaderboard (the owner, 8 Dec 2026).
// Sent only when a page gg-mini-<today>.html exists. The teaser is picked from the 3–4 letter words by the puzzle's
// date (the same pick every time); to choose one yourself, add it to teasers.json, e.g. {"gg-mini-2026-12-16": "8A"}.
// Usage:  node send.mjs                                 (the scheduled run: works out the day and hour itself)
//         node send.mjs --dry --date=2026-12-16         (no Firebase, no sending: writes a preview to ./out)
//         node send.mjs --test=you@example.com [--date=2026-12-16]   (sends one email to that address only)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..');
const SITE = process.env.SITE_URL || 'https://baxterjamie-source.github.io/GGMini/';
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
const grab = name => {
  const m = new RegExp(`const ${name}\\s*=\\s*`).exec(page);
  if (!m) throw new Error(`${name} not found in ${PUZZLE_ID}.html`);
  let i = m.index + m[0].length, depth = 0, q = null;   // read up to the matching close bracket
  for (let j = i; j < page.length; j++) {
    const c = page[j];
    if (q) { if (c === '\\') j++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') q = c;
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') { if (--depth === 0) return vm.runInNewContext('(' + page.slice(i, j + 1) + ')'); }
  }
  throw new Error(`${name}: no end`);
};
const SOLUTION = grab('SOLUTION'), CLUES = grab('CLUES');
const ROWS = SOLUTION.length, COLS = SOLUTION[0].length;
const dateLine = (/class="puzzle-date">([^<]*)</.exec(page)?.[1] || '').trim();       // "December 16, 2026 · Puzzle 18"
const label = (dateLine.split('·')[1] || 'New Puzzle').trim();                        // "Puzzle 18" or "Bonus Puzzle"

// numbering, as the page works it out
const black = (r, c) => r < 0 || c < 0 || r >= ROWS || c >= COLS || SOLUTION[r][c] === '#';
const nums = [], words = [];
let n = 0;
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  if (black(r, c)) continue;
  const a = black(r, c - 1) && !black(r, c + 1), d = black(r - 1, c) && !black(r + 1, c);
  if (!a && !d) continue;
  nums.push({ r, c, n: ++n });
  for (const [dir, dr, dc, starts] of [['A', 0, 1, a], ['D', 1, 0, d]]) {
    if (!starts) continue;
    const cells = [];
    for (let rr = r, cc = c; !black(rr, cc); rr += dr, cc += dc) cells.push([rr, cc]);
    words.push({ id: n + dir, num: n, dir, cells, clue: CLUES[dir === 'A' ? 'across' : 'down']?.[n] });
  }
}

// the teaser: a short word (3–4 letters), chosen by teasers.json or by the date
let picks = {};
try { picks = JSON.parse(fs.readFileSync(path.join(HERE, 'teasers.json'), 'utf8').replace(/^﻿/, '')); } catch { }
const short = words.filter(w => w.cells.length >= 3 && w.cells.length <= 4 && w.clue);
let teaser = words.find(w => w.id === String(picks[PUZZLE_ID] || '').toUpperCase());
if (!teaser && short.length) teaser = short[parseInt(crypto.createHash('sha256').update(PUZZLE_ID).digest('hex').slice(0, 8), 16) % short.length];
console.log(`${label}, ${ROWS}×${COLS}, teaser ${teaser ? `${teaser.id} "${teaser.clue}" (${teaser.cells.length})` : 'none'}`);

/* ---------- the email ---------- */
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PLAY = `${SITE}${PUZZLE_ID}.html`;
function gridHtml() {
  const size = Math.max(16, Math.min(22, Math.floor(190 / Math.max(ROWS, COLS))));
  const on = new Set((teaser?.cells || []).map(([r, c]) => `${r},${c}`));
  const first = teaser ? teaser.cells[0].join(',') : '';
  let h = '';
  for (let r = 0; r < ROWS; r++) {
    h += '<tr>';
    for (let c = 0; c < COLS; c++) {
      const k = `${r},${c}`, num = nums.find(x => x.r === r && x.c === c);
      const bg = black(r, c) ? '#000' : k === first ? '#ffe23e' : on.has(k) ? '#c8e6ff' : '#fff';
      h += `<td style="width:${size}px;height:${size}px;border:1px solid #000;background:${bg};font-size:7px;line-height:1;vertical-align:top;padding:1px;color:#333">${num ? num.n : ''}</td>`;
    }
    h += '</tr>';
  }
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="border:2px solid #000;border-collapse:collapse">${h}</table>`;
}
const WHY = "You're on the list for the GG Mini, a small weekly crossword made by Jamie. A reminder goes out <b>every Wednesday at 8 am</b> (Toronto time) when a new puzzle unlocks, and only then.";
function html(name, token) {
  const manage = `${SITE}email.html?t=${token}`;
  return `<!doctype html><html><head><meta charset="utf-8"></head>
<body style="margin:0;background:#f6f6f6;font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',Helvetica,Arial,sans-serif;color:#000">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="420" cellpadding="0" cellspacing="0" style="max-width:420px;background:#fff;border:1px solid #d3d6da;border-radius:8px">
<tr><td align="center" style="padding:22px 20px 6px">
  <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#767676;font-weight:600">Crossword</div>
  <div style="font-family:'Times New Roman',Georgia,serif;font-weight:700;font-size:34px;letter-spacing:.5px;margin-top:2px">The GG Mini</div>
  <div style="font-size:12px;color:#767676;margin-top:4px">${esc(dateLine)}</div>
</td></tr>
<tr><td align="center" style="padding:14px 20px 4px">${gridHtml()}</td></tr>
<tr><td style="padding:16px 20px 4px;font-size:15px;line-height:1.5">
  Hi ${esc(name)},<br>A new GG Mini is ready to solve: <b>${esc(label)}</b>, a ${ROWS}×${COLS} grid.
</td></tr>
${teaser ? `<tr><td style="padding:8px 20px">
  <div style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#767676;font-weight:600;margin-bottom:6px">Teaser clue</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f6f6;border-radius:6px"><tr>
    <td style="padding:12px 14px;font-size:15px;font-weight:500"><b style="margin-right:5px">${teaser.id}</b>${esc(teaser.clue)} <span style="color:#767676;font-weight:400">(${teaser.cells.length})</span></td>
  </tr></table>
</td></tr>` : ''}
<tr><td align="center" style="padding:18px 20px 22px">
  <a href="${PLAY}" style="display:inline-block;background:#000;color:#fff;text-decoration:none;padding:12px 26px;border-radius:999px;font-weight:700;font-size:15px">Play ${esc(label)} →</a>
</td></tr>
<tr><td style="padding:14px 20px 18px;font-size:12px;line-height:1.5;color:#555;border-top:1px solid #d3d6da">
  <b>Why am I getting this?</b> ${WHY}<br>
  <a href="${manage}" style="color:#000">Change or stop these emails</a> · <a href="${SITE}archive.html" style="color:#000">Archive &amp; high scores</a>
</td></tr>
</table></td></tr></table></body></html>`;
}
const text = (name, token) => `Hi ${name},\n\nA new GG Mini is ready to solve: ${label}, a ${ROWS}×${COLS} grid.\n\n${teaser ? `Teaser clue: ${teaser.id} ${teaser.clue} (${teaser.cells.length})\n\n` : ''}Play: ${PLAY}\n\nWhy am I getting this? ${WHY.replace(/<\/?b>/g, '')}\nChange or stop these emails: ${SITE}email.html?t=${token}\n`;
const subject = `The GG Mini · ${label} is ready`;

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
  else await logRef.set({ at: new Date(), puzzle: PUZZLE_ID, teaser: teaser?.id || null, done: false, sent: [] });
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
  const msg = { from: `"The GG Mini" <${process.env.GMAIL_USER || 'jamie@example.com'}>`, to: `"${p.name}" <${p.email}>`, subject, html: html(p.name, p.token), text: text(p.name, p.token),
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
