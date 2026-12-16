/* ContactSync — front end. One page, plain JavaScript, no build step.
   Depends on SheetJS (window.XLSX), assets/config.js and assets/people-api.js. */
(() => {
'use strict';

const CFG = window.CONTACTSYNC_CONFIG || {};
const API = window.ContactSyncPeople;
const DEMO = !CFG.GOOGLE_CLIENT_ID;
const MAX_ROWS = CFG.MAX_ROWS || 5000;
const DEFAULT_CC = CFG.DEFAULT_COUNTRY || '+91';

/* ============ helpers ============ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const plural = (n, a, b) => `${n.toLocaleString('en-IN')} ${n === 1 ? a : (b || a + 's')}`;
const colLetter = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
const SEP = ' • ';

const IC = {
  check: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 8.5l3 3 7-7"/></svg>',
  up: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 10l4-4 4 4"/></svg>',
  down: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6l4 4 4-4"/></svg>',
  x: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
  grip: '<svg viewBox="0 0 16 16" fill="currentColor"><circle cx="5.5" cy="4" r="1.3"/><circle cx="10.5" cy="4" r="1.3"/><circle cx="5.5" cy="8" r="1.3"/><circle cx="10.5" cy="8" r="1.3"/><circle cx="5.5" cy="12" r="1.3"/><circle cx="10.5" cy="12" r="1.3"/></svg>',
  upload: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M16 21V6M9 12l7-7 7 7"/><path d="M5 20v6h22v-6"/></svg>',
  pencil: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M11 2.5l2.5 2.5L6 12.5H3.5V10z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg>',
  warn: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 2l6.5 12h-13z"/><path d="M8 7v3M8 12v.5"/></svg>',
  ban: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="8" r="6"/><path d="M4 12l8-8"/></svg>',
  copy: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="5" width="8" height="8"/><path d="M3 11V3h8"/></svg>',
  dl: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 2v8M4.5 7L8 10.5 11.5 7M3 13h10"/></svg>'
};

/* ============ constants ============ */
const COUNTRIES = [
  ['+91', 'India'], ['+971', 'UAE'], ['+1', 'USA / Canada'], ['+44', 'UK'], ['+65', 'Singapore'], ['+61', 'Australia'],
  ['+966', 'Saudi Arabia'], ['+974', 'Qatar'], ['+977', 'Nepal'], ['+880', 'Bangladesh'], ['+94', 'Sri Lanka'],
  ['+973', 'Bahrain'], ['+968', 'Oman'], ['+965', 'Kuwait'], ['+49', 'Germany'], ['+33', 'France'], ['+81', 'Japan'], ['+86', 'China'], ['+60', 'Malaysia'], ['+64', 'New Zealand']
];
const countryName = cc => (COUNTRIES.find(c => c[0] === cc) || [cc, cc])[1];
const ROLE_RX = [
  ['phone', /(mobile|phone|whats\s?app|contact\s*(no|num)|cell|^mob\b|^tel)/i],
  ['email', /e-?mail/i],
  ['first', /^(first|given)\s*name/i],
  ['last', /^((last|sur|family)\s*name|surname)/i],
  ['fullname', /^((full|guest|attendee|contact|person|client|customer)\s*)?name$|^guest$|^attendee$/i],
  ['company', /(company|organi[sz]ation|^org\b|firm|employer|business)/i],
  ['title', /(designation|title|role|position|job)/i],
  ['city', /(city|location|town|place)/i],
  ['address', /address/i],
  ['notes', /(note|remark|comment)/i],
  ['website', /(website|url|linkedin|site)/i],
  ['birthday', /(birthday|dob|date of birth)/i],
  ['nickname', /(nickname|nick name|alias)/i]
];
const ROLE_TITLE = { phone: 'Phone', phone2: 'Second phone', email: 'Email', website: 'Website', address: 'Address', fullname: 'Name', first: 'First name', last: 'Last name' };
const NAME_ROLES = ['fullname', 'first', 'last'];
const NOT_IN_NAME = ['phone', 'phone2', 'email', 'website', 'address', 'notes', 'birthday'];
const HONORIFICS = /^(dr|mr|mrs|ms|miss|prof|shri|smt|er|ca|adv)\.?$/i;

/* Example list. Every number is a made-up 9-digit number (123456701 to 123456723), so no real person's number is shown. */
const SAMPLE = [
  ['Full Name', 'Designation', 'Company', 'Mobile', 'Email', 'City', '', 'Notes'],
  [' rajat  KAPOOR ', 'CIO', 'Northwind Motors', '+91 12345-6701', 'rajat.kapoor@northwind-sample.in', 'Pune', '', 'Met at BLUPRINT Week'],
  ['Priya Raghavan', 'Chief Financial Officer', 'Tata Motors', '123456702', 'priya.r@tatamotors-sample.in', 'Mumbai', '', 'Met at BLUPRINT Week'],
  ['ANKIT MEHRA', 'CEO', 'Zeta Logistics', '123 456 703', 'ankit@zetalog-sample.in', 'Delhi', '', ''],
  ['Sneha Kulkarni', 'Head of Design', 'Persistent Systems', '+91 12345 6704', 'sneha.k@persistent-sample.in', 'Pune', '', ''],
  ['rahul sharma', 'Accountant', 'Sharma & Co', '(+91) 12345-6705', '', 'Pune', '', 'Prefers WhatsApp'],
  ['Fatima Sheikh', 'VP Marketing', 'Nykaa', '1.23457E+08', 'fatima@nykaa-sample.in', 'Mumbai', '', ''],
  ['Arjun Nair', 'CTO', 'Freshworks', '+91 12345 6707 / +91 12345 6708', 'arjun.nair@freshworks-sample.in', 'Chennai', '', 'Gave two numbers'],
  ['', '', '', '', '', '', '', ''],
  ['Kavya Iyer', 'Product Manager', 'Razorpay', '123456709', 'kavya@razorpay-sample.in', 'Bengaluru', '', ''],
  ['Vikram Singh Rathore', 'Director', 'Rathore Exports', '+971 123 456 710', 'vikram@rathore-sample.in', 'Dubai', '', 'UAE number'],
  ['Meera Joshi', 'CFO', 'Bajaj Finserv', '+91-12345-6711', 'meera.j@bajaj-sample.in', 'Pune', '', ''],
  ['Rohan Deshpande', 'Founder', 'Kiteworks Studio', '1234 567 12', 'rohan@kiteworks-sample.in', 'Pune', '', ''],
  ['Aisha Khan', '', '', '8899', '', '', '', ''],
  ['Siddharth Rao', 'Head of Partnerships', 'Swiggy', '+91 12345 6714', 'sid.rao@swiggy-sample.in', 'Bengaluru', '', ''],
  ['Neha Gupta', 'Chartered Accountant', 'Gupta Associates', '123456715', 'neha@guptaassoc-sample.in', 'Delhi', '', ''],
  ['Karan Malhotra', 'COO', 'Urban Ladder', '+91123456716', 'karan@urbanladder-sample.in', 'Bengaluru', '', ''],
  ['Ishita Banerjee', 'Design Lead', 'Swiggy', '123456717', 'ishita@swiggy-sample.in', 'Kolkata', '', ''],
  ['Aditya Verma', 'Analyst', 'Goldman Sachs', '+1 123 456 718', 'aditya.v@gs-sample.com', 'New York', '', 'US number'],
  ['Pooja Patil', 'HR Manager', 'Infosys', '123456719', 'pooja.patil@infosys-sample.in', 'Pune', '', ''],
  ['Manish Agarwal', 'CEO', 'Agarwal Textiles', '123456720', '', 'Jaipur', '', ''],
  ['Tanvi Shah', 'Investor', 'Good Capital', '123456721', 'tanvi@goodcapital-sample.in', 'Mumbai', '', ''],
  ['Dr. Suresh Menon', 'Medical Director', 'Ruby Hall Clinic', '123456722', 'suresh.menon@rubyhall-sample.in', 'Pune', '', ''],
  ['Ritika Chawla', 'Brand Strategist', 'Ogilvy', '123456723', 'ritika@ogilvy-sample.in', 'Delhi', '', ''],
  ['Rajat Kapoor', 'CIO', 'Northwind Motors', '123456701', '', 'Pune', '', 'Listed twice']
];
/* Two columns the app does not recognise on its own, to show "Add a field" picking from the sheet. */
(() => {
  const rel = ['Speaker', 'Client', 'Alumni', 'Client', 'Vendor', 'Speaker', 'Client', '', 'Alumni', 'Client', 'Speaker', 'Alumni', 'Guest', 'Client', 'Vendor', 'Client', 'Alumni', 'Client', 'Guest', 'Vendor', 'Speaker', 'Client', 'Alumni', 'Speaker'];
  const batch = ['2018', '2019', '2016', '2021', '2017', '2020', '2015', '', '2022', '2014', '2019', '2023', '', '2018', '2020', '2016', '2021', '2017', '2022', '2013', '2019', '2012', '2020', '2018'];
  SAMPLE[0].push('Relation', 'Batch');
  for (let i = 1; i < SAMPLE.length; i++) SAMPLE[i].push(rel[i - 1] || '', batch[i - 1] || '');
})();
/* Demo only: pretend these numbers are already in the signed-in Google account. */
const DEMO_EXISTING = { '+91123456721': 'Tanvi GC', '+91123456714': 'Sid Swiggy' };

/* ============ state ============ */
const S = {
  importTab: 'file', fileErr: '', sheetErr: '',
  source: null, raw: [],
  cols: [], rows: [], phoneCol: null,
  cc: DEFAULT_CC, ccAsk: null, ccPicked: null,   // ccAsk: { options:[{cc,n}] } when the sheet mixes countries
  comps: [], preset: 'p1', editing: false,
  words: { start: '', end: '' },
  tags: new Set(), fixed: [], extraCols: new Set(), addOpen: false, addMode: 'col',
  incl: {}, nameEdit: {},
  reviewFilter: 'all', reviewQuery: '', reviewLimit: 10,
  dup: { mode: 'ask', ask: 'once' }, alsoCSV: false, label: null, pasteText: '', sheetNeedsSignIn: null,
  ocr: null, ocrNote: '',   // ocr: { name, msg, pct } while a PDF or photo is being read
  run: null, result: null
};

/* ============ text ============ */
const titleCase = s => String(s).toLowerCase().replace(/(^|[\s\-'(./])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
function fixCaps(s) {
  return String(s).split(' ').map(w => {
    const letters = w.replace(/[^\p{L}]/gu, '');
    if (letters.length > 1 && (letters === letters.toLowerCase() || letters === letters.toUpperCase())) return titleCase(w);
    if (letters.length === 1 && letters === letters.toLowerCase()) return w.toUpperCase();
    return w;
  }).join(' ');
}
/* Automatic formatting: person names get proper capitals; other values are kept as typed unless all lowercase. */
function autoFormat(v, role) {
  v = String(v ?? '').replace(/\s+/g, ' ').trim();
  if (!v) return v;
  if (NAME_ROLES.includes(role)) return fixCaps(v);
  if (v === v.toLowerCase() && /\p{L}/u.test(v) && !/@|\.\w{2,}$/.test(v)) return titleCase(v);
  return v;
}
function cellStr(c) {
  if (c == null) return '';
  if (typeof c === 'number') return Number.isInteger(c) ? c.toFixed(0) : String(c);
  if (c instanceof Date) return isNaN(c) ? '' : c.toISOString().slice(0, 10);
  return String(c);
}

/* ============ phone numbers ============ */
const isSci = s => /^\d+(\.\d+)?e\+?\d+$/i.test(String(s).trim());
const splitNumbers = s => String(s).split(/\s*(?:\/|,|;|\||\bor\b|&)\s*/i).map(x => x.trim()).filter(x => x.replace(/\D/g, '').length >= 4);
function explicitCode(raw) {
  const s = String(raw || '').trim();
  let d = s.replace(/\D/g, '');
  if (/^\(?\+/.test(s)) { /* has + */ } else if (d.startsWith('00')) d = d.slice(2);
  else if (d.length === 12 && d.startsWith('91')) return '+91';
  else return null;
  const hit = COUNTRIES.map(c => c[0]).sort((a, b) => b.length - a.length).find(cc => d.startsWith(cc.slice(1)));
  return hit || ('+' + d.slice(0, 2));
}
function normPhone(raw, cc) {
  const s = String(raw ?? '').trim();
  if (!s) return { value: '', status: 'bad', reason: 'No phone number' };
  if (isSci(s)) return { value: '', status: 'bad', reason: 'Excel cut this number off' };
  let plus = /^\(?\+/.test(s);
  let d = s.replace(/\D/g, '');
  if (d.startsWith('00')) { d = d.slice(2); plus = true; }
  const ccd = cc.replace('+', '');
  let out;
  if (plus) out = d;
  else if (d.length === 10) out = ccd + d;
  else if (d.length === 11 && d.startsWith('0')) out = ccd + d.slice(1);
  else if (d.length === 12 && d.startsWith('91')) out = d;
  else if (d.startsWith(ccd) && d.length === ccd.length + 10) out = d;
  else out = ccd + d.replace(/^0+/, '');
  const value = '+' + out;
  if (out.length < 10) return { value, status: 'bad', reason: 'Number is too short' };
  if (out.length > 15) return { value, status: 'bad', reason: 'Number is too long' };
  if (out.startsWith('91') && out.length === 12 && !/^91[6-9]/.test(out)) return { value, status: 'check', reason: 'Looks like a landline' };
  return { value, status: 'ok' };
}
function prettyPhone(e) {
  if (!e) return '';
  const d = e.replace(/\D/g, '');
  if (d.startsWith('91') && d.length === 12) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  if (d.startsWith('1') && d.length === 11) return `+1 ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  if (d.startsWith('971') && d.length === 12) return `+971 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8)}`;
  if (d.startsWith('44') && d.length === 12) return `+44 ${d.slice(2, 6)} ${d.slice(6)}`;
  return e;
}

/* ============ column detection ============ */
const RX = {
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  phone: v => { const s = String(v).trim(); if (isSci(s)) return true; if (!/^[+\d\s()\-./]+$/.test(s.split(/\s*(?:\/|,|;|\bor\b)\s*/)[0])) return false; const d = s.split(/\s*(?:\/|,|;|\bor\b)\s*/)[0].replace(/\D/g, ''); return d.length >= 8 && d.length <= 15; },
  website: v => !/@/.test(v) && /^(https?:\/\/|www\.)\S+$|^[\w-]+(\.[\w-]+)*\.(in|net|com|org|co|io|biz|co\.in)(\/\S*)?$/i.test(String(v).trim()),
  address: v => { const s = String(v); return (s.length >= 15 && /\d/.test(s) && /,/.test(s)) || /\b(road|rd\.?|street|st\.|nagar|lane|marg|sector|colony|society|apartments?|floor|flat|near|chowk|layout|phase|block)\b/i.test(s) || (s.length > 12 && /\b\d{6}\b/.test(s)); },
  name: v => /^[\p{L}][\p{L}.'\- ]{1,40}$/u.test(String(v).trim()) && String(v).trim().split(/\s+/).length <= 4
};
function detectRole(title) {
  for (const [role, rx] of ROLE_RX) if (rx.test(String(title).trim())) return role;
  return null;
}
function guessRole(vals) {
  const v = vals.map(x => String(x).trim()).filter(Boolean).slice(0, 60);
  if (!v.length) return null;
  const share = t => v.filter(x => (typeof t === 'function' ? t(x) : t.test(x))).length / v.length;
  if (share(RX.email) > .6) return 'email';
  if (share(RX.phone) > .6) return 'phone';
  if (share(RX.website) > .6) return 'website';
  if (share(RX.address) > .5) return 'address';
  return null;
}
function rowLooksLikeData(row) { return row.some(c => c && (RX.email.test(c.trim()) || RX.phone(c) || RX.website(c))); }

/* ============ import ============ */
function loadRows(rows, source) {
  let truncated = false;
  if (rows.length > MAX_ROWS + 1) { rows = rows.slice(0, MAX_ROWS + 1); truncated = true; }
  S.raw = rows; S.source = Object.assign({ truncated }, source);
  S.ccPicked = null; S.incl = {}; S.nameEdit = {}; S.result = null; S.run = null; S.editing = false; S.fixed = [];
  S.extraCols = new Set(); S.addOpen = false; S.reviewLimit = 10;
  analyse();
  S.tags = new Set(tagCandidates().map(c => c.id));
  applyPreset('p1');
}
function readWorkbook(wb, name, kind) {
  const sheets = wb.SheetNames.map(n => ({ name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '', blankrows: true }) })).filter(s => s.rows.length);
  if (!sheets.length) throw new Error('That file is empty.');
  const best = sheets.reduce((a, b) => (b.rows.length > a.rows.length ? b : a));
  loadRows(best.rows, { kind, name, sheets, sheet: best.name });
}
function handleFile(file) {
  S.fileErr = '';
  if (!file) return;
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf' || /^image\//.test(file.type) || /\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name)) { readScan(file); return; }
  if (/\.(heic|heif)$/i.test(file.name)) { S.fileErr = 'iPhone HEIC photos can\'t be read here. Take a screenshot of the photo, or export it as JPG, and upload that.'; render(); return; }
  if (!/\.(xlsx|xls|csv|tsv)$/i.test(file.name)) { S.fileErr = 'Please choose an Excel, CSV, PDF or image file.'; render(); return; }
  if (!window.XLSX) { S.fileErr = 'The spreadsheet reader did not load. Check your connection and refresh the page.'; render(); return; }
  const reader = new FileReader();
  reader.onload = e => {
    try { readWorkbook(XLSX.read(new Uint8Array(e.target.result), { type: 'array', cellDates: true }), file.name, 'file'); toast(`Loaded ${plural(S.rows.length, 'contact')}`); }
    catch (err) { S.fileErr = 'We could not read that file. ' + (err.message || ''); }
    render(); const f = $('#sec-format'); if (f && !S.fileErr) f.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  reader.onerror = () => { S.fileErr = 'We could not open that file.'; render(); };
  reader.readAsArrayBuffer(file);
}
async function importSheetLink(url) {
  S.sheetErr = ''; S.sheetNeedsSignIn = null;
  const m = String(url).match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!m) { S.sheetErr = 'That does not look like a Google Sheets link.'; render(); return; }
  const gid = (String(url).match(/[#&?]gid=(\d+)/) || [])[1];
  try {
    const res = await fetch(`https://docs.google.com/spreadsheets/d/${m[1]}/gviz/tq?tqx=out:csv${gid ? '&gid=' + gid : ''}`);
    if (!res.ok) throw new Error('status ' + res.status);
    const text = await res.text();
    if (/^\s*</.test(text)) throw new Error('not shared');
    readWorkbook(XLSX.read(text, { type: 'string', raw: true }), 'Google Sheet', 'sheet');
    toast(`Loaded ${plural(S.rows.length, 'contact')}`);
    afterImport();
  } catch (e) {
    if (DEMO) S.sheetErr = 'We could not open that sheet. In Google Sheets, click Share and set access to "Anyone with the link", then try again.';
    else { S.sheetNeedsSignIn = { id: m[1], gid }; S.sheetErr = 'This sheet is private. Sign in with a Google account that can open it, and ContactSync will read it (read-only).'; }
  }
  render();
}
/* Private sheet: must run straight from the button click so the Google pop-up opens. */
function importPrivateSheet() {
  const t = S.sheetNeedsSignIn; if (!t) return;
  const p = API.signIn(CFG.GOOGLE_CLIENT_ID, API.SHEETS_SCOPE);
  S.sheetErr = 'Reading your sheet…'; render();
  p.then(tok => API.readSheet(tok, t.id, t.gid)).then(book => {
    const sheets = book.tabs.filter(x => x.rows.length);
    if (!sheets.length) throw new Error('That sheet is empty.');
    const best = (t.gid && sheets.find(x => x.gid === t.gid)) || sheets.reduce((a, b) => (b.rows.length > a.rows.length ? b : a));
    S.sheetErr = ''; S.sheetNeedsSignIn = null;
    loadRows(best.rows, { kind: 'sheet', name: book.title, sheets, sheet: best.name });
    toast(`Loaded ${plural(S.rows.length, 'contact')}`);
    render(); afterImport();
  }).catch(e => {
    S.sheetErr = e.status === 403 || e.status === 404 ? 'This Google account can\'t open that sheet. Check the link, or ask the owner to share it with you.' : (e.message || 'We could not read that sheet.');
    render();
  });
}
/* Typed or pasted list: one person per line, "name, number", "name number", or just the number. An email on the line is kept too. */
const EMAIL_IN = /[^\s@,;:<>()]+@[^\s@,;:<>()]+\.[a-z]{2,}/i;
function parsePasted(text) {
  const rows = [['Name', 'Phone', 'Email', 'Details']];
  const tidy = n => n.replace(/^\d{1,3}[.)]?\s+/, '').replace(/[,;:|\-]+/g, ' ').replace(/\s+/g, ' ').trim();
  String(text || '').split(/\r?\n/).forEach(line => {
    line = line.trim(); if (!line) return;
    const em = line.match(EMAIL_IN); const email = em ? em[0] : '';
    if (em) line = line.replace(em[0], ' ').trim();
    /* Columns from a PDF table or a spreadsheet paste: the first text cell is the name, other text cells are kept as details. */
    if (line.includes('\t')) {
      const cells = [];
      line.split('\t').map(c => c.trim()).filter(c => c && !/^\d{1,3}[.)]?$/.test(c)).forEach(c => {
        const m = c.match(PHONE_IN);
        if (m && !RX.phone(c)) { cells.push(c.slice(0, m.index).trim(), m[0].trim(), c.slice(m.index + m[0].length).trim()); } else cells.push(c);
      });
      const parts = cells.filter(Boolean), pi = parts.findIndex(c => RX.phone(c));
      if (pi > -1) {
        const text = parts.filter((c, i) => i !== pi);
        rows.push([tidy(text[0] || ''), parts[pi], email, text.slice(1).join(', ')]); return;
      }
    }
    const m = line.match(PHONE_IN);
    if (!m) { rows.push([tidy(line), '', email, '']); return; }
    rows.push([tidy(line.slice(0, m.index) + ' ' + line.slice(m.index + m[0].length)), m[0].trim(), email, '']);
  });
  [3, 2].forEach(k => { if (rows.slice(1).every(r => !r[k])) rows.forEach(r => r.splice(k, 1)); });
  return rows;
}
function importPasted() {
  S.fileErr = ''; S.ocrNote = '';
  const rows = parsePasted(S.pasteText);
  if (rows.length < 2) { S.fileErr = 'Type or paste at least one phone number.'; render(); return; }
  loadRows(rows, { kind: 'paste', name: 'Typed list' });
  toast(`Loaded ${plural(S.rows.length, 'contact')}`);
  render(); afterImport();
}
/* ============ PDF and photo import ============
   Everything is read in this browser. The PDF reader (pdf.js) and the text recogniser (Tesseract)
   are downloaded from public CDNs the first time they are needed; the file itself is never uploaded. */
const SCAN = {
  pdf: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  pdfWorker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  tess: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
  maxPages: 25
};
const scripts = {};
function loadScript(src) {
  return scripts[src] || (scripts[src] = new Promise((ok, no) => {
    const el = document.createElement('script'); el.src = src; el.async = true;
    el.onload = ok; el.onerror = () => { delete scripts[src]; no(new Error('The reader could not be downloaded. Check your connection and try again.')); };
    document.head.appendChild(el);
  }));
}
let pdfReady = null, ocrWorker = null;
async function getPdf() {
  if (!pdfReady) pdfReady = (async () => {
    await loadScript(SCAN.pdf);
    const code = await (await fetch(SCAN.pdfWorker)).text();   // same-origin worker via a blob, so it runs off the main thread
    window.pdfjsLib.GlobalWorkerOptions.workerPort = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    return window.pdfjsLib;
  })().catch(e => { pdfReady = null; throw e; });
  return pdfReady;
}
async function getOcr() {
  if (ocrWorker) return ocrWorker;
  await loadScript(SCAN.tess);
  ocrWorker = await window.Tesseract.createWorker('eng', 1, {
    logger: m => { if (S.ocr && m.status === 'recognizing text') { S.ocr.pct = Math.round(m.progress * 100); scanProgress(); } }
  });
  await ocrWorker.setParameters({ preserve_interword_spaces: '1' });
  return ocrWorker;
}
function scanProgress() {
  const el = $('#scan-status'); if (!el || !S.ocr) return;
  el.querySelector('.scan-msg').textContent = S.ocr.msg + (S.ocr.pct != null ? ` ${S.ocr.pct}%` : '');
  el.querySelector('.scan-bar i').style.width = (S.ocr.pct || 0) + '%';
}
async function ocrImage(src) { const w = await getOcr(); const { data } = await w.recognize(src); return data.text || ''; }
/* PDF text comes as positioned pieces: rebuild lines by height, and put a tab where a wide gap separates columns. */
function pdfLines(items) {
  const rows = [];
  items.filter(i => i.str && i.str.trim()).forEach(i => {
    const x = i.transform[4], y = i.transform[5], h = Math.abs(i.transform[3]) || 10;
    let row = rows.find(r => Math.abs(r.y - y) < h * 0.5);
    if (!row) rows.push(row = { y, h, parts: [] });
    row.parts.push({ x, w: i.width, s: i.str });
  });
  return rows.sort((a, b) => b.y - a.y).map(r => {
    r.parts.sort((a, b) => a.x - b.x);
    let line = '', end = null;
    r.parts.forEach(p => { if (end !== null) { const gap = p.x - end; line += gap > r.h * 1.2 ? '\t' : gap > r.h * 0.15 ? ' ' : ''; } line += p.s; end = p.x + p.w; });
    return line.trim();
  });
}
/* Photos often misread digits as letters. Fix that only inside long runs that are mostly digits. */
const fixDigits = l => l.replace(/[+(]?[\dOoIl|S][\dOoIl|S\s().\-]{6,}[\dOoIl|S]/g, m => (m.replace(/\D/g, '').length >= 6 ? m.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5') : m));
const PHONE_IN = /\(?\+?\d[\d\s().\-\/]{6,}\d/;
/* Keep only lines that carry a number. A name sitting alone on the line above its number is joined to it. */
function scanToList(lines) {
  const out = []; let pending = '';
  lines.map(l => fixDigits(l).replace(/[ ]{2,}/g, '\t').trim()).filter(Boolean).forEach(l => {
    if (PHONE_IN.test(l)) {
      const rest = l.replace(PHONE_IN, '').replace(EMAIL_IN, '').replace(/[^\p{L}]/gu, '');
      out.push(!rest && pending ? pending + '\t' + l : l); pending = '';
    } else if (/^[\p{L}][\p{L} .'\-]{1,40}$/u.test(l)) pending = l;
    else pending = '';
  });
  return out;
}
async function readScan(file) {
  S.fileErr = ''; S.ocr = { name: file.name, msg: 'Getting the reader ready…', pct: null }; render();
  try {
    let lines = [], note = '';
    if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
      const lib = await getPdf();
      const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
      const n = Math.min(doc.numPages, SCAN.maxPages);
      for (let p = 1; p <= n; p++) {
        S.ocr.msg = `Reading page ${p} of ${n}…`; S.ocr.pct = null; scanProgress();
        const page = await doc.getPage(p);
        let pl = pdfLines((await page.getTextContent()).items);
        if (pl.join('').replace(/\s/g, '').length < 20) {   // a scanned page: no text layer, so read the picture
          S.ocr.msg = `Reading scanned page ${p} of ${n}…`; scanProgress();
          const vp = page.getViewport({ scale: 2.2 });
          const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
          await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
          pl = (await ocrImage(c)).split('\n');
        }
        lines.push(...pl);
      }
      if (doc.numPages > n) note = ` Only the first ${n} of ${doc.numPages} pages were read.`;
    } else {
      S.ocr.msg = 'Reading the photo…'; scanProgress();
      lines = (await ocrImage(file)).split('\n');
    }
    const list = scanToList(lines);
    S.ocr = null;
    if (!list.length) { S.fileErr = `We couldn't find any phone numbers in ${file.name}. If it's a photo, try a sharper, straight-on picture with good light.`; render(); return; }
    S.pasteText = list.join('\n'); S.importTab = 'paste';
    S.ocrNote = `We found ${plural(list.length, 'line')} with a number in ${file.name}.${note} Check them against the original and fix anything misread, then press "Use these numbers".`;
    render();
    const t = $('#paste-in'); if (t) t.focus();
  } catch (e) {
    S.ocr = null; S.fileErr = `We couldn't read ${file.name}. ${e && e.message ? e.message : ''}`.trim(); render();
  }
}
function afterImport() { const f = $('#sec-format'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'start' }); }

/* ============ automatic clean-up (no user involvement) ============ */
function analyse() {
  const width = S.raw.reduce((m, r) => Math.max(m, (r || []).length), 0);
  let grid = S.raw.map(r => { const a = (r || []).map(c => cellStr(c).replace(/\s+/g, ' ').trim()); while (a.length < width) a.push(''); return a; });
  let srcRows = grid.map((_, i) => i + 1);
  // empty rows
  const keep = grid.map(r => r.some(Boolean));
  grid = grid.filter((_, i) => keep[i]); srcRows = srcRows.filter((_, i) => keep[i]);
  if (!grid.length) { S.cols = []; S.rows = []; return; }
  // header row?
  const r0 = grid[0];
  const hasHeader = grid.length > 1 && !rowLooksLikeData(r0) && (r0.some(c => c && detectRole(c)) || r0.filter(Boolean).every(c => !/\d{4,}/.test(c)));
  const headers = hasHeader ? r0 : Array(width).fill('');
  let body = hasHeader ? grid.slice(1) : grid; let src = hasHeader ? srcRows.slice(1) : srcRows;

  // columns (empty ones dropped)
  let cols = [];
  for (let j = 0; j < width; j++) {
    const vals = body.map(r => r[j]);
    if (!vals.some(Boolean)) continue;
    const title = String(headers[j] || '').trim();
    let role = title ? detectRole(title) : null;
    const g = guessRole(vals);
    if (!role || (g && ['email', 'phone'].includes(g) && !['phone', 'email'].includes(role) && !title)) role = role || g;
    cols.push({ id: 'c' + j, j, title, role, display: title || ROLE_TITLE[role] || `Column ${colLetter(j)}` });
  }
  // a person-name column when no heading says so: the first column of mostly plain words
  if (!cols.some(c => NAME_ROLES.includes(c.role))) {
    const nc = cols.find(c => !c.role && body.map(r => r[c.j]).filter(Boolean).filter(RX.name).length / Math.max(1, body.filter(r => r[c.j]).length) > .7);
    if (nc) { nc.role = 'fullname'; if (!nc.title) nc.display = 'Name'; }
  }
  // main phone: prefer a column whose heading says so
  const phones = cols.filter(c => c.role === 'phone');
  const main = phones.find(c => c.title && detectRole(c.title) === 'phone') || phones[0];
  phones.forEach(c => { if (c !== main) { c.role = 'phone2'; if (!c.title) c.display = 'Second phone'; } });
  S.phoneCol = main ? main.id : null;

  // country code: only ask when the sheet mixes countries and some numbers have no code
  if (main) {
    const counts = {}; let codeless = 0;
    body.forEach(r => { const v = r[main.j]; if (!v || isSci(v)) return; const first = splitNumbers(v)[0] || v; const cc = explicitCode(first); if (cc) counts[cc] = (counts[cc] || 0) + 1; else codeless++; });
    const options = Object.entries(counts).sort((a, b) => b[1] - a[1] || (b[0] === DEFAULT_CC) - (a[0] === DEFAULT_CC)).map(([cc, n]) => ({ cc, n }));
    if (codeless && options.length > 1) { S.ccAsk = { options, codeless }; S.cc = S.ccPicked || (options[0].n === options[1].n ? DEFAULT_CC : options[0].cc); }
    else { S.ccAsk = null; S.cc = options.length === 1 ? options[0].cc : DEFAULT_CC; }
  }

  // names: proper capitals, and first/last split automatically when only a full name is given
  const full = cols.find(c => c.role === 'fullname');
  const hasFL = cols.some(c => c.role === 'first') && cols.some(c => c.role === 'last');
  const derived = [];
  if (full && !hasFL) {
    derived.push({ id: 'd_first', role: 'first', display: 'First name', derived: true });
    derived.push({ id: 'd_last', role: 'last', display: 'Last name', derived: true });
  }
  let multi = false;
  const rows = body.map((r, i) => {
    const row = { id: 'r' + src[i], src: src[i], v: {} };
    cols.forEach(c => { row.v[c.id] = autoFormat(r[c.j], c.role); });
    if (full && !hasFL) { const p = splitName(row.v[full.id]); row.v.d_first = p.first; row.v.d_last = p.last; }
    if (main) {
      const nums = splitNumbers(r[main.j]);
      row.ph = normPhone(nums[0] || r[main.j], S.cc);
      if (nums.length > 1) { row.v.d_phone2 = nums[1]; multi = true; }
    } else row.ph = { value: '', status: 'bad', reason: 'No phone number found' };
    return row;
  });
  if (multi) derived.push({ id: 'd_phone2', role: 'phone2', display: 'Second phone', derived: true });
  S.cols = cols.concat(derived);
  S.rows = rows;
}
function splitName(s) {
  const w = String(s || '').trim().split(/\s+/).filter(Boolean);
  if (!w.length) return { first: '', last: '' };
  if (w.length === 1) return { first: w[0], last: '' };
  const pre = [];
  while (w.length > 2 && HONORIFICS.test(w[0])) pre.push(w.shift());
  const last = w.pop();
  return { first: pre.concat(w).join(' '), last };
}
const col = id => S.cols.find(c => c.id === id);
const roleCol = role => (S.cols.find(c => c.role === role && c.derived) || S.cols.find(c => c.role === role) || {}).id;

/* ============ name format ============ */
function nameComponents() {
  const hasFL = roleCol('first') && roleCol('last');
  const rank = c => (c.role === 'first' ? 0 : c.role === 'last' ? 1 : c.role === 'fullname' ? 0 : 2);
  return S.cols.filter(c => !NOT_IN_NAME.includes(c.role) && !(hasFL && c.role === 'fullname')).sort((a, b) => rank(a) - rank(b));
}
function presetDefs() {
  const f = roleCol('first'), l = roleCol('last'), full = roleCol('fullname'), t = roleCol('title'), co = roleCol('company');
  const nm = f && l ? [f, l] : full ? [full] : [];
  const sur = f && l ? [l, f] : nm;
  const list = [
    { id: 'p1', comps: nm },
    { id: 'p2', comps: [...nm, t, co] },
    { id: 'p3', comps: [...nm, co, t] },
    { id: 'p4', comps: [...sur, co] }
  ].map(p => ({ id: p.id, comps: p.comps.filter(Boolean) })).filter(p => p.comps.length);
  const seen = new Set();
  return list.filter(p => { const k = p.comps.join(); if (seen.has(k)) return false; seen.add(k); return true; });
}
function applyPreset(id) {
  const p = presetDefs().find(x => x.id === id) || presetDefs()[0];
  S.preset = p ? p.id : null; S.comps = p ? p.comps.slice() : [];
}
/* Space between first and last name, a bullet between everything else. */
function buildName(row, comps) {
  comps = comps || S.comps;
  let out = ''; let prevRole = null;
  comps.forEach(id => {
    const c = col(id); const v = String(row.v[id] ?? '').trim();
    if (!c || !v) return;
    const pair = (prevRole === 'first' && c.role === 'last') || (prevRole === 'last' && c.role === 'first');
    out += out ? (pair ? ' ' : SEP) + v : v;
    prevRole = c.role;
  });
  const start = S.words.start.trim(), end = S.words.end.trim();
  if (!out) return '';
  return (start ? start + ' ' : '') + out + (end ? SEP + end : '');
}
function rowHasName(row) { return S.comps.some(id => { const c = col(id); return c && NAME_ROLES.includes(c.role) && String(row.v[id] || '').trim(); }); }
/* The sample: the first contact with nothing missing. */
function sampleRow() {
  const used = S.cols.filter(c => !c.derived).map(c => c.id);
  return S.rows.find(r => r.ph.status === 'ok' && used.every(id => String(r.v[id] || '').trim()))
    || S.rows.filter(r => r.ph.status === 'ok').sort((a, b) => used.filter(id => b.v[id]).length - used.filter(id => a.v[id]).length)[0]
    || S.rows[0];
}

/* ============ details ============ */
/* Tags shown as buttons: columns we recognised, plus any the user added from their sheet. */
function tagCandidates() { return S.cols.filter(c => c.id !== S.phoneCol && !NAME_ROLES.includes(c.role) && (c.role || S.extraCols.has(c.id))); }
/* Columns not yet used for anything, offered under "Add a field". */
function unusedCols() { const used = new Set(tagCandidates().map(c => c.id)); return S.cols.filter(c => c.id !== S.phoneCol && !NAME_ROLES.includes(c.role) && !used.has(c.id)); }
function countsText() {
  const sel = reviewRows().filter(x => x.incl); const ex = sel.filter(x => x.status === 'exists').length;
  return ex ? `${(sel.length - ex).toLocaleString('en-IN')} new · ${ex} already in your contacts` : `${plural(sel.length, 'contact')} selected`;
}
function labelValue() { return S.label != null ? S.label : (S.words.start.trim() || 'ContactSync'); }
function contactFrom(row, name) {
  const c = { src: row.src, rowId: row.id, display: name, given: name, family: '', phones: [], emails: [], company: '', title: '', nickname: '', address: '', notes: [], website: '', birthday: '', custom: [] };
  if (row.ph.value) c.phones.push({ value: row.ph.value, type: 'mobile' });
  tagCandidates().forEach(cl => {
    if (!S.tags.has(cl.id)) return;
    const v = String(row.v[cl.id] ?? '').trim(); if (!v) return;
    switch (cl.role) {
      case 'phone2': { const p = normPhone(v, S.cc); if (p.value && p.status !== 'bad' && p.value !== row.ph.value) c.phones.push({ value: p.value, type: 'other' }); break; }
      case 'email': c.emails.push(v); break;
      case 'company': c.company = c.company ? c.company + ', ' + v : v; break;
      case 'title': c.title = c.title ? c.title + ', ' + v : v; break;
      case 'nickname': c.nickname = v; break;
      case 'address': c.address = c.address ? c.address + ', ' + v : v; break;
      case 'notes': c.notes.push(v); break;
      case 'website': c.website = v; break;
      case 'birthday': c.birthday = v; break;
      default: c.custom.push({ key: cl.title || '|', value: v }); // the column heading is the label
    }
  });
  S.fixed.forEach(f => { if (f.key.trim() && f.value.trim()) c.custom.push({ key: f.key.trim(), value: f.value.trim() }); });
  return c;
}
function detailRows(c) {
  const rows = [];
  c.phones.forEach(p => rows.push([p.type === 'mobile' ? 'Mobile' : 'Phone', prettyPhone(p.value)]));
  c.emails.forEach(e => rows.push(['Email', e]));
  if (c.company) rows.push(['Company', c.company]);
  if (c.title) rows.push(['Job title', c.title]);
  if (c.nickname) rows.push(['Nickname', c.nickname]);
  if (c.address) rows.push(['Address', c.address]);
  if (c.website) rows.push(['Website', c.website]);
  if (c.birthday) rows.push(['Birthday', c.birthday]);
  c.notes.forEach(n => rows.push(['Notes', n]));
  c.custom.forEach(f => rows.push([f.key, f.value]));
  return rows;
}

/* ============ review ============ */
const existingName = phone => (DEMO ? DEMO_EXISTING[phone] : (S.existing && S.existing[phone] && S.existing[phone].name));
function reviewRows() {
  const seen = new Map();
  return S.rows.map(r => {
    let status = r.ph.status, reason = r.ph.reason || '';
    if (status !== 'bad') {
      const k = r.ph.value;
      if (seen.has(k)) { status = 'dup'; reason = `Same number as row ${seen.get(k)}`; }
      else { seen.set(k, r.src); const ex = existingName(k); if (ex) { status = 'exists'; reason = `Already saved as "${ex}"`; } }
    }
    if (status === 'ok' && !rowHasName(r)) { status = 'check'; reason = 'No name, so the number is used'; }
    let name = S.nameEdit[r.id] != null ? S.nameEdit[r.id] : buildName(r);
    if (!name) name = [S.words.start.trim(), prettyPhone(r.ph.value)].filter(Boolean).join(' ');
    const def = status !== 'bad' && status !== 'dup';
    const incl = status === 'bad' ? false : (r.id in S.incl ? S.incl[r.id] : def);
    return { row: r, name, phone: r.ph.value, status, reason, incl };
  });
}
const STATUS = { ok: ['ok', 'Ready', IC.check], check: ['check', 'Check', IC.warn], dup: ['dup', 'Duplicate', IC.copy], exists: ['exists', 'In your contacts', IC.copy], bad: ['bad', "Can't save", IC.ban] };
const pill = s => { const [cls, txt, ic] = STATUS[s] || STATUS.ok; return `<span class="pill ${cls}">${ic}${esc(txt)}</span>`; };

/* ============ CSV (Google Contacts import format) ============ */
function toCSV(rows) { return rows.map(r => r.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n'); }
function makeGoogleCSV(list) {
  const maxP = Math.max(1, ...list.map(c => c.phones.length)), maxC = Math.max(0, ...list.map(c => c.custom.length));
  const head = ['First Name', 'Middle Name', 'Last Name', 'Nickname', 'File As', 'Organization Name', 'Organization Title', 'Birthday', 'Notes', 'Labels', 'E-mail 1 - Label', 'E-mail 1 - Value'];
  for (let i = 1; i <= maxP; i++) head.push(`Phone ${i} - Label`, `Phone ${i} - Value`);
  head.push('Address 1 - Label', 'Address 1 - Formatted', 'Website 1 - Label', 'Website 1 - Value');
  for (let i = 1; i <= maxC; i++) head.push(`Custom Field ${i} - Label`, `Custom Field ${i} - Value`);
  const rows = list.map(c => {
    const r = [c.given, '', c.family, c.nickname, c.display, c.company, c.title, c.birthday, c.notes.join(' / '), '* myContacts', c.emails[0] ? 'Work' : '', c.emails[0] || ''];
    for (let i = 0; i < maxP; i++) r.push(c.phones[i] ? (c.phones[i].type === 'mobile' ? 'Mobile' : 'Other') : '', c.phones[i] ? c.phones[i].value : '');
    r.push(c.address ? 'Home' : '', c.address, c.website ? 'Website' : '', c.website);
    for (let i = 0; i < maxC; i++) r.push(c.custom[i] ? c.custom[i].key : '', c.custom[i] ? c.custom[i].value : '');
    return r;
  });
  return toCSV([head, ...rows]);
}
function downloadCSV() {
  const list = reviewRows().filter(x => x.incl).map(x => contactFrom(x.row, x.name));
  const blob = new Blob(['﻿' + makeGoogleCSV(list)], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  const base = (S.source && S.source.name || 'contacts').replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'contacts';
  a.download = base + '-contacts.csv';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  toast('CSV downloaded');
}
/* ============ vCard (.vcf) — imports into iPhone / iCloud, Android, Outlook ============ */
const vEsc = v => String(v ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
function vFold(line) {
  const chars = Array.from(line); if (chars.length <= 74) return line;
  const out = [chars.slice(0, 74).join('')];
  for (let i = 74; i < chars.length; i += 73) out.push(' ' + chars.slice(i, i + 73).join(''));
  return out.join('\r\n');
}
function makeVCF(list, label) {
  return list.map(c => {
    const L = ['BEGIN:VCARD', 'VERSION:3.0', `N:;${vEsc(c.given || c.display)};;;`, `FN:${vEsc(c.display)}`];
    c.phones.forEach(p => L.push(`TEL;TYPE=${p.type === 'mobile' ? 'CELL' : 'VOICE'}:${p.value}`));
    c.emails.forEach(e => L.push(`EMAIL;TYPE=INTERNET:${vEsc(e)}`));
    if (c.company) L.push(`ORG:${vEsc(c.company)}`);
    if (c.title) L.push(`TITLE:${vEsc(c.title)}`);
    if (c.nickname) L.push(`NICKNAME:${vEsc(c.nickname)}`);
    if (c.address) L.push(`ADR;TYPE=HOME:;;${vEsc(c.address)};;;;`);
    if (c.website) L.push(`URL:${vEsc(c.website)}`);
    if (/^\d{4}-\d{2}-\d{2}$/.test(c.birthday)) L.push(`BDAY:${c.birthday}`);
    const notes = c.notes.concat(c.custom.map(f => `${f.key}: ${f.value}`));
    if (notes.length) L.push(`NOTE:${vEsc(notes.join('\n'))}`);
    if (label) L.push(`CATEGORIES:${vEsc(label)}`);
    L.push('END:VCARD');
    return L.map(vFold).join('\r\n');
  }).join('\r\n') + '\r\n';
}
document.head.insertAdjacentHTML('beforeend', '<style>.vcf-row{display:grid;gap:6px;justify-items:start;padding-top:12px;border-top:1px solid var(--line,#e5e5e5)}</style>');
function downloadVCF() {
  const list = reviewRows().filter(x => x.incl).map(x => contactFrom(x.row, x.name));
  if (!list.length) { toast('Select at least one contact first'); return; }
  const blob = new Blob([makeVCF(list, labelValue().trim())], { type: 'text/vcard;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  const base = (S.source && S.source.name || 'contacts').replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'contacts';
  a.download = base + '-contacts.vcf';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  toast(`${plural(list.length, 'contact')} saved to a .vcf file`);
}
function downloadTemplate() {
  const csv = toCSV([['Full Name', 'Designation', 'Company', 'Mobile', 'Email', 'City'], ['ABC', 'Manager', 'Company A', '+91 12345 6789', 'abc@example.com', 'City A'], ['XYZ', 'Director', 'Company B', '123 456 780', '', 'City B']]);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = 'contactsync-template.csv';
  document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 500);
}

/* ============ rendering ============ */
const main = $('#main');
function render() {
  const y = window.scrollY;
  $('#mode-chip').textContent = DEMO ? 'Demo' : '';
  // once saving starts, only the save section is shown; "Start a new list" brings the rest back
  main.innerHTML = (S.run || S.result) ? saveSection() : heroSection() + (S.rows.length ? formatSection() + saveSection() : '');
  afterRender();
  window.scrollTo(0, y);
}

/* ---------- 1. upload ---------- */
function heroSection() {
  const src = S.source;
  const ask = S.ccAsk;
  return `<section class="sec hero" id="sec-upload">
    <h1>Save contacts in bulk instantly.</h1>
    <ol class="how"><li>Upload your list</li><li>Choose format for saving</li><li>Save to contacts</li></ol>
    <div class="panel upload">
      <div class="tabs" role="tablist">
        <button type="button" class="tab" role="tab" aria-selected="${S.importTab === 'file'}" data-act="itab" data-v="file">Upload a file</button>
        <button type="button" class="tab" role="tab" aria-selected="${S.importTab === 'sheet'}" data-act="itab" data-v="sheet">Google Sheet link</button>
        <button type="button" class="tab" role="tab" aria-selected="${S.importTab === 'paste'}" data-act="itab" data-v="paste">Type or paste</button>
      </div>
      ${S.importTab === 'file' ? `
        <label class="drop" id="drop" for="file-in">${IC.upload}<strong>Drop your list here or click to browse</strong>
          <span class="muted small">Excel or CSV, one row per person. A PDF or a photo of a list works too.</span>
          <input type="file" id="file-in" class="sr" accept=".xlsx,.xls,.csv,.tsv,.pdf,application/pdf,image/*"></label>
        ${S.ocr ? `<div class="scan" id="scan-status" role="status"><span class="scan-msg">${esc(S.ocr.msg)}</span><span class="scan-bar"><i style="width:${S.ocr.pct || 0}%"></i></span><span class="muted small">Reading ${esc(S.ocr.name)} in this browser. The file is not uploaded.</span></div>` : ''}
        ${S.fileErr ? `<p class="err-text">${esc(S.fileErr)}</p>` : ''}` : S.importTab === 'sheet' ? `
        <div style="display:flex;gap:8px;flex-wrap:wrap"><input id="sheet-url" class="input" style="flex:1;min-width:220px" placeholder="Paste the link to your Google Sheet" aria-label="Google Sheet link" autocomplete="off"><button type="button" class="btn" data-act="sheet">Import</button></div>
        ${S.sheetErr ? `<p class="err-text">${esc(S.sheetErr)}</p>` : ''}
        ${S.sheetNeedsSignIn ? `<div><button type="button" class="btn primary" data-act="sheetsignin">Sign in with Google to read it</button></div>` : ''}` : `
        ${S.ocrNote ? `<p class="scan-note">${esc(S.ocrNote)}</p>` : ''}
        <label class="field"><span>One person per line: name and number, or just the number</span>
          <textarea id="paste-in" class="input" data-in="paste" spellcheck="false" placeholder="ABC, 12345 6789&#10;XYZ 123456780&#10;123 456 781">${esc(S.pasteText)}</textarea></label>
        <div><button type="button" class="btn" data-act="paste">Use these numbers</button></div>
        ${S.fileErr ? `<p class="err-text">${esc(S.fileErr)}</p>` : ''}`}
      <p class="hint">Your list stays in this browser. It is never uploaded to us; saving sends it straight to your own Google account.</p>
      ${src ? `<div class="loaded"><span class="dot"></span><span><b>${esc(src.name)}</b> · ${plural(S.rows.length, 'contact')}${src.kind === 'sample' ? ' (example list)' : ''}</span>${src.kind === 'sample' ? '<span class="muted small" style="flex-basis:100%">The example uses made-up 9-digit numbers, so no real person\'s number is shown.</span>' : ''}
        ${src.sheets && src.sheets.length > 1 ? `<select class="input sm" style="width:auto" data-ch="sheet" aria-label="Sheet">${src.sheets.map(s => `<option ${s.name === src.sheet ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : ''}
        <button type="button" class="btn sm ghost" data-act="template">${IC.dl} Template</button>
        ${src.kind !== 'sample' ? '<button type="button" class="btn sm ghost" data-act="sample">Try the example list</button>' : ''}</div>` : `<div><button type="button" class="btn sm" data-act="sample">Try the example list</button> <button type="button" class="btn sm ghost" data-act="template">${IC.dl} Template</button></div>`}
      ${ask ? `<div class="ask"><p>${plural(ask.codeless, 'number')} without a country code will be saved as</p>
        <select class="input sm" data-ch="cc" aria-label="Country for numbers without a code">${ask.options.map(o => `<option value="${o.cc}" ${o.cc === S.cc ? 'selected' : ''}>${esc(countryName(o.cc))} ${o.cc}</option>`).join('')}${COUNTRIES.filter(c => !ask.options.some(o => o.cc === c[0])).map(c => `<option value="${c[0]}" ${c[0] === S.cc ? 'selected' : ''}>${esc(c[1])} ${c[0]}</option>`).join('')}</select></div>` : ''}
      ${!S.phoneCol && S.rows.length ? `<p class="err-text">We couldn't find a column with phone numbers in this sheet. Check that one column has the numbers, then upload it again.</p>` : ''}
    </div>
  </section>`;
}

/* ---------- 2. format ---------- */
function sampleCard() {
  const r = sampleRow(); if (!r) return '';
  const name = buildName(r) || prettyPhone(r.ph.value);
  const c = contactFrom(r, name);
  return `<div class="sample">
    <div class="sample-top"><span class="eyebrow">Sample contact</span><div class="sample-name">${esc(name)}</div></div>
    <div class="sample-rows">${detailRows(c).map(([k, v]) => `<div class="sample-row"><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}</div>
  </div>`;
}
function optionRows() {
  const r = sampleRow();
  const rows = presetDefs().map(p => {
    const on = !S.editing && S.preset === p.id;
    return `<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center">
      <button type="button" class="opt-row" role="radio" aria-checked="${on}" data-act="preset" data-v="${p.id}"><span class="tick"></span><span class="txt">${esc(buildName(r, p.comps))}</span><span></span></button>
      <button type="button" class="icon-btn plain" data-act="editpreset" data-v="${p.id}" aria-label="Edit this format">${IC.pencil}</button></div>`;
  });
  if (S.preset === null && !S.editing) rows.push(`<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center"><button type="button" class="opt-row" role="radio" aria-checked="true"><span class="tick"></span><span class="txt">${esc(buildName(r))}</span><span class="hint">Custom</span></button><button type="button" class="icon-btn plain" data-act="editcustom" aria-label="Edit this format">${IC.pencil}</button></div>`);
  return rows.join('');
}
function editorHtml() {
  const r = sampleRow();
  const avail = nameComponents();
  return `<div class="editor" id="editor">
    <div class="editor-head"><h3>Custom format</h3><button type="button" class="btn sm primary" data-act="donecustom">Done</button></div>
    <div class="field"><span>Preview</span><div class="sample-name" id="editor-preview" style="color:var(--ink)">${esc(buildName(r)) || '<span class="hint">Pick at least one detail below</span>'}</div></div>
    <div class="field"><span>Re-order</span>
      <div class="order" id="order">${S.comps.map((id, i) => { const c = col(id); if (!c) return ''; return `<div class="comp" draggable="true" data-i="${i}">
        <span class="handle" aria-hidden="true">${IC.grip}</span>
        <span style="min-width:0"><b>${esc(c.display)}</b><small>${esc(r.v[id] || '')}</small></span>
        <span style="display:flex;gap:4px"><button type="button" class="icon-btn" data-act="cmove" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move ${esc(c.display)} up">${IC.up}</button><button type="button" class="icon-btn" data-act="cmove" data-i="${i}" data-d="1" ${i === S.comps.length - 1 ? 'disabled' : ''} aria-label="Move ${esc(c.display)} down">${IC.down}</button></span>
        <button type="button" class="icon-btn plain" data-act="cdel" data-i="${i}" aria-label="Remove ${esc(c.display)}">${IC.x}</button></div>`; }).join('') || '<p class="hint">Nothing selected yet.</p>'}</div></div>
    <div class="field"><span>Select details to include in the name</span>
      <div class="chips">${avail.map(c => `<button type="button" class="chip-btn" data-act="ctoggle" data-v="${c.id}" aria-pressed="${S.comps.includes(c.id)}">${esc(c.display)}</button>`).join('')}</div></div>
  </div>`;
}
function addFieldHtml() {
  const unused = unusedCols();
  const r = sampleRow() || { v: {} };
  const mode = unused.length ? S.addMode : 'static';
  return `<div class="addfield">
    <div class="addfield-head"><b>Add a field</b>
      <div class="seg" role="group" aria-label="Where the value comes from">
        <button type="button" data-act="addmode" data-v="col" aria-pressed="${mode === 'col'}" ${unused.length ? '' : 'disabled'}>From your sheet</button>
        <button type="button" data-act="addmode" data-v="static" aria-pressed="${mode === 'static'}">Same value for everyone</button>
      </div></div>
    ${mode === 'col' ? `<div class="addfield-row">
        <select class="input sm" id="add-col" aria-label="Column from your sheet">${unused.map(c => { const ex = String(r.v[c.id] || (S.rows.find(x => x.v[c.id]) || { v: {} }).v[c.id] || '').slice(0, 30); return `<option value="${c.id}">${esc(c.display)}${ex ? ` (e.g. ${esc(ex)})` : ''}</option>`; }).join('')}</select>
        <button type="button" class="btn sm" data-act="addcol">Add</button></div>
        <p class="hint">Each contact gets the value from its own row. The column heading becomes the label.</p>`
      : `<div class="addfield-row">
        <input class="input sm" id="add-key" placeholder="Detail, e.g. Met at" aria-label="Detail name">
        <input class="input sm" id="add-val" placeholder="Value, e.g. BLUPRINT Week" aria-label="Value for everyone">
        <button type="button" class="btn sm" data-act="addstatic">Add</button></div>
        ${unused.length ? '' : '<p class="hint">Every column in your sheet is already listed above.</p>'}`}
    <div><button type="button" class="btn sm ghost" data-act="addclose">Cancel</button></div>
  </div>`;
}
function formatSection() {
  const cands = tagCandidates();
  return `<section class="sec" id="sec-format">
    <div class="sec-head"><span class="sec-n">2</span><h2>Choose format for saving</h2></div>
    <div class="fmt-grid">
      <div class="fmt-main">
        <div class="sub">
          <h3>Name</h3>
          ${S.editing ? editorHtml() : `<div class="opts" role="radiogroup" id="opts">${optionRows()}</div>
          <button type="button" class="make-custom" data-act="custom">Make custom ${IC.plus}</button>`}
          <div class="words">
            <label class="field"><span>Add a word to the start</span><input class="input" data-in="wstart" value="${esc(S.words.start)}" maxlength="24" placeholder="e.g. EVENT (leave blank if not needed)"></label>
            <label class="field"><span>Add a word to the end</span><input class="input" data-in="wend" value="${esc(S.words.end)}" maxlength="24" placeholder="e.g. BLUPRINT (leave blank if not needed)"></label>
          </div>
          <div class="mobile-only sample-slot">${sampleCard()}</div>
        </div>
        <div class="sub">
          <h3>Tags</h3>
          <p class="small muted">Extra details saved inside the contact, not in the name. For example, Company: Volkswagen.</p>
          ${cands.length || S.fixed.length ? `<div class="chips">${cands.map(c => `<button type="button" class="chip-btn" data-act="tag" data-v="${c.id}" aria-pressed="${S.tags.has(c.id)}">${esc(c.display)}</button>`).join('')}${S.fixed.map((f, i) => `<span class="chip-btn" aria-pressed="true">${esc(f.key)}: ${esc(f.value)}<button type="button" class="chip-x" data-act="delfixed" data-i="${i}" aria-label="Remove ${esc(f.key)}">${IC.x}</button></span>`).join('')}</div>` : '<p class="hint">Your sheet only has names and numbers.</p>'}
          ${S.addOpen ? addFieldHtml() : `<p class="small muted">Missing a detail? <button type="button" class="linklike" data-act="addopen">Add a field</button></p>`}
        </div>
      </div>
      <aside class="aside sample-slot">${sampleCard()}</aside>
    </div>
  </section>`;
}

/* ---------- 3. save ---------- */
function saveSection() {
  return `<section class="sec" id="sec-save">
    <div class="sec-head"><span class="sec-n">3</span><h2>Save to contacts</h2>${!S.run && !S.result ? `<span class="right pill red">${esc(countsText())}</span>` : ''}</div>
    ${S.result ? doneHtml() : S.run ? runHtml() : reviewHtml() + saveHtml()}
  </section>`;
}
function reviewHtml() {
  const rr = reviewRows();
  const counts = { all: rr.length, ok: 0, check: 0, exists: 0, dup: 0, bad: 0 };
  rr.forEach(x => counts[x.status]++);
  const q = S.reviewQuery.trim().toLowerCase();
  let list = rr.filter(x => S.reviewFilter === 'all' || x.status === S.reviewFilter);
  if (q) list = list.filter(x => x.name.toLowerCase().includes(q) || x.phone.includes(q.replace(/\s/g, '')));
  const shown = list.slice(0, S.reviewLimit);
  const selectable = list.filter(x => x.status !== 'bad');
  const allOn = selectable.length && selectable.every(x => x.incl);
  const tabs = [['all', 'All'], ['ok', 'Ready'], ['check', 'Check'], ['exists', 'In your contacts'], ['dup', 'Duplicates'], ['bad', "Can't save"]].filter(([k]) => k === 'all' || counts[k]);
  return `<div class="panel">
    <h3>Check before saving</h3>
    ${DEMO ? '' : '<p class="small muted">We\'ll check for numbers you already have when you save.</p>'}
    <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" class="tab" role="tab" aria-selected="${S.reviewFilter === k}" data-act="rfilter" data-v="${k}">${l}<span class="count">${counts[k]}</span></button>`).join('')}</div>
    <div class="review-tools">
      <input class="input sm" type="search" id="rq" data-in="rq" value="${esc(S.reviewQuery)}" placeholder="Search name or number" aria-label="Search">
      <button type="button" class="btn sm" data-act="rall" data-v="${allOn ? 0 : 1}" ${selectable.length ? '' : 'disabled'}>${allOn ? 'Unselect all' : 'Select all'}</button>
    </div>
    <div class="table-wrap"><table class="t"><thead><tr><th><span class="sr">Save</span></th><th>Row</th><th>Saved as</th><th>Phone</th><th>Status</th></tr></thead><tbody>
      ${shown.map(x => `<tr class="${x.incl ? '' : 'excluded'}">
        <td><input type="checkbox" data-ch="incl" data-id="${x.row.id}" ${x.incl ? 'checked' : ''} ${x.status === 'bad' ? 'disabled' : ''} aria-label="Save row ${x.row.src}"></td>
        <td class="num muted">${x.row.src}</td>
        <td><span class="name-wrap"><input class="name-in ${S.nameEdit[x.row.id] != null ? 'edited' : ''}" data-in="rname" data-id="${x.row.id}" value="${esc(x.name)}" title="Click to edit this name" aria-label="Name for row ${x.row.src}, editable">${IC.pencil}</span></td>
        <td class="num" style="white-space:nowrap">${esc(prettyPhone(x.phone)) || '<span class="muted">—</span>'}</td>
        <td>${pill(x.status)}${x.reason ? `<span class="reason">${esc(x.reason)}</span>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted" style="text-align:center;padding:24px">No contacts match.</td></tr>'}
    </tbody></table></div>
    ${list.length > shown.length ? `<button type="button" class="btn sm" data-act="rmore" style="justify-self:center">Show all ${list.length.toLocaleString('en-IN')}</button>` : (list.length > 10 && S.reviewLimit > 10 ? '<button type="button" class="btn sm ghost" data-act="rless" style="justify-self:center">Show fewer</button>' : '')}
  </div>
  <div class="sticky-save" id="sticky-save"><span>${esc(countsText())}</span><button type="button" class="btn primary" data-act="save" ${rr.some(x => x.incl) ? '' : 'disabled'}>Save to Google Contacts</button></div>`;
}
function saveHtml() {
  const rr = reviewRows(); const sel = rr.filter(x => x.incl);
  const newOnes = sel.filter(x => x.status !== 'exists').length;
  const d = S.dup; const r = sampleRow();
  return `<div class="save-grid">
    <div class="panel">
      <h3>Save to Google Contacts</h3>
      <div class="field"><span>If a number is already in your contacts</span>
        <label class="opt"><input type="radio" name="dup" data-ch="dupmode" value="skip" ${d.mode === 'skip' ? 'checked' : ''}><span><b>Skip it</b><small>Keep the contact you already have.</small></span></label>
        <label class="opt"><input type="radio" name="dup" data-ch="dupmode" value="replace" ${d.mode === 'replace' ? 'checked' : ''}><span><b>Replace it</b><small>Use the name and details from this list.</small></span></label>
        <label class="opt"><input type="radio" name="dup" data-ch="dupmode" value="ask" ${d.mode === 'ask' ? 'checked' : ''}><span><b>Ask me</b></span></label>
        ${d.mode === 'ask' ? `<div class="sub-opts">
          <label class="opt"><input type="radio" name="dupask" data-ch="dupask" value="once" ${d.ask === 'once' ? 'checked' : ''}><span>Once, in one list before saving</span></label>
          <label class="opt"><input type="radio" name="dupask" data-ch="dupask" value="each" ${d.ask === 'each' ? 'checked' : ''}><span>Every time a match comes up</span></label></div>` : ''}
      </div>
      <label class="field"><span>Label in Google Contacts</span>
        <input class="input" data-in="label" value="${esc(labelValue())}" maxlength="60" placeholder="Leave blank for no label">
        <span class="hint">Saved contacts are grouped under this label, so you can find or delete the whole batch later.</span></label>
      <button type="button" class="btn primary big" id="save-main" data-act="save" ${sel.length ? '' : 'disabled'}>${DEMO ? 'Save to Google Contacts (demo)' : (API.currentEmail() ? 'Save to Google Contacts' : 'Sign in with Google and save')}</button>
      ${!DEMO && API.currentEmail() ? `<p class="acct">Saving to <b>${esc(API.currentEmail())}</b> <button type="button" class="linklike" data-act="switchacct">Use a different account</button></p>` : ''}
      <label class="opt"><input type="checkbox" data-ch="alsocsv" ${S.alsoCSV ? 'checked' : ''}><span>Also download CSV</span></label>
      <div class="vcf-row"><button type="button" class="btn" data-act="vcf" ${sel.length ? '' : 'disabled'}>${IC.dl} Download .vcf file</button>
        <span class="hint">All ${plural(sel.length, 'selected contact')} with your edits, in one file. No sign-in needed. Open it on an iPhone, or import it at icloud.com/contacts, Android Contacts or Outlook.</span></div>
      ${DEMO ? '<p class="hint">Demo: Google sign-in is off, so nothing is written to your account.</p>' : ''}
    </div>
    <div class="panel tint">
      <h3>What will happen</h3>
      <ul class="sumlist">
        <li><span>New contacts</span><b>${newOnes}</b></li>
        <li><span>Left out</span><b>${rr.length - sel.length}</b></li>
        <li><span>Sample name</span><b>${esc(buildName(r) || '')}</b></li>
        <li><span>Label</span><b>${esc(labelValue() || 'None')}</b></li>
      </ul>
    </div>
  </div>`;
}

/* ---------- save run ---------- */
const STAGES = [
  { k: 'auth', t: 'Connect to Google', why: 'Gets permission to add contacts to your account.' },
  { k: 'read', t: 'Look for numbers you already have', why: 'So we never create a second copy of someone.' },
  { k: 'create', t: 'Save new contacts', why: 'Large lists are sent in batches of 200.' },
  { k: 'update', t: 'Replace matching contacts', why: 'Updates the contacts you chose to replace.' },
  { k: 'verify', t: 'Confirm with Google', why: 'Checks that Google saved every contact.' }
];
function runHtml() {
  const R = S.run;
  const pct = R.total ? Math.round(((R.saved + R.skipped + R.replaced + R.failed.length) / R.total) * 100) : 0;
  return `<div class="panel">
    <div class="prog-big">${pct}%</div>
    <div class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
    <div class="bar-legend"><span><b>${R.saved}</b> saved</span><span><b>${R.replaced}</b> replaced</span><span><b>${R.skipped}</b> skipped</span><span><b>${R.failed.length}</b> failed</span><span>of <b>${R.total}</b></span></div>
    <ol class="stages">${STAGES.map(s => { const st = R.stages[s.k] || {}; return `<li class="stage ${st.state || ''}"><span class="stage-ic">${st.state === 'done' ? IC.check : ''}</span><div><b>${esc(s.t)}</b>${st.msg ? `<p>${esc(st.msg)}</p>` : ''}<p class="why">${esc(s.why)}</p></div></li>`; }).join('')}</ol>
    ${R.error ? `<p class="err-text">${esc(R.error)}</p><button type="button" class="btn" data-act="save">Try again</button>` : ''}
  </div>`;
}
function doneHtml() {
  const R = S.result;
  return `<div class="done-band">
      <span class="eyebrow">${DEMO ? 'Demo · nothing was written to Google' : 'Saved to Google Contacts' + (R.email ? ' · ' + esc(R.email) : '')}</span>
      <div class="big">${plural(R.saved + R.replaced, 'contact')} saved.</div>
      <p>${esc([R.saved ? `${R.saved} new` : '', R.replaced ? `${R.replaced} replaced` : '', R.skipped ? `${R.skipped} skipped` : '', R.failed.length ? `${R.failed.length} failed` : ''].filter(Boolean).join(', ') || 'Nothing new')}${R.label ? `, under the label “${esc(R.label)}”` : ''}.</p>
    </div>
    <div class="save-grid">
      <div class="panel"><h3>Get them on your phone</h3>
        <ol class="help-steps">
          <li><span><b>Check the account on your phone</b><p>Settings → Passwords & accounts. The Google account you saved to must be there, with Contacts sync on.</p></span></li>
          <li><span><b>Wait, or sync now</b><p>Contacts usually arrive within 5 minutes. To speed it up, open the account and tap Sync now.</p></span></li>
          <li><span><b>Find them in WhatsApp</b><p>Refresh and search for the contacts. People not on WhatsApp won't appear.</p></span></li>
        </ol></div>
      <div class="stack">
        ${R.failed.length ? `<div class="panel"><h3>Not saved</h3>${R.failed.map(f => `<p class="small"><b>Row ${f.src}</b> ${esc(f.name)}: <span class="muted">${esc(f.reason)}</span></p>`).join('')}<button type="button" class="btn sm" data-act="retry">Try these again</button></div>` : ''}
        <div class="panel"><h3>Next</h3>
          <a class="btn" href="https://contacts.google.com/" target="_blank" rel="noopener">Open Google Contacts</a>
          <button type="button" class="btn" data-act="csv">${IC.dl} Download the CSV</button>
          <button type="button" class="btn" data-act="vcf">${IC.dl} Download .vcf file</button>
          <button type="button" class="btn" data-act="newlist">Start a new list</button></div>
        <div class="panel"><h3>Made a mistake?</h3>
          <p class="muted small">Delete only the ${plural(R.created.length, 'contact')} created just now. Contacts you replaced keep their new details.</p>
          <button type="button" class="btn" data-act="undo" ${R.created.length ? '' : 'disabled'}>Delete this batch</button></div>
      </div>
    </div>`;
}

/* ============ save logic ============ */
function stage(k, state, msg) { S.run.stages[k] = { state, msg }; }
function refreshRun() { const s = $('#sec-save'); if (s) { s.outerHTML = saveSection(); watchSticky(); } }
async function startSave(onlyIds) {
  /* ask Google first, straight from the click, so the sign-in pop-up isn't blocked */
  const tokenP = DEMO ? null : API.signIn(CFG.GOOGLE_CLIENT_ID);
  if (tokenP) tokenP.catch(() => {});
  const pick = () => reviewRows().filter(x => x.incl && (!onlyIds || onlyIds.includes(x.row.id)));
  let all = pick(); let conflicts = all.filter(x => x.status === 'exists'); let decisions = {};
  const wantCSV = S.alsoCSV;
  S.run = { stages: {}, total: all.length, saved: 0, skipped: 0, replaced: 0, failed: [], created: [] };
  const R = S.run;
  render(); window.scrollTo(0, 0);
  try {
    stage('auth', 'active'); refreshRun();
    let token = null;
    if (DEMO) { await sleep(500); stage('auth', 'done', 'Demo: sign-in skipped.'); }
    else { token = await tokenP; const who = await API.whoAmI(token); stage('auth', 'done', who ? `Signed in as ${who}.` : 'Signed in.'); }
    refreshRun();

    stage('read', 'active'); refreshRun();
    if (DEMO) await sleep(700);
    else {
      S.existing = await API.readPhoneIndex(token, n => { stage('read', 'active', `Checked ${n.toLocaleString('en-IN')} contacts…`); refreshRun(); });
      all = pick(); conflicts = all.filter(x => x.status === 'exists'); R.total = all.length;
    }
    stage('read', 'done', conflicts.length ? `${plural(conflicts.length, 'number')} already saved.` : 'No matches.'); refreshRun();

    if (S.dup.mode !== 'ask') conflicts.forEach(x => (decisions[x.row.id] = S.dup.mode));
    else if (S.dup.ask === 'once' && conflicts.length) {
      const d = await askOnce(conflicts);
      if (!d) { S.run = null; render(); const sv = $('#sec-save'); if (sv) sv.scrollIntoView({ block: 'start' }); toast('Cancelled. Nothing was saved.'); return; }
      decisions = d;
    } else if (conflicts.length) {
      let rest = null;
      for (let i = 0; i < conflicts.length; i++) {
        const x = conflicts[i];
        if (rest) { decisions[x.row.id] = rest; continue; }
        const a = await askEach(x, i, conflicts.length); decisions[x.row.id] = a.choice; if (a.rest) rest = a.choice;
      }
    }

    const toCreate = all.filter(x => x.status !== 'exists');
    const toReplace = conflicts.filter(x => decisions[x.row.id] === 'replace');
    const label = labelValue().trim();
    let group = null;
    if (!DEMO && label && (toCreate.length || toReplace.length)) group = await API.ensureGroup(token, label);
    R.label = label;
    R.skipped = conflicts.length - toReplace.length;
    const batches = Math.ceil(toCreate.length / 200);
    for (let b = 0; b < batches; b++) {
      const chunk = toCreate.slice(b * 200, (b + 1) * 200);
      stage('create', 'active', `Batch ${b + 1} of ${batches}`); refreshRun();
      if (DEMO) {
        for (let i = 0; i < chunk.length; i++) {
          await sleep(chunk.length > 60 ? 12 : 80);
          if (b === 0 && i === Math.floor(chunk.length / 2) && !R._wait) { R._wait = true; stage('create', 'active', `Batch ${b + 1} of ${batches} · Google asked us to slow down, retrying…`); refreshRun(); await sleep(1200); }
          R.saved++; R.created.push('people/demo-' + chunk[i].row.id);
          if (i % 3 === 0 || i === chunk.length - 1) refreshRun();
        }
      } else {
        const res = await API.batchCreate(token, chunk.map(x => contactFrom(x.row, x.name)), group);
        res.forEach((r, i) => { const x = chunk[i]; if (r.ok) { R.saved++; R.created.push(r.resourceName); } else R.failed.push({ src: x.row.src, rowId: x.row.id, name: x.name, reason: r.error }); });
        refreshRun();
      }
    }
    stage('create', batches ? 'done' : 'skip', batches ? `${R.saved} saved.` : 'Nothing new to save.'); refreshRun();

    if (toReplace.length) {
      stage('update', 'active'); refreshRun();
      if (DEMO) { for (const x of toReplace) { await sleep(250); R.replaced++; refreshRun(); } }
      else {
        const res = await API.batchUpdate(token, toReplace.map(x => ({ existing: S.existing[x.phone], contact: contactFrom(x.row, x.name) })), group);
        res.forEach((r, i) => { const x = toReplace[i]; if (r.ok) R.replaced++; else R.failed.push({ src: x.row.src, rowId: x.row.id, name: x.name, reason: r.error }); });
      }
      stage('update', 'done', `${R.replaced} replaced.`);
    } else stage('update', 'skip', R.skipped ? `${R.skipped} kept as they were.` : 'Nothing to replace.');
    refreshRun();

    stage('verify', 'active'); refreshRun(); await sleep(DEMO ? 500 : 0);
    stage('verify', 'done', 'All done.'); refreshRun();
    await sleep(600);
    S.result = { saved: R.saved, replaced: R.replaced, skipped: R.skipped, failed: R.failed, created: R.created, label: R.label, email: DEMO ? '' : API.currentEmail() };
    refreshRun();
    if (wantCSV) downloadCSV();
  } catch (err) {
    R.error = (err && err.message) || 'Something went wrong while saving.'; refreshRun();
  }
}

/* ============ modals ============ */
function modal(html, wide) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-back"><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
  const first = root.querySelector('button, input, select'); if (first) first.focus();
  return root;
}
const closeModal = () => { $('#modal-root').innerHTML = ''; };
function askEach(x, i, n) {
  return new Promise(resolve => {
    const root = modal(`<p class="eyebrow">Match ${i + 1} of ${n}</p><h2>This number is already saved</h2><p class="num">${esc(prettyPhone(x.phone))}</p>
      <div class="compare"><div><span class="eyebrow">In your contacts</span><b>${esc(existingName(x.phone))}</b></div><div class="new"><span class="eyebrow">From this list</span><b>${esc(x.name)}</b></div></div>
      ${n - i - 1 ? `<label class="opt"><input type="checkbox" id="m-rest"><span>Do the same for the other ${n - i - 1}</span></label>` : ''}
      <div class="modal-actions"><button type="button" class="btn" data-m="skip">Skip</button><button type="button" class="btn primary" data-m="replace">Replace</button></div>`);
    root.addEventListener('click', function h(e) {
      const b = e.target.closest('[data-m]'); if (!b) return;
      const rest = !!($('#m-rest') && $('#m-rest').checked);
      root.removeEventListener('click', h); closeModal(); resolve({ choice: b.dataset.m, rest });
    });
  });
}
function askOnce(conflicts) {
  return new Promise(resolve => {
    const dec = {}; conflicts.forEach(x => (dec[x.row.id] = 'skip'));
    const body = () => `<h2>${plural(conflicts.length, 'number')} already saved</h2>
      <p class="muted">Choose what to do with each before we start.</p>
      <div style="display:flex;gap:8px"><button type="button" class="btn sm" data-all="skip">Skip all</button><button type="button" class="btn sm" data-all="replace">Replace all</button></div>
      <div class="table-wrap"><table class="t"><thead><tr><th>Phone</th><th>In your contacts</th><th>From this list</th><th>Action</th></tr></thead><tbody>
      ${conflicts.map(x => `<tr><td class="num" style="white-space:nowrap">${esc(prettyPhone(x.phone))}</td><td>${esc(existingName(x.phone))}</td><td><b>${esc(x.name)}</b></td>
        <td><div class="seg"><button type="button" data-one="${x.row.id}" data-v="skip" aria-pressed="${dec[x.row.id] === 'skip'}">Skip</button><button type="button" data-one="${x.row.id}" data-v="replace" aria-pressed="${dec[x.row.id] === 'replace'}">Replace</button></div></td></tr>`).join('')}
      </tbody></table></div>
      <div class="modal-actions"><button type="button" class="btn ghost" data-m="cancel">Cancel</button><button type="button" class="btn primary" data-m="go">Save contacts</button></div>`;
    const root = modal(body(), true);
    root.addEventListener('click', function h(e) {
      const all = e.target.closest('[data-all]'), one = e.target.closest('[data-one]'), m = e.target.closest('[data-m]');
      if (all) { conflicts.forEach(x => (dec[x.row.id] = all.dataset.all)); root.querySelector('.modal').innerHTML = body(); }
      else if (one) { dec[one.dataset.one] = one.dataset.v; root.querySelector('.modal').innerHTML = body(); }
      else if (m) { root.removeEventListener('click', h); closeModal(); resolve(m.dataset.m === 'go' ? dec : null); }
    });
  });
}
function infoModal(kind) {
  const html = kind === 'privacy'
    ? `<h2>Privacy</h2>
      <p>Your spreadsheet is read inside this browser tab. It is never uploaded to ContactSync and we don't keep a copy.</p>
      <p>When you save, only the contacts you selected go straight from your browser to your own Google account. We ask Google for one permission: to manage your contacts. It ends when you close the tab.</p>
      <p>The CSV download is created in your browser too.</p>
      <div class="modal-actions"><button type="button" class="btn primary" data-close>Got it</button></div>`
    : `<h2>How it works</h2>
      <ol class="help-steps">
        <li><span><b>Upload spreadsheet</b><p>An Excel or CSV file, or a Google Sheet link, with one row per person. We tidy phone numbers and names for you.</p></span></li>
        <li><span><b>Choose format for saving</b><p>Pick how each name should read, for example "EVENT ABC • Company A", and which other details to add.</p></span></li>
        <li><span><b>Save to contacts</b><p>Check the list, then save everyone to Google Contacts. They sync to your Android phone within a few minutes.</p></span></li>
      </ol>
      <div class="modal-actions"><button type="button" class="btn primary" data-close>Close</button></div>`;
  const root = modal(html);
  root.addEventListener('click', function h(e) { if (e.target.closest('[data-close]') || e.target.classList.contains('modal-back')) { root.removeEventListener('click', h); closeModal(); } });
}
function confirmModal(title, text, ok) {
  return new Promise(resolve => {
    const root = modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="modal-actions"><button type="button" class="btn ghost" data-m="0">Cancel</button><button type="button" class="btn primary" data-m="1">${esc(ok)}</button></div>`);
    root.addEventListener('click', function h(e) { const b = e.target.closest('[data-m]'); if (!b) return; root.removeEventListener('click', h); closeModal(); resolve(b.dataset.m === '1'); });
  });
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('[data-close]')) closeModal(); });
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }

/* ============ partial refresh while typing ============ */
function refreshLive() {
  const o = $('#opts'); if (o) o.innerHTML = optionRows();
  $$('.sample-slot').forEach(n => { n.innerHTML = sampleCard(); });
  const ep = $('#editor-preview'); if (ep) ep.textContent = buildName(sampleRow());
  const s = $('#sec-save'); if (s && !S.run && !S.result) { const f = document.activeElement; s.outerHTML = saveSection(); if (f && f.id && $('#' + f.id)) $('#' + f.id).focus(); }
}

/* ============ events ============ */
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, i = Number(el.dataset.i), v = el.dataset.v;
  switch (a) {
    case 'home': e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); break;
    case 'help': infoModal('help'); break;
    case 'privacy': infoModal('privacy'); break;
    case 'itab': S.importTab = v; if (v !== 'paste') S.ocrNote = ''; render(); break;
    case 'sample': loadRows(SAMPLE.map(r => r.slice()), { kind: 'sample', name: 'Example guest list' }); render(); break;
    case 'template': downloadTemplate(); break;
    case 'sheet': { const u = $('#sheet-url'); if (u) importSheetLink(u.value); break; }
    case 'sheetsignin': importPrivateSheet(); break;
    case 'paste': importPasted(); break;
    case 'switchacct': API.signOut(); refreshRun(); toast('Signed out. You can pick an account when you save.'); break;
    case 'preset': applyPreset(v); S.editing = false; render(); break;
    case 'editpreset': applyPreset(v); S.preset = null; S.editing = true; render(); break;
    case 'custom': case 'editcustom': S.preset = null; S.editing = true; render(); break;
    case 'donecustom': {
      S.editing = false;
      const match = presetDefs().find(p => p.comps.join() === S.comps.join());
      S.preset = match ? match.id : null;
      if (!S.comps.length) applyPreset('p1');
      render(); break;
    }
    case 'cmove': { const j = i + Number(el.dataset.d); [S.comps[i], S.comps[j]] = [S.comps[j], S.comps[i]]; render(); break; }
    case 'cdel': S.comps.splice(i, 1); render(); break;
    case 'ctoggle': S.comps = S.comps.includes(v) ? S.comps.filter(x => x !== v) : S.comps.concat(v); render(); break;
    case 'tag': S.tags.has(v) ? S.tags.delete(v) : S.tags.add(v); render(); break;
    case 'addopen': S.addOpen = true; S.addMode = unusedCols().length ? 'col' : 'static'; render(); { const f = $('#add-col') || $('#add-key'); if (f) f.focus(); } break;
    case 'addclose': S.addOpen = false; render(); break;
    case 'addmode': S.addMode = v; render(); { const f = $('#add-col') || $('#add-key'); if (f) f.focus(); } break;
    case 'addcol': { const sel = $('#add-col'); if (sel && sel.value) { S.extraCols.add(sel.value); S.tags.add(sel.value); S.addOpen = false; render(); toast(`Added ${col(sel.value).display}`); } break; }
    case 'addstatic': {
      const k = ($('#add-key') || {}).value || '', val = ($('#add-val') || {}).value || '';
      if (!k.trim() || !val.trim()) { toast('Add both a detail name and a value'); break; }
      S.fixed.push({ key: k.trim(), value: val.trim() }); S.addOpen = false; render(); break;
    }
    case 'delfixed': S.fixed.splice(i, 1); render(); break;
    case 'rfilter': S.reviewFilter = v; S.reviewLimit = 10; refreshRun(); break;
    case 'rmore': S.reviewLimit = 1e9; refreshRun(); break;
    case 'rless': S.reviewLimit = 10; refreshRun(); { const sv = $('#sec-save'); if (sv) sv.scrollIntoView({ block: 'start' }); } break;
    case 'rall': {
      const q = S.reviewQuery.trim().toLowerCase();
      reviewRows().filter(x => (S.reviewFilter === 'all' || x.status === S.reviewFilter) && (!q || x.name.toLowerCase().includes(q)) && x.status !== 'bad').forEach(x => (S.incl[x.row.id] = v === '1'));
      render(); break;
    }
    case 'save': {
      if (!DEMO && S.source && S.source.kind === 'sample') {
        if (!(await confirmModal('Save the example list?', 'These are made-up contacts with dummy 9-digit numbers, for trying the tool. Saving them adds them to your real Google account. Upload your own list instead, or continue to test with them and delete the batch afterwards.', 'Save the examples'))) break;
      }
      S.run = null; startSave(); break;
    }
    case 'retry': { const ids = S.result.failed.map(f => f.rowId); S.result = null; startSave(ids); break; }
    case 'csv': downloadCSV(); break;
    case 'vcf': downloadVCF(); break;
    case 'newlist': S.result = null; S.run = null; S.source = null; S.raw = []; S.rows = []; S.cols = []; S.ccAsk = null; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); break;
    case 'undo': {
      const R = S.result;
      if (!(await confirmModal('Delete this batch?', `This removes the ${plural(R.created.length, 'contact')} created just now. It can't be undone.`, 'Delete contacts'))) break;
      try {
        if (!DEMO) { const token = await API.signIn(CFG.GOOGLE_CLIENT_ID); await API.batchDelete(token, R.created); }
        toast(`Deleted ${plural(R.created.length, 'contact')}${DEMO ? ' (demo)' : ''}`);
        R.saved = 0; R.created = []; refreshRun();
      } catch (err) { toast('Could not delete: ' + err.message); }
      break;
    }
  }
});
document.addEventListener('input', e => {
  const el = e.target; const k = el.dataset.in; if (!k) return;
  const i = Number(el.dataset.i);
  switch (k) {
    case 'wstart': S.words.start = el.value; refreshLive(); break;
    case 'paste': S.pasteText = el.value; break;
    case 'label': S.label = el.value; { const li = $$('.sumlist li'); const last = li[li.length - 1]; if (last) last.querySelector('b').textContent = el.value.trim() || 'None'; } break;
    case 'wend': S.words.end = el.value; refreshLive(); break;
    case 'fkey': S.fixed[i].key = el.value; refreshLive(); break;
    case 'fval': S.fixed[i].value = el.value; refreshLive(); break;
    case 'rq': { S.reviewQuery = el.value; S.reviewLimit = 10; refreshRun(); const q = $('#rq'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } break; }
    case 'rname': S.nameEdit[el.dataset.id] = el.value; el.classList.add('edited'); break;
  }
});
document.addEventListener('focusout', e => { const t = e.target; if (t.dataset && t.dataset.in === 'rname' && !t.value.trim()) delete S.nameEdit[t.dataset.id]; });
document.addEventListener('change', e => {
  const el = e.target; const k = el.dataset.ch;
  if (el.id === 'file-in') { handleFile(el.files[0]); return; }
  if (!k) return;
  switch (k) {
    case 'sheet': { const src = S.source; const s = src.sheets.find(x => x.name === el.value); if (s) loadRows(s.rows, { kind: src.kind, name: src.name, sheets: src.sheets, sheet: s.name }); render(); break; }
    case 'cc': S.ccPicked = el.value; { const comps = S.comps.slice(), tags = new Set(S.tags); analyse(); S.comps = comps; S.tags = tags; } render(); break;
    case 'incl': S.incl[el.dataset.id] = el.checked; refreshRun(); break;
    case 'dupmode': S.dup.mode = el.value; refreshRun(); break;
    case 'dupask': S.dup.ask = el.value; refreshRun(); break;
    case 'alsocsv': S.alsoCSV = el.checked; break;
  }
});

/* the floating save bar hides while the main Save button is on screen */
let stickyObs;
function watchSticky() {
  if (stickyObs) stickyObs.disconnect();
  const bar = $('#sticky-save'), btn = $('#save-main');
  if (!bar || !btn || !('IntersectionObserver' in window)) return;
  stickyObs = new IntersectionObserver(es => es.forEach(e => bar.classList.toggle('is-hidden', e.isIntersecting)));
  stickyObs.observe(btn);
}
/* drag & drop: file drop zone and component re-ordering */
function afterRender() {
  watchSticky();
  const drop = $('#drop');
  if (drop) {
    ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('is-over'); }));
    drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) handleFile(f); });
  }
  const box = $('#order');
  if (box) {
    let from = null;
    box.addEventListener('dragstart', e => { const r = e.target.closest('.comp'); if (!r) return; from = Number(r.dataset.i); r.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', String(from)); } catch (er) { /* ignore */ } });
    box.addEventListener('dragover', e => { const r = e.target.closest('.comp'); if (from == null || !r) return; e.preventDefault(); $$('.comp', box).forEach(n => n.classList.remove('drop-before')); r.classList.add('drop-before'); });
    box.addEventListener('drop', e => { const r = e.target.closest('.comp'); if (from == null || !r) return; e.preventDefault(); const to = Number(r.dataset.i); const [m] = S.comps.splice(from, 1); S.comps.splice(to > from ? to - 1 : to, 0, m); from = null; render(); });
    box.addEventListener('dragend', () => { from = null; $$('.comp', box).forEach(n => n.classList.remove('dragging', 'drop-before')); });
  }
}

/* ============ boot ============ */
if (DEMO) loadRows(SAMPLE.map(r => r.slice()), { kind: 'sample', name: 'Example guest list' });
render();
})();

