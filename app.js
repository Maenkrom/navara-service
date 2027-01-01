/* Navara Σέρβις · οθόνες, αποθήκευση, συγχρονισμός */
(function () {
'use strict';
const VERSION = '1.1.2', C = self.Core, K = self.Catalog, KD = 'navara.docs', KV = 'navara.dev', KP = 'navara.pre', N = self.NavaraApp; // N: γέφυρα μόνο μέσα στο APK
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const fd = d => C.isDate(d) ? d.split('-').reverse().join('/') : '';
const fn = n => Math.round(n).toLocaleString('el-GR', { useGrouping: 'always' });
const km = n => `<span class="num">${fn(n)} χλμ</span>`;
const eur = (n, c) => Number(n).toLocaleString('el-GR', { minimumFractionDigits: c ? 2 : 0, maximumFractionDigits: c ? 2 : 0, useGrouping: 'always' }) + ' €';
const range = (a, b) => { const r = x => Math.round(x / 5) * 5; return r(a) === r(b) ? 'περίπου ' + eur(r(a)) : `${eur(r(a))} έως ${eur(r(b))}`; };
const parse = s => { s = String(s || '').trim().replace(/\s|€/g, ''); if (!s) return null; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN; };
const uid = p => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const plural = (n, a, b) => n === 1 ? a : b;
const ST = { over: 'Εκπρόθεσμο', soon: 'Πλησιάζει', ok: 'Εντάξει', confirm: 'Προς επιβεβαίωση', unknown: 'Άγνωστο', cond: 'Κατά την κατάσταση' };
const SRC = { off: 'πίνακας Nissan', severe: 'δύσκολες συνθήκες', est: 'εκτίμηση', own: 'δική σου ρύθμιση' };
const I = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const ICON = { home: I('<path d="M4 15a8 8 0 1 1 16 0"/><path d="M12 15l4-5M4 19h16"/>'), plan: I('<path d="M14.5 6.5a4 4 0 0 0-5.3 5L4 16.700l3.300 3.300 5.200-5.200a4 4 0 0 0 5-5.300l-2.500 2.500-2.700-.300-.300-2.700z"/>'), hist: I('<path d="M6 3h9l4 4v14H6zM9 11h7M9 15h7"/>'), parts: I('<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>'), car: I('<path d="M3 16v-4h7l2-5h4l2 5 3 1v3M3 16h2M9 16h6M19 16h2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>'), gear: I('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>'), x: I('<path d="M6 6l12 12M18 6L6 18"/>') };

/* ---------- αποθήκευση ---------- */
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
let docs = load(KD, {}), dev = load(KV, {}), tab = 'home', zone = '', busy = false, again = false, timer = 0, upd = null, upgrading = false;
function persist() {
  const o = load(KD, {}); C.merge(o, Object.values(docs)); docs = o; // κρατά και ό,τι γράφτηκε από άλλη καρτέλα
  try { localStorage.setItem(KD, JSON.stringify(docs)); return true; } catch (e) { toast('Δεν αποθηκεύτηκε: ο χώρος του browser είναι γεμάτος ή κλειδωμένος.'); return false; }
}
const saveDev = () => { try { localStorage.setItem(KV, JSON.stringify(dev)); } catch (e) {} };
function put(list) {
  for (const d of [].concat(list)) { const old = docs[d.id]; docs[d.id] = Object.assign({}, d, { u: Math.max(Date.now(), old ? old.u + 1 : 0) }); }
  const ok = persist(); dev.dirty = true; saveDev(); render(); clearTimeout(timer); timer = setTimeout(sync, 2500); return ok;
}
const del = id => put({ id, t: docs[id].t, del: 1 });
const linked = () => !!(dev.url && dev.key);
const empty = () => !Object.values(docs).some(d => !d.del);

/* ---------- ανταλλακτικά: κατάλογος + δικά σου + ό,τι έχει τιμή μέσα σε σέρβις ---------- */
function allParts() {
  const m = {}, ov = {};
  for (const d of C.live(docs, 'part')) ov[d.id] = d;
  for (const p of K.parts) m[p.id] = p;
  for (const r of C.live(docs, 'rec')) for (const p of r.parts || []) {
    if (!p.item || !p.slot || !p.code || C.num(p.price) === null) continue;
    const id = 'rp-' + p.item + '-' + p.code.replace(/\W/g, '').toUpperCase();
    if (!m[id] || m[id].date <= r.date) m[id] = Object.assign({ qty: 1 }, p, { id, src: 'inv', date: r.date });
  }
  for (const id in ov) m[id] = Object.assign({}, m[id] || {}, ov[id]);
  const list = Object.values(m).filter(p => p.item && !p.del), best = {};
  // ίδιος κωδικός στην ίδια θέση: μένει η νεότερη τιμή
  for (const p of list) { const k = p.item + '|' + p.slot + '|' + String(p.code || p.id).replace(/\W/g, '').toUpperCase(); if (!best[k] || (p.date || '') > (best[k].date || '')) best[k] = Object.assign({}, p, { fav: p.fav || (best[k] && best[k].fav) }); }
  return Object.values(best);
}
const slots = () => { const s = {}; for (const p of allParts()) s[p.item + '/' + p.slot] = p.name; return s; };
const plan = () => C.plan(K, docs, today());
const rateH = () => C.num(C.settings(docs).labor) || K.defaultRate;
const itemName = id => { const i = C.items(K, docs).find(x => x.id === id); return i ? i.name : id; };

/* ---------- οθόνες ---------- */
const tag = s => `<span class="tag s-${s}">${ST[s]}</span>`;
const head = t => `<header class="dash"><div><div class="row between"><h1>${t}</h1><button class="icon" data-a="tab" data-x="set" aria-label="Ρυθμίσεις">${ICON.gear}</button></div></div></header>`;
function why(d) {
  if (d.it.fixed) return d.date ? (d.left < 0 ? 'Έληξε ' : 'Λήγει ') + fd(d.date) : 'Δεν έχει καταχωριστεί ημερομηνία';
  if (d.status === 'unknown') return 'Δεν υπάρχει καταχώριση για το πότε έγινε';
  const l = `${d.confirm ? 'Τελευταία γνωστή' : 'Τελευταία'} ${fd(d.last.date)}${d.last.km !== null ? ', ' + (d.last.kmGuess ? 'περίπου ' : '') + km(d.last.km) : ''}`;
  if (d.confirm) return l + (d.status === 'over' ? '<br>Έληξε το επόμενο σέρβις που έγραψε το συνεργείο' : '<br>Μπορεί να έγινε στο τελευταίο σέρβις, ρώτησε το συνεργείο');
  if (!d.date) return l;
  const a = []; if (d.dateMo) a.push('έως ' + fd(d.dateMo)); if (d.kmDue) a.push('στα ' + km(d.kmDue));
  return l + (d.status === 'over' ? '<br>Έπρεπε ' : '<br>Επόμενη ') + a.join(' ή ');
}
const row = d => `<li><button class="item s-${d.status}" data-a="item" data-x="${esc(d.it.id)}"><strong>${esc(d.it.name)}</strong>${tag(d.status)}<span class="mute small" style="grid-column:1/-1">${why(d)}</span>${d.confirm || d.status === 'unknown' || d.status === 'cond' ? '' : `<span class="bar"><i style="width:${Math.round(Math.max(0, Math.min(1, d.pct)) * 100)}%"></i></span>`}</button></li>`;
const list = a => `<ul class="list">${a.map(row).join('')}</ul>`;

function odometer(n) { return `<div class="odo" role="img" aria-label="${n === null ? 'Χωρίς ένδειξη' : fn(n) + ' χιλιόμετρα'}">${String(n === null ? 0 : n).padStart(6, '0').split('').map(c => `<span class="w" data-d="${c}"><span>${'0123456789'.split('').map(i => `<i>${i}</i>`).join('')}</span></span>`).join('')}<span class="u">χλμ</span></div>`; }
function truck(p) {
  const at = { engine: [516, 118], front: [480, 184], cabin: [352, 82], drive: [312, 168], rear: [140, 184], papers: [62, 128] }, ord = ['over', 'soon', 'confirm', 'unknown', 'ok', 'cond'];
  const spots = Object.keys(at).map(z => {
    const a = p.all.filter(d => d.it.zone === z); if (!a.length) return '';
    const s = ord.find(o => a.some(d => d.status === o)), n = a.filter(d => ['over', 'soon', 'confirm', 'unknown'].includes(d.status)).length, [x, y] = at[z];
    return `<g class="spot s-${s}" data-a="zone" data-x="${z}" tabindex="0" role="button" aria-label="${K.zones[z]}: ${n ? n + ' για έλεγχο' : 'εντάξει'}"><circle cx="${x}" cy="${y}" r="42" style="fill:transparent;stroke:none"/><circle cx="${x}" cy="${y}" r="24" style="fill:var(--d)"/><text x="${x}" y="${y + 9}" style="font-size:25px">${n || '✓'}</text></g>`;
  }).join('');
  return `<svg class="truck" viewBox="10 36 590 196" aria-label="Σημεία ελέγχου στο όχημα" role="group"><path class="body" d="M28 178V110L246 106 262 60Q266 48 280 48H374Q388 48 397 58L438 106 552 115Q582 119 588 142L592 178H530A50 50 0 0 0 430 178H190A50 50 0 0 0 90 178Z"/><path class="lo" d="M28 178V158H92L90 178ZM190 178 187 162H433L430 178ZM530 178 527 160H591L592 178Z"/><path class="glass" d="M276 62H318V102H262ZM327 62H374Q380 62 386 69L415 102H327ZM572 124 586 140 560 136Z"/><path class="ln" d="M322 60V160M258 104V160M422 108V150M30 124H246M290 118H306M384 118H400"/><circle class="tyre" cx="140" cy="184" r="41"/><circle class="rim" cx="140" cy="184" r="27"/><circle class="tyre" cx="480" cy="184" r="41"/><circle class="rim" cx="480" cy="184" r="27"/>${spots}</svg>`;
}
function syncTag() {
  if (!linked()) return '<span class="tag s-cond">Μόνο σε αυτή τη συσκευή</span>';
  if (busy) return '<span class="tag s-cond">Συγχρονισμός…</span>';
  if (dev.err) return '<span class="tag s-over">Δεν συγχρονίστηκε</span>';
  return dev.dirty ? '<span class="tag s-soon">Περιμένει συγχρονισμό</span>' : '<span class="tag s-ok">Στο Drive</span>';
}
const markText = m => [m.mo && m.mo.split('-').reverse().join('/'), m.km && fn(m.km) + ' χλμ'].filter(Boolean).join(' ή ');
function visitCost(p) { return p.visit ? C.cost(p.visit.items.map(d => d.it), allParts(), rateH()) : null; }
function vHome() {
  const p = plan(), v = p.visit, c = visitCost(p), n = v && C.days(today(), v.when), wc = p.wear.filter(d => d.status === 'over');
  const wcost = wc.length ? C.cost(wc.map(d => d.it), allParts(), rateH()) : null;
  return `<header class="dash"><div><div class="row between"><h1>Navara Σέρβις</h1><div class="row">${syncTag()}<button class="icon" data-a="tab" data-x="set" aria-label="Ρυθμίσεις">${ICON.gear}</button></div></div>
  <div class="top"><div class="stack" style="gap:4px">${odometer(p.last ? p.last.km : null)}<p class="mute small">${p.last ? `Ένδειξη ${fd(p.last.date)}${p.rate ? `, περίπου ${fn(p.rate.v)} χλμ τον μήνα` : ''}` : 'Δεν υπάρχει ένδειξη ακόμη'}</p></div><button class="btn p" data-a="odo">Βάλε χιλιόμετρα</button></div>${truck(p)}</div></header>
  <main>${banner()}<div class="cols"><div class="stack" style="gap:20px"><section class="card"><h2>Επόμενο σέρβις</h2>${v ? `<p class="big ${v.over ? 'err' : ''}">${v.mark ? (v.over ? 'Εκπρόθεσμο: ' : '') + markText(v.mark) : v.over ? `Εκπρόθεσμο από ${fd(v.first)}` : `${fd(v.when)}, σε ${n} ${plural(n, 'ημέρα', 'ημέρες')}`}</p>${v.mark ? `<p class="mute">Όπως το έγραψε το συνεργείο${v.mark.mo && v.mark.km ? ', όποιο έρθει πρώτο' : ''}.${!v.over && v.mark.mo && v.mark.km ? v.mark.first === 'mo' ? ' Με τον ρυθμό σου έρχεται πρώτα η ημερομηνία.' : ` Με τον ρυθμό σου έρχονται πρώτα τα χιλιόμετρα, γύρω στις ${fd(v.when)}.` : ''}</p>` : v.over ? '' : `<p class="mute">Περίπου στα ${fn(v.km)} χλμ</p>`}
  ${list(v.items)}<div class="note"${v.items.length ? '' : ' hidden'}><div class="row between"><strong>${v.items.some(d => d.confirm) ? 'Κόστος αν χρειαστούν όλα' : 'Εκτιμώμενο κόστος'}</strong><strong class="num">${range(c.lo, c.hi)}</strong></div>${c.missing.length ? `<p class="small">Χωρίς τιμή ανταλλακτικού: ${c.missing.map(esc).join(', ')}.</p>` : ''}</div>
  <div class="row"><button class="btn p" data-a="rec">Έγινε, καταχώρισέ το</button><button class="btn" data-a="cost">Ανάλυση και λίστα</button><button class="btn" data-a="cal">Υπενθύμιση</button><button class="btn" data-a="mark">Τι έγραψε το συνεργείο</button></div>` : '<p class="mute">Βάλε ένα σέρβις στο ιστορικό για να υπολογιστεί το επόμενο.</p><div class="row"><button class="btn p" data-a="rec">Νέο σέρβις</button><button class="btn" data-a="mark">Τι έγραψε το συνεργείο</button></div>'}</section></div>
  <div class="stack" style="gap:20px">${p.unknown.length ? `<section class="card"><h2>Δεν ξέρουμε πότε έγιναν</h2><p class="mute small">Ζήτησε έλεγχο στο ίδιο σέρβις ή βάλε την ημερομηνία αν τη βρεις.</p>${list(p.unknown)}</section>` : ''}
  ${p.wear.length ? `<section class="card"><h2>Φθορά, για έλεγχο</h2>${list(p.wear)}${wcost && wcost.hi ? `<p class="small mute">Αν χρειαστούν όλα τα εκπρόθεσμα: ${range(wcost.lo, wcost.hi)}, χωριστά από το σέρβις${wcost.missing.length ? '. Χωρίς τιμή: ' + wcost.missing.map(esc).join(', ') : ''}.</p>` : ''}</section>` : ''}
  <section class="card"><h2>Έγγραφα και προθεσμίες</h2>${list(p.fixed)}</section></div></div></main>`;
}
function vPlan() {
  const p = plan(), a = zone ? p.all.filter(d => d.it.zone === zone) : p.all, hid = C.items(K, docs).filter(i => i.hidden);
  return head('Πρόγραμμα σέρβις') + `<main><div class="seg" role="group" aria-label="Σημείο">${[['', 'Όλα']].concat(Object.entries(K.zones)).map(([k, n]) => `<button data-a="zone" data-x="${k}" aria-pressed="${zone === k}">${n}</button>`).join('')}</div>
  ${Object.entries(K.groups).map(([g, n]) => { const l = a.filter(d => d.it.group === g); return l.length ? `<section class="card"><h2>${n}</h2>${list(l)}</section>` : ''; }).join('')}
  <div class="row"><button class="btn" data-a="newitem">Νέο αναλώσιμο</button>${hid.map(i => `<button class="btn" data-a="unhide" data-x="${esc(i.id)}">Επαναφορά: ${esc(i.name)}</button>`).join('')}</div>
  <section class="card"><h2>Έλεγχοι σε κάθε σέρβις</h2><ul class="small" style="margin:0;padding-left:20px">${K.checks.map(c => `<li>${c}</li>`).join('')}</ul><p class="small mute">Από τους πίνακες της Nissan, κάθε 12 μήνες.</p></section>${srcCard()}</main>`;
}
const srcCard = () => `<section class="card"><h2>Από πού είναι τα διαστήματα</h2><p class="small">${K.sourceNote}</p><ul class="small" style="margin:0;padding-left:20px">${Object.values(K.sources).map(s => `<li><a href="${s.url}" target="_blank" rel="noopener">${s.name}</a></li>`).join('')}</ul></section>`;
function vHist() {
  const a = C.live(docs, 'rec').concat(C.live(docs, 'odo')).sort((x, y) => (y.date || y.sort || '') < (x.date || x.sort || '') ? -1 : 1), by = {};
  for (const r of a) { const y = (r.date || r.sort || '').slice(0, 4) || 'Χωρίς ημερομηνία'; (by[y] = by[y] || []).push(r); }
  return head('Ιστορικό') + `<main><div class="row"><button class="btn p" data-a="rec">Νέο σέρβις</button><button class="btn" data-a="odo">Βάλε χιλιόμετρα</button><button class="btn" data-a="report">Αναφορά PDF</button></div>
  ${a.length ? Object.keys(by).sort((x, y) => x < y ? 1 : -1).map(y => { const t = by[y].reduce((s, r) => s + (C.num(r.cost) || 0), 0); return `<section class="card"><div class="row between"><h2>${y}</h2>${t ? `<span class="mute num">${eur(t, 1)}</span>` : ''}</div><ul class="list">${by[y].map(r => `<li><button class="item" data-a="${r.t === 'odo' ? 'odo' : 'show'}" data-x="${esc(r.id)}"><strong>${r.t === 'odo' ? 'Ένδειξη χιλιομέτρων' : esc((r.works || r.type || 'Σέρβις').split('\n')[0])}</strong><span class="num">${C.num(r.cost) !== null ? eur(r.cost, 1) : ''}</span><span class="mute small" style="grid-column:1/-1">${r.approx || !r.date ? esc(r.when || 'Άγνωστη ημερομηνία') : fd(r.date)}${C.num(r.km) !== null ? ', ' + km(r.km) : ''}${r.garage ? ', ' + esc(r.garage) : ''}</span>${r.src === 'Προφορική πληροφορία' ? '<span class="tag s-unknown" style="justify-self:start">Χωρίς παραστατικό</span>' : ''}</button></li>`).join('')}</ul></section>`; }).join('') : '<p class="mute">Δεν υπάρχουν καταχωρίσεις.</p>'}</main>`;
}
function partRow(p) {
  const s = p.src === 'inv' ? `Τιμολόγιο ${fd(p.date)}` : p.src === 'research' ? `Έρευνα ${fd(p.date)}` : `Δική σου τιμή${p.date ? ' ' + fd(p.date) : ''}`;
  return `<li style="padding:12px 0" class="stack"><div class="row between" style="align-items:flex-start;flex-wrap:nowrap"><div class="grow"><strong>${esc(p.name)}</strong>${p.brand ? ', ' + esc(p.brand) : ''}<br>${p.code ? `<span class="code">${esc(p.code)}</span>` : '<span class="mute small">Χωρίς κωδικό</span>'}</div><div class="r"><strong class="num">${C.num(p.price) !== null ? eur(p.price, 1) : 'Χωρίς τιμή'}</strong>${(C.num(p.qty) || 1) !== 1 ? `<br><span class="mute small num">× ${esc(p.qty)}</span>` : ''}</div></div>
  ${p.spec ? `<p class="small">${esc(p.spec)}</p>` : ''}<div class="row"><span class="tag ${p.src === 'inv' ? 's-ok' : p.src === 'research' ? 's-unknown' : 's-cond'}">${s}</span>${p.alt ? '<span class="tag s-soon">Εκτός κόστους</span>' : ''}${p.fav ? '<span class="tag s-ok">Προτίμηση</span>' : ''}</div>
  <div class="row">${p.code ? `<button class="btn" data-a="copy" data-x="${esc(p.code)}">Αντιγραφή κωδικού</button>` : ''}<button class="btn" data-a="fav" data-x="${esc(p.id)}">${p.fav ? 'Άρση προτίμησης' : 'Προτίμηση'}</button>${/^https:\/\//.test(p.url || '') ? `<a class="btn" href="${esc(p.url)}" target="_blank" rel="noopener">Κατάστημα</a>` : ''}<button class="btn" data-a="part" data-x="${esc(p.id)}">Επεξεργασία</button></div></li>`;
}
function vParts() {
  const ps = allParts(), its = C.items(K, docs).filter(i => !i.hidden && !i.fixed && !i.noparts);
  return head('Ανταλλακτικά και αναλώσιμα') + `<main><p class="small mute">Το κόστος κάθε σέρβις βγαίνει από εδώ. Με την προτίμηση μετρά μόνο το ανταλλακτικό που διάλεξες. Πριν αγοράσεις, επιβεβαίωσε τον κωδικό με το πλαίσιο.</p><div class="row"><button class="btn p" data-a="part">Νέο ανταλλακτικό</button></div>
  ${its.map(i => { const l = ps.filter(p => p.item === i.id).sort((a, b) => a.slot < b.slot ? -1 : a.slot > b.slot ? 1 : (a.src === 'inv' ? -1 : 1)); return `<section class="card"><details${l.length && ['oil', 'air', 'cabin', 'fuel'].includes(i.id) ? ' open' : ''}><summary><h2>${esc(i.name)}</h2></summary>${K.fluids[i.id] ? `<p class="note small">${K.fluids[i.id]}</p>` : ''}${l.length ? `<ul class="list">${l.map(partRow).join('')}</ul>` : '<p class="mute small">Δεν έχει καταχωριστεί ανταλλακτικό.</p>'}</details></section>`; }).join('')}</main>`;
}
function vCar() {
  const c = docs.car && !docs.car.del ? docs.car : {};
  return head('Χαρακτηριστικά') + `<main><section class="card"><div class="row between"><h2>Το αυτοκίνητό σου</h2><button class="btn" data-a="caredit">Επεξεργασία</button></div>${c.plate || c.vin ? `<table>${[['Πινακίδα', c.plate], ['Αριθμός πλαισίου', c.vin], ['Παλιές πινακίδες', c.oldPlates], ['Πρώτη άδεια', fd(c.first)], ['Αριθμός κινητήρα', c.engine]].filter(x => x[1]).map(x => `<tr><td class="mute">${x[0]}</td><td class="r num">${esc(x[1])}</td></tr>`).join('')}</table>` : '<p class="mute">Δεν έχουν καταχωριστεί πινακίδα και πλαίσιο.</p>'}${c.notes ? `<p class="small" style="white-space:pre-line">${esc(c.notes)}</p>` : ''}</section>
  <div class="cols">${K.specs.map(([t, r]) => `<section class="card"><h2>${t}</h2><table>${r.map(x => `<tr><td class="mute">${x[0]}</td><td class="r">${x[1]}<br><span class="mute small">${x[2]}</span></td></tr>`).join('')}</table></section>`).join('')}</div>${srcCard()}</main>`;
}
function vSet() {
  const s = C.settings(docs);
  return head('Ρυθμίσεις') + `<main>${banner()}<div class="cols"><div class="stack" style="gap:20px"><section class="card"><div class="row between"><h2>Google Drive</h2>${syncTag()}</div>${linked() ? `<p class="small">${dev.last ? 'Τελευταίος συγχρονισμός ' + new Date(dev.last).toLocaleString('el-GR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : 'Δεν έχει γίνει συγχρονισμός ακόμη'}. Κάθε αλλαγή ανεβαίνει μόνη της.</p>${dev.err ? `<p class="err small">${esc(dev.err)}</p>` : ''}<div class="row"><button class="btn p" data-a="sync">Συγχρονισμός τώρα</button><button class="btn" data-a="backups">Αντίγραφα</button><button class="btn" data-a="setup">Σύνδεση</button></div>` : `<p class="small">Χωρίς σύνδεση, τα δεδομένα μένουν μόνο σε αυτή τη συσκευή. Η ρύθμιση γίνεται μία φορά, από υπολογιστή.</p><div class="row"><button class="btn p" data-a="setup">Ρύθμιση</button><button class="btn" data-a="join">Έχω ήδη ρύθμιση</button></div>`}</section>
  <section class="card"><h2>Google Calendar</h2><p class="small">${linked() ? (s.cal ? `Οι υπενθυμίσεις ενημερώνονται μόνες τους, ${s.remindDays} ημέρες πριν.` : 'Μπορούν να μπαίνουν και να μετακινούνται μόνες τους όταν αλλάζουν τα χιλιόμετρα.') : 'Χωρίς σύνδεση Drive μπαίνουν μία μία, με το χέρι.'}</p>${dev.calErr ? `<p class="err small">${esc(dev.calErr)}</p>` : ''}<div class="row">${linked() ? `<button class="btn ${s.cal ? '' : 'p'}" data-a="caltoggle">${s.cal ? 'Απενεργοποίηση' : 'Ενεργοποίηση'}</button>` : ''}<button class="btn" data-a="cal">Τι θα μπει στο ημερολόγιο</button></div></section>
  <section class="card"><h2>Αναφορά</h2><p class="small">Πλήρες ιστορικό, επόμενο σέρβις και ανταλλακτικά σε PDF.</p><div class="row"><button class="btn p" data-a="report">Αναφορά PDF</button></div></section></div>
  <div class="stack" style="gap:20px"><section class="card"><h2>Υπολογισμός</h2><table>${[['Χλμ τον μήνα', s.kmMonth ? fn(s.kmMonth) + ', δική σου τιμή' : 'Αυτόματα από τις ενδείξεις'], ['Ώρα εργασίας με ΦΠΑ', eur(rateH(), 1) + (s.labor ? '' : ', εκτίμηση')], ['Υπενθύμιση', s.remindDays + ' ημέρες πριν'], ['Ενώνει σέρβις που απέχουν έως', s.bundleDays + ' ημέρες']].map(x => `<tr><td class="mute">${x[0]}</td><td class="r">${x[1]}</td></tr>`).join('')}</table><div class="row"><button class="btn" data-a="calc">Αλλαγή</button></div></section>
  <section class="card"><h2>Αρχείο δεδομένων</h2><p class="small">Ένα αρχείο με όλα όσα έχεις καταχωρίσει. Περιέχει πινακίδα και πλαίσιο, μην το δημοσιεύσεις.</p><div class="row"><button class="btn" data-a="export">Αποθήκευση αρχείου</button><button class="btn" data-a="import">Φόρτωση αρχείου</button></div></section>
  <section class="card"><h2>Έκδοση ${VERSION}</h2><p class="small">Η αναβάθμιση αλλάζει μόνο την εφαρμογή. Πριν από αυτήν κρατιέται αντίγραφο των δεδομένων.${N ? ' Μία φορά την εβδομάδα μπαίνει αντίγραφο και στις Λήψεις, φάκελος Navara.' : ''}</p><div class="row"><button class="btn" data-a="check">Έλεγχος για νέα έκδοση</button></div></section></div></div></main>`;
}
const banner = () => upd ? `<section class="card s-ok" style="background:var(--okbg)"><h2>Νέα έκδοση ${esc(upd.version)}</h2><ul class="small" style="margin:0;padding-left:20px">${(upd.changes || []).map(c => `<li>${esc(c)}</li>`).join('')}</ul>${needApk() ? '<p class="small">Αυτή η έκδοση χρειάζεται νέα εγκατάσταση. Θα ανοίξει το παράθυρο του Android, πάτα Ενημέρωση. Τα δεδομένα μένουν.</p>' : ''}<div><button class="btn p" data-a="upgrade">Αναβάθμιση</button></div></section>` : '';
const vFirst = () => `<header class="dash"><div><h1>Navara Σέρβις</h1></div></header><main><section class="card"><h2>Ξεκίνα με τα δεδομένα σου</h2><p>Φόρτωσε το αρχείο δεδομένων, ή σύνδεσε αυτή τη συσκευή αν η εφαρμογή τρέχει ήδη αλλού.</p><div class="row"><button class="btn p" data-a="import">Φόρτωση αρχείου</button><button class="btn" data-a="join">Σύνδεση με άλλη συσκευή</button><button class="btn" data-a="odo">Ξεκίνα από την αρχή</button></div></section></main>`;
const TABS = [['home', 'Αρχική'], ['plan', 'Σέρβις'], ['hist', 'Ιστορικό'], ['parts', 'Υλικά'], ['car', 'Όχημα']];
let odoWas = null;
function render() {
  const first = empty(), y = scrollY;
  $('#app').innerHTML = (first && tab !== 'set' ? vFirst() : { home: vHome, plan: vPlan, hist: vHist, parts: vParts, car: vCar, set: vSet }[tab]()) + (first ? '' : `<nav aria-label="Κύρια πλοήγηση">${TABS.map(([k, n]) => `<button data-a="tab" data-x="${k}"${tab === k ? ' aria-current="page"' : ''}>${ICON[k]}${n}</button>`).join('')}</nav>`);
  scrollTo(0, y);
  const w = $$('.odo .w'); if (w.length) { const now = w.map(x => x.dataset.d).join(''), set = s => w.forEach((x, i) => { x.firstChild.style.transform = `translateY(${-1.5 * Number(s[i] || 0)}em)`; }); if (odoWas && odoWas !== now) { set(odoWas); requestAnimationFrame(() => requestAnimationFrame(() => set(now))); } else set(now); odoWas = now; }
}

/* ---------- φύλλα ---------- */
const dlg = $('#sheet');
function sheet(title, html, form) { dlg.innerHTML = `<${form ? `form id="${form}" novalidate` : 'div class="in"'}><div class="sh"><h2 id="sheet-title">${title}</h2><button type="button" class="icon" data-a="close" aria-label="Κλείσιμο">${ICON.x}</button></div>${html}<p class="err" role="alert" hidden></p></${form ? 'form' : 'div'}>`; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
const close = () => dlg.open && dlg.close();
function fail(m, field) { const e = $('.err[role=alert]', dlg); e.textContent = m; e.hidden = false; const f = field && $(`[name="${field}"]`, dlg); if (f) f.focus(); else e.scrollIntoView({ block: 'nearest' }); return false; }
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 4500); }
const inp = (n, l, v, x) => `<label class="f">${l}<input name="${n}" value="${esc(v === null || v === undefined ? '' : v)}" ${x || ''}></label>`;
const nkm = v => C.num(v) === null ? '' : fn(v);
const nd = v => C.num(v) === null ? '' : String(v).replace('.', ',');

function sOdo(id) { const o = id ? docs[id] : null, l = plan().last; sheet(o ? 'Ένδειξη χιλιομέτρων' : 'Βάλε χιλιόμετρα', `${inp('km', 'Χιλιόμετρα στο κοντέρ', o ? nkm(o.km) : '', 'inputmode="numeric" autocomplete="off" autofocus')}${l && !o ? `<p class="mute small">Τελευταία ένδειξη ${fn(l.km)} χλμ, ${fd(l.date)}</p>` : ''}${inp('date', 'Ημερομηνία', o ? o.date : today(), `type="date" max="${today()}"`)}<input type="hidden" name="id" value="${esc(id || '')}"><div class="row"><button class="btn p">Αποθήκευση</button>${o ? `<button type="button" class="btn d" data-a="del" data-x="${esc(id)}">Διαγραφή</button>` : ''}</div>`, 'f-odo'); }
/* Χιλιόμετρα που δεν ταιριάζουν με τις διπλανές ενδείξεις: ζητά δεύτερο πάτημα */
function kmOdd(k, date, skip) { const r = C.readings(docs).filter(x => x.id !== skip), b = r.filter(x => x.date < date).pop(), a = r.find(x => x.date > date); if (b && k < b.km) return `Λιγότερα από την ένδειξη της ${fd(b.date)} (${fn(b.km)} χλμ).`; if (a && k > a.km) return `Περισσότερα από την ένδειξη της ${fd(a.date)} (${fn(a.km)} χλμ).`; if (b && k - b.km > 400 * Math.max(7, C.days(b.date, date))) return `Είναι ${fn(k - b.km)} χλμ πάνω από την ένδειξη της ${fd(b.date)}.`; return ''; }
function confirmOdd(f, k, date, skip) { const m = kmOdd(k, date, skip); if (!m || f.dataset.sure === k + date) return true; f.dataset.sure = k + date; fail(m + ' Αν είναι σωστό, πάτα ξανά Αποθήκευση.', 'km'); return false; }

const mo = m => (m || '').split('-').reverse().join('/');
const markInputs = m => `<div class="two">${inp('mmo', 'Μήνας και έτος, όπως 09/2027', mo(m.mo), 'inputmode="text" autocomplete="off"')}${inp('mkm', 'Χιλιόμετρα', nkm(m.km), 'inputmode="numeric" autocomplete="off"')}</div>`;
/* undefined: λάθος στη φόρμα, null: κενό */
function readMark(f) { const n = nums(f, [['mkm', 'Χιλιόμετρα']]), t = val(f, 'mmo'); if (!n) return; if (!t && n.mkm === null) return null; const x = t.match(/^(0?[1-9]|1[0-2])\s*[\/.-]\s*(20\d\d)$/); if (t && !x) { fail('Γράψε μήνα και έτος, για παράδειγμα 09/2027.', 'mmo'); return; } return { mo: x ? x[2] + '-' + x[1].padStart(2, '0') : '', km: n.mkm === null ? null : Math.round(n.mkm) }; }
function sMark() { const m = docs.mark && !docs.mark.del ? docs.mark : {}, on = C.mark(docs); sheet('Τι έγραψε το συνεργείο', `<p class="small">Το επόμενο σέρβις από το αυτοκόλλητο στην πόρτα ή από το τιμολόγιο. Καθορίζει το επόμενο σέρβις και τις υπενθυμίσεις, μέχρι να καταχωρίσεις νέα αλλαγή λαδιού.</p>${markInputs(on ? m : {})}${inp('mseen', 'Πότε το είδες', on ? m.seen : today(), `type="date" max="${today()}"`)}<p class="small mute">Το αυτοκόλλητο δεν λέει τι ακριβώς έγινε. Όσα έχουν παλιότερη καταχώριση μένουν «προς επιβεβαίωση» μέχρι να βάλεις το σέρβις στο ιστορικό.</p><div class="row"><button class="btn p">Αποθήκευση</button>${on ? '<button type="button" class="btn d" data-a="del" data-x="mark">Διαγραφή</button>' : ''}</div>`, 'f-mark'); }

const prow = p => { p = p || {}; const s = slots(), val = p.item && p.slot ? p.item + '/' + p.slot : ''; return `<fieldset class="note" data-prow style="border:0;margin:0"><div class="two">${inp('pn', 'Ονομασία', p.name)}${inp('pc', 'Κωδικός', p.code, 'autocapitalize="characters"')}</div><div class="two">${inp('pb', 'Μάρκα', p.brand)}${inp('ps', 'Χαρακτηριστικά', p.spec)}</div><div class="two">${inp('pq', 'Ποσότητα', nd(p.qty), 'inputmode="decimal"')}${inp('pp', 'Τιμή μονάδας με ΦΠΑ', nd(p.price), 'inputmode="decimal"')}</div><label class="f">Χρήση σε<select name="pu"><option value="">Δεν μπαίνει στο κόστος</option>${Object.entries(s).concat(val && !s[val] ? [[val, p.name]] : []).map(([k, n]) => `<option value="${esc(k)}"${k === val ? ' selected' : ''}>${esc(itemName(k.split('/')[0]) + ': ' + n)}</option>`).join('')}</select></label><div><button type="button" class="btn d" data-a="prowdel">Αφαίρεση</button></div></fieldset>`; };
function sRec(id) {
  const r = id ? docs[id] : null, p = plan(), pre = r ? r.items || [] : p.visit && (p.visit.over || C.days(today(), p.visit.when) <= 45) ? p.visit.items.map(d => d.it.id) : [], its = C.items(K, docs).filter(i => !i.hidden);
  sheet(r ? 'Επεξεργασία' : 'Νέο σέρβις', `<div class="two">${inp('date', 'Ημερομηνία', r ? r.date : today(), `type="date" max="${today()}"`)}${inp('km', 'Χιλιόμετρα', r ? nkm(r.km) : '', 'inputmode="numeric" autocomplete="off"')}</div>
  <div><h3>Τι έγινε</h3><p class="small mute">Ό,τι σημειώσεις μηδενίζει και μετρά από αυτή την ημερομηνία.</p>${Object.entries(K.groups).map(([g, n]) => `<p class="small mute" style="margin-top:8px">${n}</p><div class="two" style="gap:0 12px">${its.filter(i => i.group === g).map(i => `<label class="chk"><input type="checkbox" name="it" value="${esc(i.id)}"${pre.includes(i.id) ? ' checked' : ''}>${esc(i.name)}</label>`).join('')}</div>`).join('')}</div>
  <div class="two" id="exp"></div>${inp('garage', 'Συνεργείο', r ? r.garage : '', 'list="garages"')}<datalist id="garages">${[...new Set(C.live(docs, 'rec').map(x => x.garage).filter(Boolean))].map(g => `<option value="${esc(g)}">`).join('')}</datalist>
  <label class="f">Εργασίες<textarea name="works">${esc(r ? r.works : '')}</textarea></label><div class="two">${inp('cost', 'Σύνολο με ΦΠΑ', r ? nd(r.cost) : '', 'inputmode="decimal"')}${inp('docNo', 'Αριθμός παραστατικού', r ? r.docNo : '')}</div>
  <h3>Ανταλλακτικά</h3><div id="prows" class="stack">${(r ? r.parts || [] : []).map(prow).join('')}</div><div><button type="button" class="btn" data-a="prowadd">Προσθήκη ανταλλακτικού</button></div>
  ${r ? '' : `<div><h3>Επόμενο σέρβις κατά το συνεργείο</h3><p class="small mute">Προαιρετικό, αν το γράφει το αυτοκόλλητο ή το τιμολόγιο.</p>${markInputs({})}</div>`}
  <label class="f">Παρατηρήσεις<textarea name="notes">${esc(r ? r.notes : '')}</textarea></label><input type="hidden" name="id" value="${esc(id || '')}"><div class="row"><button class="btn p">Αποθήκευση</button>${r ? `<button type="button" class="btn d" data-a="del" data-x="${esc(id)}">Διαγραφή</button>` : ''}</div>`, 'f-rec');
  expiry();
}
function expiry() { const e = $('#exp'); if (!e) return; const was = Object.fromEntries($$('input', e).map(i => [i.name, i.value])), on = $$('[name=it]:checked', dlg).map(i => i.value); e.innerHTML = C.items(K, docs).filter(i => i.fixed && on.includes(i.id)).map(i => inp('ex-' + i.id, esc(i.name) + ': ισχύει έως', was['ex-' + i.id] || '', 'type="date"')).join(''); }
function sShow(id) {
  const r = docs[id]; if (!r) return;
  sheet(esc(r.type || 'Σέρβις'), `<table>${[['Ημερομηνία', r.approx || !r.date ? esc(r.when || 'Άγνωστη') : fd(r.date)], ['Χιλιόμετρα', C.num(r.km) !== null ? km(r.km) : 'Δεν αναφέρονται'], ['Συνεργείο', esc(r.garage)], ['Παραστατικό', esc(r.docNo || (r.src === 'Παραστατικό' ? '' : r.src))], ['Σύνολο', C.num(r.cost) !== null ? eur(r.cost, 1) : ''], ['Εγγύηση', esc(r.warranty)]].filter(x => x[1]).map(x => `<tr><td class="mute">${x[0]}</td><td class="r">${x[1]}</td></tr>`).join('')}</table>${r.works ? `<p style="white-space:pre-line">${esc(r.works)}</p>` : ''}${r.flag ? `<p class="note s-soon">${esc(r.flag)}</p>` : ''}
  ${(r.items || []).length ? `<div class="row">${r.items.map(i => `<span class="tag">${esc(itemName(i))}</span>`).join('')}</div>` : ''}${(r.parts || []).length ? `<div><h3>Ανταλλακτικά</h3><table>${r.parts.map(p => `<tr><td>${esc(p.name)}${p.brand ? ', ' + esc(p.brand) : ''}${p.code ? `<br><span class="code">${esc(p.code)}</span>` : ''}${p.spec ? `<br><span class="small mute">${esc(p.spec)}</span>` : ''}</td><td class="r num">${esc(nd(p.qty))}${C.num(p.price) !== null ? `<br>${eur(p.price, 1)}` : ''}</td></tr>`).join('')}</table></div>` : ''}${r.notes ? `<p class="small mute" style="white-space:pre-line">${esc(r.notes)}</p>` : ''}<div class="row"><button class="btn p" data-a="rec" data-x="${esc(id)}">Επεξεργασία</button></div>`);
}
function sItem(id) {
  const d = plan().all.find(x => x.it.id === id); if (!d) return; const i = d.it, o = i.own || {}, mode = o.mode || 'off', h = C.live(docs, 'rec').filter(r => (r.items || []).includes(id)).sort((a, b) => a.date < b.date ? 1 : -1);
  if (i.fixed) return sheet(esc(i.name), `<div class="row">${tag(d.status)}</div>${inp('date', 'Ισχύει έως', o.date, 'type="date"')}<input type="hidden" name="id" value="${esc(id)}"><div class="row"><button class="btn p">Αποθήκευση</button></div>`, 'f-fixed');
  const c = C.cost([i], allParts(), rateH()), off = [['Nissan Ελλάδα, εγχειρίδιο', i.gr], ['Nissan Ν. Ζηλανδίας', i.nz], ['Nissan Ν. Αφρικής', i.za], ['Εκτίμηση', i.est ? [i.est.km && fn(i.est.km) + ' χλμ', i.est.mo && i.est.mo + ' μήνες'].filter(Boolean).join(' ή ') : '']].filter(x => x[1]);
  sheet(esc(i.name), `<div class="row">${tag(d.status)}${d.iv && (d.iv.km || d.iv.mo) ? `<span class="tag">${[d.iv.km && fn(d.iv.km.v) + ' χλμ', d.iv.mo && d.iv.mo.v + ' μήνες'].filter(Boolean).join(' ή ')}, ${[...new Set([d.iv.km, d.iv.mo].filter(Boolean).map(x => SRC[x.src]))].join(' και ')}</span>` : ''}</div><p>${why(d)}</p>${d.last && d.last.note ? `<p class="note s-unknown small">${esc(d.last.note)}</p>` : ''}${d.last && d.last.oral ? '<p class="note s-unknown small">Από προφορική πληροφορία, χωρίς παραστατικό.</p>' : ''}${i.note ? `<p class="small">${i.note}</p>` : ''}
  ${off.length ? `<table>${off.map(x => `<tr><td class="mute">${x[0]}</td><td class="r">${x[1]}</td></tr>`).join('')}</table>` : ''}${K.fluids[id] ? `<p class="small"><strong>Προδιαγραφή:</strong> ${K.fluids[id]}</p>` : ''}
  ${i.custom ? inp('name', 'Ονομασία', i.name) : ''}<div class="stack"><h3>Κάθε πότε θέλεις να γίνεται</h3><div class="seg" id="mode" data-v="${mode}">${[['off', i.off ? 'Πίνακας Nissan' : 'Προεπιλογή'], i.sev && ['severe', 'Δύσκολες συνθήκες'], ['own', 'Δικό μου']].filter(Boolean).map(([k, n]) => `<button type="button" data-a="mode" data-x="${k}" aria-pressed="${mode === k}">${n}</button>`).join('')}</div><p class="small mute" id="modehint"></p><div class="two" id="ownf">${inp('km', 'Κάθε πόσα χλμ', nkm(o.km), 'inputmode="numeric"')}${inp('mo', 'Κάθε πόσους μήνες', nd(o.mo), 'inputmode="numeric"')}</div></div>
  <div class="two">${inp('h', 'Ώρες εργασίας' + (i.hsrc ? ', από τιμολόγιο' : ', εκτίμηση'), nd(C.num(o.h) !== null ? o.h : i.h), 'inputmode="decimal"')}<div><span class="small mute">Κόστος μόνο για αυτό</span><br><strong>${c.hi ? range(c.lo, c.hi) : 'Άγνωστο'}</strong>${c.missing.length ? '<br><span class="small mute">χωρίς το ανταλλακτικό</span>' : ''}</div></div>
  <input type="hidden" name="id" value="${esc(id)}"><div class="row"><button class="btn p">Αποθήκευση</button><button type="button" class="btn" data-a="did" data-x="${esc(id)}">Έγινε, καταχώρισέ το</button><button type="button" class="btn d" data-a="hide" data-x="${esc(id)}">${i.custom ? 'Διαγραφή' : 'Απόκρυψη'}</button></div>
  ${h.length ? `<div><h3>Πότε έγινε</h3><ul class="list">${h.map(r => `<li><button type="button" class="item" data-a="show" data-x="${esc(r.id)}"><span>${r.approx ? esc(r.when) : fd(r.date)}</span><span class="num">${C.num(r.km) !== null ? fn(r.km) + ' χλμ' : ''}</span></button></li>`).join('')}</ul></div>` : ''}`, 'f-item'); modeUi(i);
}
function modeUi(i) { const m = $('#mode', dlg).dataset.v; $('#ownf').hidden = m !== 'own'; $('#ownf').style.display = m === 'own' ? '' : 'none'; const t = x => x ? [x.km && fn(x.km) + ' χλμ', x.mo && x.mo + ' μήνες'].filter(Boolean).join(' ή ') : ''; $('#modehint').textContent = m === 'severe' ? t(i.sev) + '. Για σκόνη, χωματόδρομους, ρυμούλκηση ή πολλές μικρές διαδρομές.' : m === 'own' ? 'Συμπλήρωσε ένα ή και τα δύο. Μετρά όποιο έρθει πρώτο.' : t(Object.assign({}, i.est, i.off)) || 'Δεν ορίζεται διάστημα αλλαγής.'; }
function sPart(id) { const p = id ? allParts().find(x => x.id === id) : {}; if (!p) return; const its = C.items(K, docs).filter(i => !i.fixed), s = slots(); sheet(id ? 'Επεξεργασία ανταλλακτικού' : 'Νέο ανταλλακτικό', `<label class="f">Χρήση σε<select name="use"><optgroup label="Αντί για ανταλλακτικό που υπάρχει">${Object.entries(s).map(([k, n]) => `<option value="${esc(k)}"${p.item && k === p.item + '/' + p.slot ? ' selected' : ''}>${esc(itemName(k.split('/')[0]) + ': ' + n)}</option>`).join('')}</optgroup><optgroup label="Νέο είδος, προστίθεται στο κόστος">${its.map(i => `<option value="${esc(i.id)}/">${esc(i.name)}</option>`).join('')}</optgroup></select></label><div class="two">${inp('name', 'Ονομασία', p.name)}${inp('brand', 'Μάρκα', p.brand)}</div><div class="two">${inp('code', 'Κωδικός', p.code)}${inp('spec', 'Χαρακτηριστικά', p.spec)}</div><div class="two">${inp('price', 'Τιμή μονάδας με ΦΠΑ', nd(p.price), 'inputmode="decimal"')}${inp('qty', 'Ποσότητα ανά σέρβις', nd(p.qty || 1), 'inputmode="decimal"')}</div>${inp('url', 'Σύνδεσμος καταστήματος', p.url, 'inputmode="url"')}<label class="chk"><input type="checkbox" name="alt"${p.alt ? '' : ' checked'}>Μετρά στο κόστος</label><input type="hidden" name="id" value="${esc(id || '')}"><div class="row"><button class="btn p">Αποθήκευση</button>${id && docs[id] && !docs[id].ov ? `<button type="button" class="btn d" data-a="del" data-x="${esc(id)}">Διαγραφή</button>` : ''}</div>`, 'f-part'); }
function sCost() {
  const p = plan(), c = visitCost(p), ps = allParts(); if (!c) return;
  sheet('Ανάλυση και λίστα', `<table><tr><th class="mute small">Εργασία</th><th class="mute small r">Ανταλλακτικά</th><th class="mute small r">Ώρες</th></tr>${c.lines.map(l => `<tr><td>${esc(l.name)}</td><td class="r num">${l.missing && !l.hi ? 'χωρίς τιμή' : l.lo === l.hi ? eur(l.lo, 1) : eur(l.lo) + ' - ' + eur(l.hi)}</td><td class="r">${nd(l.h)}</td></tr>`).join('')}<tr><td><strong>Ανταλλακτικά</strong></td><td class="r" colspan="2">${eur(c.parts[0])} έως ${eur(c.parts[1])}</td></tr><tr><td><strong>Εργασία</strong></td><td class="r" colspan="2">${nd(Math.round(c.hours * 10) / 10)} ώρες × ${eur(rateH(), 1)} = ${eur(c.work)}</td></tr><tr><td><strong>Σύνολο</strong></td><td class="r" colspan="2"><strong>${range(c.lo, c.hi)}</strong></td></tr></table><p class="small mute">Η χαμηλή τιμή είναι με το φθηνότερο ανταλλακτικό που έχει καταχωριστεί, η υψηλή με το ακριβότερο. Ζήτησε προσφορά πριν κλείσεις ραντεβού.</p>
  <h3>Λίστα για αγορά</h3>${p.visit.items.map(d => { const l = ps.filter(x => x.item === d.it.id && !x.alt); return `<div><strong>${esc(d.it.name)}</strong>${K.fluids[d.it.id] ? `<p class="small mute">${K.fluids[d.it.id]}</p>` : ''}<ul class="small" style="margin:0;padding-left:20px">${l.map(x => `<li>${esc(x.name)}${x.brand ? ', ' + esc(x.brand) : ''} ${x.code ? `<span class="code">${esc(x.code)}</span>` : ''}${(C.num(x.qty) || 1) !== 1 ? ' × ' + esc(x.qty) : ''}</li>`).join('') || '<li>Χωρίς καταχωρισμένο ανταλλακτικό</li>'}</ul></div>`; }).join('')}<div class="row"><button class="btn p" data-a="copylist">Αντιγραφή λίστας</button></div>`);
}
function listText() { const p = plan(), ps = allParts(); return 'Nissan NP300 Navara D23, 2.3 dCi 120 kW (YS23DDT)\n' + p.visit.items.map(d => `\n${d.it.name}${K.fluids[d.it.id] ? '\n  Προδιαγραφή: ' + K.fluids[d.it.id] : ''}\n` + ps.filter(x => x.item === d.it.id && !x.alt).map(x => `  - ${x.name} ${x.brand || ''} ${x.code || ''}${(C.num(x.qty) || 1) !== 1 ? ' × ' + x.qty : ''}`.replace(/ +$/, '')).join('\n')).join('\n'); }

/* ---------- ημερολόγιο ---------- */
function events() {
  const p = plan(), t = today(), out = [], r = p.set.remindDays;
  if (p.visit) { const c = visitCost(p); out.push({ id: 'visit', date: p.visit.over ? C.addDays(t, 7) : p.visit.when, soft: p.visit.over, remind: r, title: p.visit.over ? 'Navara: εκπρόθεσμο σέρβις, κλείσε ραντεβού' : 'Navara: σέρβις', text: (p.visit.mark ? `Το συνεργείο έγραψε: ${markText(p.visit.mark)}.\n\n` : '') + (p.visit.items.length ? 'Περιλαμβάνει:\n' + p.visit.items.map(d => '- ' + d.it.name + (d.status === 'confirm' ? ' (ρώτησε αν έγινε στο προηγούμενο)' : '')).join('\n') : '') + (p.unknown.length ? '\n\nΆγνωστο πότε έγιναν, ζήτησε έλεγχο:\n' + p.unknown.map(d => '- ' + d.it.name).join('\n') : '') + `\n\nΕκτιμώμενο κόστος: ${range(c.lo, c.hi)}` }); }
  const inc = p.visit ? p.visit.items.map(d => d.it.id) : [], lim = C.addMonths(t, 12);
  for (const d of p.all) { if (d.it.fixed) { if (d.date && d.date >= t) out.push({ id: d.it.id, date: d.date, remind: Math.max(r, 28), title: 'Navara: λήγει ' + d.it.name, text: '' }); } else if (d.it.group === 'svc' && d.date && !inc.includes(d.it.id) && d.date <= lim) out.push({ id: d.it.id.replace(/[^\w-]/g, '_'), date: d.date, remind: r, title: 'Navara: ' + d.it.name, text: d.kmDue ? `Ή στα ${fn(d.kmDue)} χλμ, όποιο έρθει πρώτο.` : '' }); }
  return out.sort((a, b) => a.date < b.date ? -1 : 1);
}
const gcal = e => `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(e.title)}&dates=${e.date.replace(/-/g, '')}/${C.addDays(e.date, 1).replace(/-/g, '')}&details=${encodeURIComponent(e.text)}`;
function sCal() { const ev = events(), on = linked() && C.settings(docs).cal; sheet('Υπενθυμίσεις', `<p class="small">${on ? 'Μπαίνουν και ενημερώνονται μόνες τους στο Google Calendar.' : linked() ? 'Ενεργοποίησέ τες στις Ρυθμίσεις για να μπαίνουν μόνες τους, ή πρόσθεσέ τες μία μία.' : 'Άνοιξε καθεμία στο Google Calendar και πάτα Αποθήκευση. Με σύνδεση Drive μπαίνουν και ενημερώνονται μόνες τους.'}</p>${ev.length ? `<ul class="list">${ev.map(e => `<li style="padding:12px 0" class="stack"><div><strong>${esc(e.title)}</strong><br><span class="mute small">${fd(e.date)}</span></div>${on ? '' : `<div><a class="btn" href="${esc(gcal(e))}" target="_blank" rel="noopener">Προσθήκη στο Google Calendar</a></div>`}</li>`).join('')}</ul>${on ? '' : '<div><button class="btn" data-a="ics">Όλες σε αρχείο .ics</button></div>'}` : '<p class="mute">Δεν υπάρχει κάτι να προστεθεί.</p>'}`); }
function ics() { const x = s => s.replace(/\\/g, '\\\\').replace(/[,;]/g, '\\$&').replace(/\n/g, '\\n'), fold = l => { const o = []; let c = '', b = 0; for (const ch of l) { const n = new TextEncoder().encode(ch).length; if (b + n > 73) { o.push(c); c = ' '; b = 1; } c += ch; b += n; } return o.concat(c).join('\r\n'); }, n = new Date().toISOString().replace(/[-:]|\.\d+/g, ''); return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Navara Service//EL'].concat(...events().map(e => ['BEGIN:VEVENT', `UID:navara-${e.id}@navara-service`, 'DTSTAMP:' + n, 'DTSTART;VALUE=DATE:' + e.date.replace(/-/g, ''), 'SUMMARY:' + x(e.title), 'DESCRIPTION:' + x(e.text), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + x(e.title), `TRIGGER:-P${e.remind}D`, 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR').map(fold).join('\r\n') + '\r\n'; }

/* ---------- γέφυρα ---------- */
const urlOk = u => /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/.test(u);
async function call(op, body, cfg) {
  const c = cfg || dev; let r, t;
  if (navigator.onLine === false) throw Error('Χωρίς internet. Θα συγχρονιστεί μόλις υπάρξει σύνδεση.');
  const wait = new Promise((_, no) => setTimeout(() => no(Error('Η Google δεν απάντησε. Δοκίμασε ξανά σε λίγο.')), 60000));
  try { r = await Promise.race([fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ op, key: c.key }, body)), redirect: 'follow' }), wait]); t = await Promise.race([r.text(), wait]); }
  catch (e) { throw Error(e.message.startsWith('Η Google') ? e.message : 'Δεν απάντησε η Google. Έλεγξε το internet, τη διεύθυνση /exec και ότι η πρόσβαση είναι Οποιοσδήποτε.'); }
  let o; try { o = JSON.parse(t); } catch (e) { throw Error('Η ανάπτυξη πρέπει να είναι Εφαρμογή ιστού με πρόσβαση Οποιοσδήποτε.'); }
  if (!o.ok) throw Error(o.err === 'key' ? 'Ο κωδικός δεν ταιριάζει. Αντέγραψε ξανά τον κώδικα και κάνε νέα έκδοση από τη Διαχείριση αναπτύξεων.' : o.err === 'op' ? 'Ο κώδικας στο Apps Script είναι παλιός. Αντέγραψέ τον ξανά από τη Σύνδεση.' : 'Σφάλμα από το Google: ' + o.err);
  return o;
}
async function sync(keep) {
  if (!linked()) return false; if (busy) { again = true; return false; }
  busy = true; clearTimeout(timer); render(); let ok = false;
  try { const r = await call('sync', { docs: Object.values(docs), keep: keep === true }); C.merge(docs, r.docs); persist(); dev.dirty = Object.values(docs).some(d => { const s = r.docs.find(x => x.id === d.id); return !s || s.u !== d.u; }); dev.err = ''; dev.last = Date.now(); ok = true; }
  catch (e) { dev.err = e.message; }
  busy = false; saveDev(); render();
  if (again || (ok && dev.dirty)) { again = false; clearTimeout(timer); timer = setTimeout(sync, 1000); } else if (ok) pushCal();
  return ok;
}
async function pushCal(force) {
  if (!linked() || !C.settings(docs).cal) return; const ev = events(), sig = JSON.stringify(ev.map(e => e.soft ? [e.id, e.title, e.text, e.remind] : e)); if (!force && sig === dev.cal) return;
  try { await call('calendar', { events: ev }); dev.cal = sig; dev.calErr = ''; } catch (e) { dev.calErr = e.message; } saveDev(); if (tab === 'set') render();
}
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
const cfgOut = () => 'NAVARA1:' + b64(JSON.stringify({ u: dev.url, k: dev.key }));
function cfgIn(s) { try { const m = String(s).match(/NAVARA1:([\w-]+)/), o = JSON.parse(unb64(m[1])); return urlOk(o.u) && typeof o.k === 'string' && o.k.length >= 20 ? { url: o.u, key: o.k } : null; } catch (e) { return null; } }
async function connect(c) { await call('ping', {}, c); dev.url = c.url; dev.key = c.key; dev.err = ''; dev.cal = ''; saveDev(); if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); const ok = await sync(); if (!ok) throw Error(dev.err || 'Δεν έγινε συγχρονισμός.'); }
function newKey() { const a = crypto.getRandomValues(new Uint8Array(24)); return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_'); }
function sSetup() {
  if (!dev.key) { dev.newKey = dev.newKey || newKey(); saveDev(); }
  sheet('Σύνδεση με Google Drive', `<ol class="steps"><li>Αντέγραψε τον κώδικα.<br><button type="button" class="btn p" data-a="code">Αντιγραφή κώδικα</button></li><li>Άνοιξε το <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">νέο έργο στο Apps Script</a>, σβήσε ό,τι γράφει μέσα, κάνε επικόλληση και αποθήκευσε με Ctrl+S.</li><li>Πάτα <strong>Ανάπτυξη (Deploy)</strong>, <strong>Νέα ανάπτυξη (New deployment)</strong>, γρανάζι, <strong>Εφαρμογή ιστού (Web app)</strong>.<br>Εκτέλεση ως (Execute as): <strong>Εγώ (Me)</strong><br>Πρόσβαση (Who has access): <strong>Οποιοσδήποτε (Anyone)</strong></li><li>Πάτα Ανάπτυξη και δώσε άδεια στον λογαριασμό σου. Στην προειδοποίηση πάτα Σύνθετες (Advanced) και μετάβαση στο έργο. Είναι αναμενόμενη, ο κώδικας τρέχει στον δικό σου λογαριασμό.</li><li>Αντέγραψε τη διεύθυνση που τελειώνει σε /exec και βάλ' την εδώ.</li></ol>${inp('url', 'Διεύθυνση /exec', dev.url, 'inputmode="url" autocomplete="off"')}<div class="row"><button class="btn p">Σύνδεση και δοκιμή</button></div>
  ${linked() ? `<div class="note"><h3>Άλλη συσκευή</h3><p class="small">Στείλε στον εαυτό σου τον σύνδεσμο και άνοιξέ τον εκεί. Όποιος τον έχει βλέπει και αλλάζει τα δεδομένα.</p><div class="row"><button type="button" class="btn" data-a="cfg">Αντιγραφή συνδέσμου</button></div></div><div><button type="button" class="btn d" data-a="unlink">Αποσύνδεση αυτής της συσκευής</button></div>` : ''}`, 'f-setup');
}
const sJoin = v => sheet('Σύνδεση με άλλη συσκευή', `<p class="small">Στην άλλη συσκευή: Ρυθμίσεις, Σύνδεση, Αντιγραφή συνδέσμου.</p><label class="f">Επικόλλησε τον σύνδεσμο<textarea name="cfg" autocomplete="off">${esc(v || '')}</textarea></label><div class="row"><button class="btn p">Σύνδεση</button></div>`, 'f-join');
async function sBackups() {
  sheet('Αντίγραφα στο Drive', '<p class="mute">Φόρτωση…</p>');
  try { const r = await call('list', {}); if (dlg.open) sheet('Αντίγραφα στο Drive', `<p class="small">Ένα αντίγραφο ανά ημέρα για 90 ημέρες, και ένα ανά μήνα για πάντα. <a href="${esc(r.folder)}" target="_blank" rel="noopener">Άνοιγμα φακέλου</a></p><ul class="list">${r.files.map(f => `<li class="row between" style="padding:10px 0"><span class="grow small">${esc(f.name.replace('_Προσωπικά_Navara-Αντίγραφο', ' ').replace('.json', ''))}</span><button class="btn" data-a="restore" data-x="${esc(f.id)}">Επαναφορά</button></li>`).join('') || '<li class="mute">Κανένα ακόμη</li>'}</ul>`); }
  catch (e) { if (dlg.open) fail(e.message); }
}
let pending = null;
function readFile(text) { const o = JSON.parse(text); if (o.app !== 'navara-service' || !Array.isArray(o.docs)) throw 0; if (o.schema > 1) { toast('Το αρχείο είναι από νεότερη έκδοση. Κάνε πρώτα αναβάθμιση.'); return null; } return o.docs.filter(d => d && typeof d.id === 'string' && d.id && isFinite(d.u)); }
function sRestore(list, name) { pending = list; const n = t => list.filter(d => d.t === t && !d.del).length; sheet('Επαναφορά δεδομένων', `<p><strong>${esc(name)}</strong><br>${n('rec')} εγγραφές ιστορικού, ${n('odo')} ενδείξεις χιλιομέτρων.</p><div class="note"><strong>Συγχώνευση</strong><p class="small">Κρατά τα σημερινά και προσθέτει ό,τι λείπει. Σε διαφορά κερδίζει η νεότερη αλλαγή.</p><div><button class="btn p" data-a="domerge">Συγχώνευση</button></div></div><div class="note"><strong>Αντικατάσταση</strong><p class="small">Όλες οι συσκευές γυρίζουν σε αυτό το αντίγραφο. Τα σημερινά αποθηκεύονται πρώτα σε αρχείο.</p><div><button class="btn d" data-a="doreplace">Αντικατάσταση</button></div></div>`); }
const pack = () => JSON.stringify({ app: 'navara-service', schema: 1, saved: new Date().toISOString(), docs: Object.values(docs) });
function download(name, text, type) { if (N) { const e = N.save(name, text, type, type === 'text/calendar'); if (e) toast(e); return !e; } const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3e4); return true; }
const fileName = (w, x) => `${today()}_Προσωπικά_Navara-${w}_v01.${x}`;
async function copy(t, m) { try { if (N ? !N.copy(t) : false) throw 0; if (!N) await navigator.clipboard.writeText(t); toast(m || 'Αντιγράφηκε'); } catch (e) { sheet('Αντιγραφή', `<p class="small">Επίλεξε όλο το κείμενο και αντέγραψέ το.</p><label class="f">Κείμενο<textarea class="code" rows="10" readonly>${esc(t)}</textarea></label>`); $('textarea', dlg).select(); } }

/* ---------- αναφορά ---------- */
function report(priv) {
  const p = plan(), c = visitCost(p), car = docs.car && !docs.car.del ? docs.car : {}, rec = C.live(docs, 'rec').sort((a, b) => (a.date || a.sort || '') < (b.date || b.sort || '') ? 1 : -1), td = 'style="border-bottom:1px solid #ccc;padding:5px 8px 5px 0;vertical-align:top;text-align:left"', tot = rec.reduce((s, r) => s + (C.num(r.cost) || 0), 0);
  const nw = y => String(y).length <= 14 && !/</.test(y) ? td.replace('style="', 'style="white-space:nowrap;') : td, T = (h, r) => `<table style="width:100%;border-collapse:collapse;font-size:10pt"><tr>${h.map(x => `<th ${nw(x)}>${x}</th>`).join('')}</tr>${r.map(x => `<tr>${x.map(y => `<td ${nw(y)}>${y}</td>`).join('')}</tr>`).join('')}</table>`;
  return `<div style="font-family:Arial,sans-serif;color:#111;font-size:11pt;line-height:1.4"><h1 style="font-size:18pt;margin:0 0 4pt">Nissan NP300 Navara D23, αναφορά συντήρησης</h1><p>${fd(today())}${p.last ? `, τελευταία ένδειξη ${fn(p.last.km)} χλμ (${fd(p.last.date)})` : ''}${priv ? `<br>${[car.plate && 'Πινακίδα ' + esc(car.plate), car.vin && 'Πλαίσιο ' + esc(car.vin)].filter(Boolean).join(', ')}` : ''}</p>
  ${p.visit ? `<h2 style="font-size:13pt">Επόμενο σέρβις: ${p.visit.mark ? markText(p.visit.mark) + ' κατά το συνεργείο' + (p.visit.over ? ', εκπρόθεσμο' : '') : p.visit.over ? 'εκπρόθεσμο από ' + fd(p.visit.first) : fd(p.visit.when)}</h2>${T(['Εργασία', 'Κατάσταση'], p.visit.items.map(d => [esc(d.it.name), why(d)]))}<p>Εκτιμώμενο κόστος: ${range(c.lo, c.hi)}.${c.missing.length ? ' Χωρίς τιμή: ' + c.missing.map(esc).join(', ') + '.' : ''}</p>` : ''}
  ${p.unknown.length ? `<p><strong>Άγνωστο πότε έγιναν:</strong> ${p.unknown.map(d => esc(d.it.name)).join(', ')}.</p>` : ''}<h2 style="font-size:13pt">Φθορά και προθεσμίες</h2>${T(['Σημείο', 'Κατάσταση', 'Στοιχεία'], p.all.filter(d => d.it.group !== 'svc').map(d => [esc(d.it.name), ST[d.status], why(d)]))}
  <h2 style="font-size:13pt">Ιστορικό, σύνολο ${eur(tot, 1)}</h2>${T(['Ημερομηνία', 'Χλμ', 'Εργασίες και ανταλλακτικά', 'Ποσό'], rec.filter(r => priv || r.type !== 'Ιδιοκτησία').map(r => [r.approx || !r.date ? esc(r.when || 'Άγνωστη') : fd(r.date), C.num(r.km) !== null ? fn(r.km) : '', `${esc(r.works || r.type).replace(/\n/g, '<br>')}${r.garage ? '<br><em>' + esc(r.garage) + '</em>' : ''}${(r.parts || []).length ? '<br><span style="font-size:8.5pt">' + r.parts.map(x => esc([x.name, x.code, x.qty && '× ' + x.qty].filter(Boolean).join(' '))).join('· ') + '</span>' : ''}`, C.num(r.cost) !== null ? eur(r.cost, 1) : '']))}</div>`;
}
const sReport = () => sheet('Αναφορά PDF', `<label class="chk"><input type="checkbox" id="priv">Με πινακίδα, πλαίσιο και ιδιοκτησία</label><div class="row"><button class="btn p" data-a="print">Εκτύπωση ή PDF εδώ</button>${linked() ? '<button class="btn" data-a="repdrive">Αποθήκευση στο Drive</button>' : ''}</div>${linked() ? '' : '<p class="small mute">Με σύνδεση Drive, η αναφορά αποθηκεύεται και εκεί.</p>'}`);

/* ---------- αναβάθμιση ---------- */
async function check(say) { if (!location.protocol.startsWith('http')) { if (say) toast('Άνοιξε την εφαρμογή από τη διεύθυνσή της για να αναβαθμίζεται.'); return; } try { const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }), v = await r.json(); upd = C.newer(v.version, VERSION) ? v : null; if (upd) render(); else if (say) toast('Έχεις την τελευταία έκδοση, ' + VERSION); } catch (e) { if (say) toast('Δεν έγινε έλεγχος. Δοκίμασε με internet.'); } }
const summary = () => { const r = C.live(docs, 'rec').length, l = C.readings(docs).pop(); return `${r} ${plural(r, 'εγγραφή', 'εγγραφές')} ιστορικού${l ? ', τελευταία ένδειξη ' + fn(l.km) + ' χλμ' : ''}`; };
function upgradeApp() {
  const b = $('[data-a="upgrade"]'); if (b) b.disabled = true;
  self.NavaraUpdated = err => { if (err) { toast(err); if (b) b.disabled = false; } else if (!needApk()) location.reload(); else if (b) b.disabled = false; };
  if (needApk()) N.install(String(upd.apk.sha256)); else N.update(upd.version, JSON.stringify(upd.files || {}));
}
const needApk = () => !!(N && upd && upd.native > N.code()); // η νέα έκδοση θέλει κάτι που δεν έχει το εγκατεστημένο APK
async function upgrade() {
  if (N) { try { localStorage.setItem(KP, pack()); } catch (e) { return toast('Δεν χωρά αντίγραφο πριν την αναβάθμιση. Αποθήκευσε πρώτα αρχείο δεδομένων.'); } toast('Αναβάθμιση…'); if (linked()) await sync(true); return upgradeApp(); }
  if (!('serviceWorker' in navigator)) return location.reload();
  try { localStorage.setItem(KP, pack()); } catch (e) { return toast('Δεν χωρά αντίγραφο πριν την αναβάθμιση. Αποθήκευσε πρώτα αρχείο δεδομένων.'); }
  toast('Αναβάθμιση…'); if (linked()) await sync(true);
  const reg = await navigator.serviceWorker.getRegistration(); if (!reg) return location.reload();
  upgrading = true; const go = w => w.state === 'installed' ? w.postMessage('skip') : w.addEventListener('statechange', () => w.state === 'installed' && w.postMessage('skip'));
  if (reg.waiting) go(reg.waiting); else { reg.addEventListener('updatefound', () => reg.installing && go(reg.installing)); try { await reg.update(); } catch (e) {} if (reg.waiting) go(reg.waiting); }
  setTimeout(() => { if (upgrading) { upgrading = false; toast('Η νέα έκδοση δεν κατέβηκε ακόμη. Δοκίμασε ξανά σε λίγα λεπτά.'); } }, 25000);
}

/* ---------- ενέργειες ---------- */
const A = {
  tab: x => { tab = x; zone = ''; render(); scrollTo(0, 0); }, zone: x => { zone = x; const was = tab; tab = 'plan'; render(); if (was !== 'plan') scrollTo(0, 0); },
  close, odo: x => sOdo(x), rec: x => sRec(x), show: sShow, item: sItem, cost: sCost, cal: sCal, mark: sMark, part: x => sPart(x), setup: sSetup, join: () => sJoin(), backups: sBackups, report: sReport,
  did: x => { sRec(); $$('[name=it]', dlg).forEach(i => { i.checked = i.value === x; }); expiry(); },
  del: (x, b) => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Πάτα ξανά για διαγραφή'; return; } del(x); close(); toast('Διαγράφηκε'); },
  prowadd: () => { $('#prows').insertAdjacentHTML('beforeend', prow()); $$('#prows [name=pn]').pop().focus(); }, prowdel: (x, b) => b.closest('[data-prow]').remove(),
  mode: x => { const m = $('#mode'); m.dataset.v = x; $$('button', m).forEach(b => b.setAttribute('aria-pressed', b.dataset.x === x)); modeUi(C.items(K, docs).find(i => i.id === $('[name=id]', dlg).value)); },
  hide: (x, b) => { const i = C.items(K, docs).find(y => y.id === x); if (i.custom) return A.del(i.own.id, b); put(Object.assign({}, i.own, { id: 'item-' + x, t: 'item', item: x, hide: 1 })); close(); toast('Κρύφτηκε. Επαναφέρεται από την οθόνη Σέρβις.'); },
  unhide: x => put(Object.assign({}, docs['item-' + x], { hide: 0 })),
  newitem: () => sheet('Νέο αναλώσιμο', `${inp('name', 'Ονομασία', '')}<label class="f">Σημείο<select name="zone">${Object.entries(K.zones).filter(z => z[0] !== 'papers').map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label><label class="f">Ομάδα<select name="group"><option value="wear">Φθορά και αναλώσιμα</option><option value="svc">Σέρβις, μπαίνει στο επόμενο ραντεβού</option></select></label><div class="two">${inp('km', 'Κάθε πόσα χλμ', '', 'inputmode="numeric"')}${inp('mo', 'Κάθε πόσους μήνες', '', 'inputmode="numeric"')}</div><div class="two">${inp('date', 'Πότε μπήκε', '', `type="date" max="${today()}"`)}${inp('at', 'Σε πόσα χλμ', '', 'inputmode="numeric"')}</div><div class="row"><button class="btn p">Αποθήκευση</button></div>`, 'f-new'),
  fav: x => { const p = allParts().find(y => y.id === x), d = docs[x] || { id: x, t: 'part', ov: 1 }; put(Object.assign({}, d, { del: undefined, fav: !p.fav })); },
  copy: x => copy(x, 'Ο κωδικός αντιγράφηκε'), copylist: () => copy(listText(), 'Η λίστα αντιγράφηκε'), code: () => copy(self.BRIDGE_CODE.replace('__KEY__', dev.key || dev.newKey), 'Ο κώδικας αντιγράφηκε'),
  cfg: () => copy(location.protocol.startsWith('http') ? location.href.split('#')[0] + '#' + cfgOut() : cfgOut(), 'Αντιγράφηκε. Μην τον δημοσιεύσεις.'),
  unlink: (x, b) => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Πάτα ξανά. Τα δεδομένα μένουν και στη συσκευή και στο Drive.'; return; } dev = {}; saveDev(); close(); render(); },
  sync: async () => { if (await sync()) { await pushCal(true); toast('Συγχρονίστηκε'); } else if (dev.err) toast(dev.err); },
  caltoggle: async () => { const on = !C.settings(docs).cal; if (!on) { try { await call('calendar', { events: [] }); } catch (e) { return toast(e.message); } } put(Object.assign({ id: 'set', t: 'set' }, docs.set, { cal: on })); dev.cal = ''; if (on) { await pushCal(true); toast(dev.calErr || 'Οι υπενθυμίσεις μπήκαν στο ημερολόγιο'); } else toast('Οι υπενθυμίσεις της εφαρμογής αφαιρέθηκαν'); },
  ics: () => download(fileName('Υπενθυμίσεις', 'ics'), ics(), 'text/calendar'),
  calc: () => { const s = C.settings(docs); sheet('Υπολογισμός', `${inp('kmMonth', 'Χλμ τον μήνα, κενό για αυτόματα', nkm(s.kmMonth), 'inputmode="numeric"')}${inp('labor', 'Ώρα εργασίας με ΦΠΑ, σε ευρώ', nd(rateH()), 'inputmode="decimal"')}${inp('remindDays', 'Υπενθύμιση πόσες ημέρες πριν, έως 28', s.remindDays, 'inputmode="numeric"')}${inp('soonKm', 'Προειδοποίηση πόσα χλμ πριν', nkm(s.soonKm), 'inputmode="numeric"')}${inp('bundleDays', 'Ένωσε σέρβις που απέχουν έως, σε ημέρες', s.bundleDays, 'inputmode="numeric"')}<div class="row"><button class="btn p">Αποθήκευση</button></div>`, 'f-calc'); },
  caredit: () => { const c = docs.car || {}; sheet('Το αυτοκίνητό σου', `<div class="two">${inp('plate', 'Πινακίδα', c.plate)}${inp('vin', 'Αριθμός πλαισίου', c.vin)}</div><div class="two">${inp('oldPlates', 'Παλιές πινακίδες', c.oldPlates)}${inp('engine', 'Αριθμός κινητήρα', c.engine)}</div>${inp('first', 'Πρώτη άδεια', c.first, 'type="date"')}<label class="f">Σημειώσεις<textarea name="notes">${esc(c.notes)}</textarea></label><div class="row"><button class="btn p">Αποθήκευση</button></div>`, 'f-car'); },
  export: () => { if (download(fileName('Δεδομένα', 'json'), pack(), 'application/json')) toast(N ? 'Αποθηκεύτηκε στις Λήψεις, φάκελος Navara' : 'Αποθηκεύτηκε στις Λήψεις'); },
  import: () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => { const f = i.files[0]; if (!f) return; let l; try { l = readFile(await f.text()); } catch (e) { return toast('Δεν είναι αρχείο δεδομένων αυτής της εφαρμογής.'); } if (!l) return; if (empty()) { C.merge(docs, l); persist(); dev.dirty = true; saveDev(); tab = 'home'; render(); toast('Φορτώθηκαν τα δεδομένα'); sync(); } else sRestore(l, f.name); }; i.click(); },
  restore: async (x, b) => { b.disabled = true; try { const r = await call('get', { id: x }); sRestore(readFile(r.data), r.name); } catch (e) { b.disabled = false; toast(e.message || 'Το αντίγραφο δεν διαβάζεται.'); } },
  domerge: () => { C.merge(docs, pending); persist(); dev.dirty = true; saveDev(); close(); render(); sync(); toast('Συγχωνεύτηκε'); },
  doreplace: async (x, b) => { b.disabled = true; if (!download(fileName('Πριν-επαναφορά', 'json'), pack(), 'application/json')) { b.disabled = false; return; } if (linked() && !await sync(true)) { b.disabled = false; return fail('Δεν έγινε αντίγραφο στο Drive, γι\' αυτό δεν άλλαξε τίποτα. ' + dev.err); } docs = C.restore(docs, pending, Date.now()); persist(); dev.dirty = true; saveDev(); close(); render(); sync(); toast('Έγινε επαναφορά'); },
  print: () => { const h = report($('#priv').checked); close(); let d = $('#print'); if (!d) { d = document.createElement('div'); d.id = 'print'; document.body.append(d); } d.innerHTML = h; const t = document.title, n = fileName('Αναφορά', 'pdf').replace('.pdf', ''); if (N) return N.print(n); document.title = n; window.print(); document.title = t; },
  repdrive: async (x, b) => { b.disabled = true; b.textContent = 'Αποθήκευση…'; try { const r = await call('report', { html: '<html><head><meta charset="utf-8"></head><body>' + report($('#priv').checked) + '</body></html>' }); sheet('Αναφορά PDF', `<p>Αποθηκεύτηκε: <a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.name)}</a></p>`); } catch (e) { b.disabled = false; b.textContent = 'Αποθήκευση στο Drive'; fail(e.message); } },
  check: () => check(true), upgrade
};
const val = (f, n) => (f.elements[n] ? f.elements[n].value : '').trim();
/* Διαβάζει αριθμούς, σταματά στο πρώτο λάθος */
function nums(f, names) { const o = {}; for (const [n, l] of names) { o[n] = parse(val(f, n)); if (Number.isNaN(o[n])) { fail(`Το πεδίο «${l}» θέλει αριθμό.`, n); return null; } } return o; }
const F = {
  'f-odo': f => { const n = nums(f, [['km', 'Χιλιόμετρα']]), d = val(f, 'date'), id = val(f, 'id'); if (!n) return; if (n.km === null) return fail('Γράψε τα χιλιόμετρα.', 'km'); if (!C.isDate(d) || d > today()) return fail('Διάλεξε ημερομηνία έως σήμερα.', 'date'); if (!confirmOdd(f, n.km, d, id)) return; put({ id: id || uid('odo'), t: 'odo', date: d, km: Math.round(n.km) }); close(); toast('Καταχωρίστηκαν ' + fn(n.km) + ' χλμ'); },
  'f-rec': f => {
    const id = val(f, 'id'), old = id ? docs[id] : {}, n = nums(f, [['km', 'Χιλιόμετρα'], ['cost', 'Σύνολο']]), d = val(f, 'date'); if (!n) return;
    if (!C.isDate(d) && !(id && !old.date)) return fail('Διάλεξε ημερομηνία.', 'date'); if (d > today()) return fail('Η ημερομηνία είναι στο μέλλον.', 'date');
    const its = $$('[name=it]:checked', f).map(i => i.value), works = val(f, 'works'); if (!its.length && !works) return fail('Σημείωσε τι έγινε ή γράψε τις εργασίες.', 'works');
    if (n.km !== null && !confirmOdd(f, n.km, d, id)) return; const parts = [];
    for (const r of $$('[data-prow]', f)) { const g = k => $(`[name=${k}]`, r).value.trim(); if (!g('pn') && !g('pc')) continue; const q = parse(g('pq')), pr = parse(g('pp')); if (Number.isNaN(pr)) { fail('Η τιμή ανταλλακτικού θέλει αριθμό.'); $('[name=pp]', r).focus(); return; } const [it, sl] = g('pu').split('/'); parts.push({ name: g('pn') || g('pc'), code: g('pc'), brand: g('pb'), spec: g('ps'), qty: Number.isNaN(q) ? g('pq') : q, price: pr, item: it || '', slot: sl || '' }); }
    const mk = id ? null : readMark(f); if (mk === undefined) return;
    const out = [Object.assign({}, old, { id: id || uid('rec'), t: 'rec', date: d, km: n.km === null ? null : Math.round(n.km), cost: n.cost, items: its, works: works || its.map(itemName).join('\n'), garage: val(f, 'garage'), docNo: val(f, 'docNo'), notes: val(f, 'notes'), parts, type: old.type || 'Σέρβις', src: old.src || 'Δική μου καταχώριση', approx: old.approx && d === old.date ? old.approx : undefined })];
    for (const k of ['kteo', 'kek', 'ins', 'tax']) { const e = val(f, 'ex-' + k); if (e) out.push(Object.assign({ id: 'item-' + k, t: 'item', item: k }, docs['item-' + k], { date: e, del: undefined })); }
    if (mk) out.push(Object.assign({ id: 'mark', t: 'mark', seen: d, by: val(f, 'garage') }, mk));
    put(out); close(); toast('Αποθηκεύτηκε. Το επόμενο σέρβις ξαναϋπολογίστηκε.');
  },
  'f-mark': f => { const m = readMark(f), d = val(f, 'mseen'); if (m === undefined) return; if (!m) return fail('Γράψε μήνα, χιλιόμετρα ή και τα δύο.', 'mmo'); if (!C.isDate(d) || d > today()) return fail('Διάλεξε ημερομηνία έως σήμερα.', 'mseen'); const l = C.lastDone(docs, 'oil'); if (l && l.date > d) return fail(`Υπάρχει νεότερη αλλαγή λαδιού στις ${fd(l.date)}.`, 'mseen'); put(Object.assign({ id: 'mark', t: 'mark', seen: d }, m)); close(); toast('Αποθηκεύτηκε. Το επόμενο σέρβις ξαναϋπολογίστηκε.'); },
  'f-item': f => { const id = val(f, 'id'), i = C.items(K, docs).find(x => x.id === id), m = $('#mode').dataset.v, n = nums(f, [['km', 'Κάθε πόσα χλμ'], ['mo', 'Κάθε πόσους μήνες'], ['h', 'Ώρες εργασίας']]); if (!n) return; if (m === 'own' && !(n.km > 0) && !(n.mo > 0)) return fail('Συμπλήρωσε χιλιόμετρα ή μήνες.', 'km'); const later = m === 'own' && i.off && ((n.km && i.off.km && n.km > i.off.km) || (n.mo && i.off.mo && n.mo > i.off.mo)); const o = Object.assign({ id: 'item-' + id, t: 'item', item: id }, i.own, { mode: m, km: n.km, mo: n.mo, h: n.h === i.h && !i.custom ? null : n.h }); if (i.custom) o.name = val(f, 'name') || i.name; put(o); close(); toast(later ? 'Αποθηκεύτηκε. Προσοχή: είναι αργότερα από τον πίνακα της Nissan.' : 'Αποθηκεύτηκε'); },
  'f-fixed': f => { const id = val(f, 'id'), d = val(f, 'date'); if (d && !C.isDate(d)) return fail('Η ημερομηνία δεν είναι σωστή.', 'date'); put(Object.assign({ id: 'item-' + id, t: 'item', item: id }, docs['item-' + id], { date: d, del: undefined })); close(); toast('Αποθηκεύτηκε'); },
  'f-new': f => { const n = nums(f, [['km', 'Κάθε πόσα χλμ'], ['mo', 'Κάθε πόσους μήνες'], ['at', 'Σε πόσα χλμ']]), name = val(f, 'name'), d = val(f, 'date'); if (!n) return; if (!name) return fail('Γράψε ονομασία.', 'name'); if (d > today()) return fail('Η ημερομηνία είναι στο μέλλον.', 'date'); const key = uid('own'), out = [{ id: 'item-' + key, t: 'item', item: key, name, zone: val(f, 'zone'), group: val(f, 'group'), mode: 'own', km: n.km, mo: n.mo }]; if (C.isDate(d)) { if (n.at !== null && !confirmOdd(f, n.at, d)) return; out.push({ id: uid('rec'), t: 'rec', date: d, km: n.at, items: [key], works: 'Τοποθέτηση: ' + name, type: 'Αναλώσιμο', src: 'Δική μου καταχώριση', parts: [] }); } put(out); close(); toast('Προστέθηκε'); },
  'f-part': f => { const n = nums(f, [['price', 'Τιμή'], ['qty', 'Ποσότητα']]); if (!n) return; const id = val(f, 'id'), [item, sl] = val(f, 'use').split('/'), name = val(f, 'name'), url = val(f, 'url'); if (!name) return fail('Γράψε ονομασία.', 'name'); if (url && !/^https:\/\//.test(url)) return fail('Ο σύνδεσμος πρέπει να αρχίζει με https://', 'url'); const old = id ? allParts().find(x => x.id === id) : {}, same = id && n.price === C.num(old.price); put(Object.assign({}, docs[id] || (id ? { ov: 1 } : {}), { id: id || uid('part'), t: 'part', item, slot: sl || uid('s'), name, brand: val(f, 'brand'), code: val(f, 'code'), spec: val(f, 'spec'), price: n.price, qty: n.qty || 1, url, alt: !f.elements.alt.checked, src: same ? old.src : 'own', date: same ? old.date : today(), del: undefined })); close(); toast('Αποθηκεύτηκε'); },
  'f-calc': f => { const n = nums(f, [['kmMonth', 'Χλμ τον μήνα'], ['labor', 'Ώρα εργασίας'], ['remindDays', 'Υπενθύμιση'], ['soonKm', 'Προειδοποίηση'], ['bundleDays', 'Ένωσε σέρβις']]); if (!n) return; put(Object.assign({ id: 'set', t: 'set' }, docs.set, { kmMonth: n.kmMonth || null, labor: n.labor || null, remindDays: Math.min(28, Math.max(1, n.remindDays || 21)), soonKm: n.soonKm === null ? 1000 : n.soonKm, bundleDays: n.bundleDays === null ? 90 : n.bundleDays })); close(); toast('Αποθηκεύτηκε'); },
  'f-car': f => { put(Object.assign({ id: 'car', t: 'car' }, docs.car, Object.fromEntries(['plate', 'vin', 'oldPlates', 'engine', 'first', 'notes'].map(k => [k, val(f, k)])))); close(); toast('Αποθηκεύτηκε'); },
  'f-setup': async f => { const u = val(f, 'url').replace(/\/$/, ''); if (!urlOk(u)) return fail('Η διεύθυνση πρέπει να αρχίζει με https://script.google.com/macros/s/ και να τελειώνει σε /exec.', 'url'); await go(f, { url: u, key: dev.key || dev.newKey }); },
  'f-join': async f => { const c = cfgIn(val(f, 'cfg')); if (!c) return fail('Δεν αναγνωρίζεται. Αντέγραψε ξανά ολόκληρο τον σύνδεσμο.', 'cfg'); await go(f, c); }
};
async function go(f, c) { const b = $('button.p:not([type])', f), t = b.textContent; b.disabled = true; b.textContent = 'Σύνδεση…'; try { await connect(c); close(); tab = 'home'; render(); toast('Συνδέθηκε. Οι αλλαγές ανεβαίνουν μόνες τους.'); } catch (e) { b.disabled = false; b.textContent = t; fail(e.message); } }

document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { A[b.dataset.a](b.dataset.x, b); return; } if (e.target === dlg && !$('form', dlg)) close(); });
document.addEventListener('keydown', e => { const b = e.target.closest && e.target.closest('g[data-a]'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); A[b.dataset.a](b.dataset.x, b); } });
document.addEventListener('submit', e => { e.preventDefault(); $('.err[role=alert]', dlg).hidden = true; F[e.target.getAttribute('id')](e.target); });
document.addEventListener('change', e => { if (e.target.name === 'it') expiry(); });
addEventListener('storage', e => { if (e.key === KD) { docs = load(KD, {}); render(); } if (e.key === KV) { dev = load(KV, {}); render(); } });
addEventListener('online', () => sync());
let seen = Date.now(); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (dev.dirty) sync(); } else if (Date.now() - seen > 6e4) { seen = Date.now(); render(); weekly(); sync(); check(); } });
function hash() { if (location.hash.includes('NAVARA1:')) { const h = decodeURIComponent(location.hash); history.replaceState(null, '', location.pathname + location.search); sJoin(h.slice(1)); } }
addEventListener('hashchange', hash);
/* ---------- πρώτη εκτέλεση μετά από αναβάθμιση, και όσα ισχύουν μόνο στο APK ---------- */
function boot() {
  const was = dev.ver || (empty() ? '' : '1.0.0');
  if (was !== VERSION) { dev.ver = VERSION; saveDev(); if (was && C.newer(VERSION, was)) toast(`Αναβάθμιση από ${was} σε ${VERSION}. Τα δεδομένα σου διατηρήθηκαν: ${summary()}.`); }
  if (!N) return;
  N.ready();
  self.NavaraToast = toast;
  self.NavaraBack = () => { if (dlg.open) { close(); return true; } if (tab !== 'home') { A.tab('home'); return true; } return false; };
  weekly();
}
function weekly() {
  if (!N || empty()) return;
  if (!dev.auto) { dev.auto = today(); saveDev(); } // όχι στην πρώτη εκτέλεση
  else if (C.days(dev.auto, today()) >= 7 && !N.save(fileName('AUTO', 'json'), pack(), 'application/json', false)) { dev.auto = today(); saveDev(); }
}
render(); boot(); hash(); sync(); check();
if (!N && 'serviceWorker' in navigator && location.protocol.startsWith('http')) { navigator.serviceWorker.addEventListener('controllerchange', () => { if (upgrading) location.reload(); }); navigator.serviceWorker.register('sw.js').catch(() => {}); }
})();
