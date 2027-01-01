/* Navara Σέρβις · λογική υπολογισμών (χωρίς DOM, δοκιμάζεται σε node) */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Core = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 864e5;
  const ms = d => Date.parse(d + 'T00:00:00Z');
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const days = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
  const addDays = (d, n) => iso(ms(d) + n * DAY);
  const isDate = d => /^\d{4}-\d\d-\d\d$/.test(d || '') && !isNaN(ms(d)) && iso(ms(d)) === d;
  function addMonths(d, n) {
    const [y, m, dd] = d.split('-').map(Number);
    const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
    return iso(Date.UTC(y, m - 1 + n, Math.min(dd, last)));
  }
  const num = v => (v === null || v === undefined || v === '' || !isFinite(v)) ? null : Number(v);

  /* Συγχώνευση ανά εγγραφή: κερδίζει η νεότερη αλλαγή, οι διαγραφές κρατούν σημάδι.
     Το ίδιο κάνει και η γέφυρα στο Drive. */
  function wins(a, b) { // true αν η b αντικαθιστά την a
    if (!a) return true;
    if (b.u !== a.u) return b.u > a.u;
    return JSON.stringify(b) > JSON.stringify(a);
  }
  function merge(target, incoming) {
    let changed = 0;
    for (const d of incoming || []) {
      if (!d || typeof d.id !== 'string' || !d.id || !isFinite(d.u)) continue;
      if (wins(target[d.id], d)) { if (JSON.stringify(target[d.id]) !== JSON.stringify(d)) changed++; target[d.id] = d; }
    }
    return changed;
  }
  /* Επαναφορά αντιγράφου: το αντίγραφο γίνεται η τρέχουσα κατάσταση, και στις άλλες συσκευές */
  function restore(cur, backup, now) {
    const out = {};
    for (const d of backup) if (d && typeof d.id === 'string' && d.id) out[d.id] = Object.assign({}, d, { u: now });
    for (const id in cur) if (!out[id]) out[id] = { id, t: cur[id].t, del: 1, u: now };
    return out;
  }

  const live = (docs, t) => Object.values(docs).filter(d => d.t === t && !d.del);

  /* Όλες οι ενδείξεις χιλιομέτρων, ταξινομημένες. Την ίδια μέρα κρατάμε τη μικρότερη στην αρχή. */
  function readings(docs) {
    return Object.values(docs)
      .filter(d => !d.del && (d.t === 'odo' || d.t === 'rec') && isDate(d.date) && num(d.km) !== null)
      .map(d => ({ id: d.id, date: d.date, km: Number(d.km), t: d.t }))
      .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.km - b.km);
  }
  /* Ρυθμός χλμ/μήνα: από την πιο πρόσφατη ένδειξη που απέχει 90+ ημέρες από την τελευταία */
  function rate(docs, set) {
    if (set && num(set.kmMonth) > 0) return { v: Number(set.kmMonth), src: 'own' };
    const r = readings(docs);
    if (r.length < 2) return null;
    const last = r[r.length - 1];
    const old = r.filter(x => days(x.date, last.date) >= 90);
    if (!old.length) return null;
    const d0 = old[old.length - 1].date;
    const from = old.filter(x => x.date === d0)[0];
    const v = (last.km - from.km) / days(from.date, last.date) * 30.44;
    return v > 0 ? { v, src: 'log', from: from.date, to: last.date } : null;
  }
  function kmAt(docs, date) {
    const r = readings(docs); let a = null, b = null;
    for (const x of r) { if (x.date <= date) a = x; else { b = x; break; } }
    if (a && a.date === date) return a.km;
    if (a && b) return Math.round(a.km + (b.km - a.km) * days(a.date, date) / days(a.date, b.date));
    return a && days(a.date, date) <= 31 ? a.km : null;
  }
  /* Χιλιόμετρα, σέρβις και ποσά ανά έτος. Στα όρια του έτους τα χιλιόμετρα βγαίνουν αναλογικά από τις διπλανές ενδείξεις.
     est: καμία ένδειξη μέσα στο έτος, ή πάνω από 200 ημέρες κενό γύρω από την αρχή ή το τέλος του. km null: δεν ξέρουμε. */
  const isSvc = r => r.type === 'Σέρβις' || (r.items || []).includes('oil');
  function years(docs) {
    const rd = readings(docs), recs = live(docs, 'rec').filter(r => isDate(r.date)), all = rd.concat(recs).map(x => x.date).sort();
    if (!all.length) return [];
    const first = rd[0], last = rd[rd.length - 1], out = [];
    const edge = d => { let a = null, b = null; for (const x of rd) { if (x.date <= d) a = x; else { b = x; break; } } return !a || (!b && a.date !== d) ? null : { km: kmAt(docs, d), gap: a.date === d ? 0 : days(a.date, b.date) }; };
    for (let y = Number(all[0].slice(0, 4)); y <= Number(all[all.length - 1].slice(0, 4)); y++) {
      const s = y + '-01-01', e = (y + 1) + '-01-01', from = first && first.date > s ? first.date : s, to = last && last.date < e ? last.date : e;
      const A = from < to ? edge(from) : null, B = A && edge(to), mine = recs.filter(r => r.date >= s && r.date < e), paid = mine.filter(r => r.type !== 'Ιδιοκτησία' && num(r.cost) !== null);
      out.push({ y, km: A && B ? Math.max(0, B.km - A.km) : null, est: !!(A && B) && (!rd.some(x => x.date >= s && x.date < e) || A.gap > 200 || B.gap > 200), from: from > s ? from : '', to: to < e ? to : '',
        svc: new Set(mine.filter(isSvc).map(r => r.date)).size, cost: paid.length ? paid.reduce((t, r) => t + num(r.cost), 0) : null, unpaid: mine.filter(r => !['Ιδιοκτησία', 'Παρατήρηση'].includes(r.type) && num(r.cost) === null).length });
    }
    return out;
  }
  /* Τα σέρβις στη σειρά, με τα χιλιόμετρα και τις ημέρες από το προηγούμενο. */
  function services(docs) {
    const by = {}, out = [];
    for (const r of live(docs, 'rec')) if (isDate(r.date) && isSvc(r) && !(by[r.date] && num(by[r.date].km) >= (num(r.km) || 0))) by[r.date] = r;
    for (const d of Object.keys(by).sort()) { const r = by[d], own = num(r.km), k = own !== null ? own : kmAt(docs, d), p = out[out.length - 1]; out.push({ id: r.id, date: d, km: k, est: own === null, d: p && k !== null && p.km !== null ? k - p.km : null, days: p ? days(p.date, d) : null }); }
    return out;
  }
  function lastDone(docs, id) {
    let best = null;
    for (const r of live(docs, 'rec')) {
      if (!isDate(r.date) || !(r.items || []).includes(id)) continue;
      if (!best || r.date > best.date || (r.date === best.date && (r.km || 0) > (best.km || 0))) best = r;
    }
    if (!best) return null;
    const k = num(best.km);
    return { rec: best.id, date: best.date, km: k !== null ? k : kmAt(docs, best.date), kmGuess: k === null, oral: !!best.src && best.src !== 'Παραστατικό' && best.src !== 'Δική μου καταχώριση', approx: !!best.approx, note: (best.inf || {})[id] || '' };
  }

  function items(catalog, docs) {
    const out = [], seen = {};
    const own = {}; for (const d of live(docs, 'item')) own[d.item || d.id] = d;
    for (const c of catalog.items) { seen[c.id] = 1; const o = own[c.id] || {}; if (o.hide) { out.push(Object.assign({}, c, { own: o, hidden: true })); continue; } out.push(Object.assign({}, c, { own: o })); }
    for (const k in own) if (!seen[k]) out.push({ id: k, name: own[k].name || 'Χωρίς όνομα', group: own[k].group || 'wear', zone: own[k].zone || 'cabin', own: own[k], custom: true, est: null, off: null });
    return out;
  }
  /* Διάστημα που ισχύει: δικό σου > δύσκολες συνθήκες (αν το διάλεξες) > εργοστάσιο > εκτίμηση. Ανά πεδίο. */
  function interval(it) {
    const o = it.own || {}, pick = (f) => {
      if (o.mode === 'own' && num(o[f]) > 0) return { v: Number(o[f]), src: 'own' };
      if (o.mode === 'severe' && it.sev && it.sev[f]) return { v: it.sev[f], src: 'severe' };
      if (it.off && it.off[f]) return { v: it.off[f], src: 'off' };
      if (it.est && it.est[f]) return { v: it.est[f], src: 'est' };
      return null;
    };
    return { km: pick('km'), mo: pick('mo') };
  }

  function due(docs, it, ctx) {
    const res = { it, status: 'ok', date: null, kmDue: null, pct: 0, last: null, by: '' };
    if (it.fixed) { // έγγραφα με ημερομηνία λήξης
      const d = it.own && it.own.date;
      if (!isDate(d)) { res.status = 'unknown'; return res; }
      res.date = d; res.by = 'date'; res.left = days(ctx.today, d);
      res.status = res.left < 0 ? 'over' : res.left <= ctx.soonDays ? 'soon' : 'ok';
      res.pct = Math.max(0, Math.min(1, 1 - res.left / 365));
      return res;
    }
    const iv = interval(it), last = lastDone(docs, it.id);
    res.iv = iv; res.last = last;
    if (!last) { res.status = 'unknown'; return res; }
    if (!iv.km && !iv.mo) { res.status = 'cond'; return res; }
    let byMo = null, byKm = null;
    if (iv.mo) { byMo = addMonths(last.date, iv.mo.v); res.pct = Math.max(res.pct, days(last.date, ctx.today) / Math.max(1, days(last.date, byMo))); }
    if (iv.km && last.km !== null) {
      res.kmDue = last.km + iv.km.v;
      if (ctx.km !== null) {
        res.kmLeft = res.kmDue - ctx.km;
        res.pct = Math.max(res.pct, (ctx.km - last.km) / iv.km.v);
        if (res.kmLeft <= 0) byKm = ctx.today;
        else if (ctx.rate) { const n = res.kmLeft / ctx.rate * 30.44; byKm = n < 36500 ? addDays(ctx.today, Math.ceil(n)) : null; }
      }
    }
    res.dateMo = byMo; res.dateKm = byKm;
    res.date = byMo && byKm ? (byMo <= byKm ? byMo : byKm) : byMo || byKm;
    res.by = res.date && res.date === byMo ? 'mo' : byKm ? 'km' : '';
    const kmOver = res.kmLeft !== undefined && res.kmLeft <= 0;
    if (kmOver || (byMo && byMo <= ctx.today)) res.status = 'over';
    else if (res.date && days(ctx.today, res.date) <= ctx.soonDays || (res.kmLeft !== undefined && res.kmLeft <= ctx.soonKm)) res.status = 'soon';
    return res;
  }

  function settings(docs) { return Object.assign({ remindDays: 21, soonKm: 1000, bundleDays: 90 }, docs.set && !docs.set.del ? docs.set : {}); }

  /* Κόστος: για κάθε θέση ανταλλακτικού χαμηλή και υψηλή τιμή, συν εργασία */
  function cost(its, parts, rateH) {
    let lo = 0, hi = 0, hours = 0; const missing = [], lines = [];
    for (const it of its) {
      const slots = {};
      for (const p of parts) if (p.item === it.id && !p.del) (slots[p.slot || p.name] = slots[p.slot || p.name] || []).push(p);
      let l = 0, h = 0, miss = !Object.keys(slots).length && !it.noparts;
      for (const s in slots) {
        const fav = slots[s].filter(p => p.fav), use = (fav.length ? fav : slots[s].filter(p => !p.alt)).filter(p => num(p.price) !== null);
        if (!use.length) { miss = true; continue; }
        const t = use.map(p => Number(p.price) * (num(p.qty) || 1));
        l += Math.min(...t); h += Math.max(...t);
      }
      if (miss) missing.push(it.name);
      const w = num(it.own && it.own.h) !== null ? Number(it.own.h) : (it.h || 0);
      hours += w; lo += l; hi += h; lines.push({ id: it.id, name: it.name, lo: l, hi: h, h: w, missing: miss });
    }
    return { lo: lo + hours * rateH, hi: hi + hours * rateH, parts: [lo, hi], hours, work: hours * rateH, missing, lines };
  }

  /* Τι έγραψε το συνεργείο ως επόμενο σέρβις (αυτοκόλλητο): μήνας, χιλιόμετρα ή και τα δύο. Ισχύει μέχρι να καταχωριστεί νεότερη αλλαγή λαδιού. */
  function mark(docs) {
    const m = docs.mark; if (!m || m.del) return null;
    const mo = /^\d{4}-(0[1-9]|1[0-2])$/.test(m.mo || '') ? m.mo : '', k = num(m.km) > 0 ? Number(m.km) : null;
    if ((!mo && !k) || !isDate(m.seen)) return null;
    const l = lastDone(docs, 'oil'); if (l && l.date > m.seen) return null;
    return { mo, km: k, seen: m.seen, by: m.by || '' };
  }
  /* Το αυτοκόλλητο δείχνει ότι έγινε σέρβις, όχι ποιες εργασίες. Όσες φαίνονταν να λήγουν πριν από αυτό γίνονται «προς επιβεβαίωση». */
  function applyMark(m, all, ctx) {
    const d = m.mo ? m.mo + '-01' : null, left = m.km && ctx.km !== null ? m.km - ctx.km : null;
    const byKm = left === null ? null : left <= 0 ? ctx.today : ctx.rate && left / ctx.rate < 1200 ? addDays(ctx.today, Math.ceil(left / ctx.rate * 30.44)) : null;
    m.date = d && byKm ? (d <= byKm ? d : byKm) : d || byKm; m.first = m.date === d ? 'mo' : 'km';
    m.over = !!(d && ctx.today >= addMonths(d, 1)) || (left !== null && left <= 0);
    const oil = all.find(x => x.it.id === 'oil'); // το σέρβις του αυτοκόλλητου είναι ήδη στο ιστορικό: ισχύουν οι καταχωρίσεις
    if (oil && oil.last && oil.date && oil.date > m.seen) return;
    for (const x of all) {
      if (x.it.group !== 'svc' || !x.last || x.last.date >= m.seen || (!x.date && !x.kmDue)) continue;
      if (!(x.status === 'over' || (x.date && m.date && x.date <= m.date) || (x.kmDue && m.km && x.kmDue <= m.km))) continue;
      x.confirm = true; x.status = m.over ? 'over' : 'confirm'; x.date = m.date; x.kmDue = m.km; x.dateMo = d; x.pct = 0;
    }
  }

  function plan(catalog, docs, today) {
    const set = settings(docs), r = readings(docs), last = r[r.length - 1] || null, rt = rate(docs, set);
    const since = last ? Math.max(0, days(last.date, today)) : 0;
    const kmEst = last ? Math.round(last.km + (rt ? rt.v * since / 30.44 : 0)) : null;
    const ctx = { today, km: kmEst, rate: rt ? rt.v : null, soonDays: Math.max(30, set.remindDays, set.bundleDays), soonKm: set.soonKm };
    const all = items(catalog, docs).filter(i => !i.hidden).map(i => due(docs, i, ctx));
    const mk = mark(docs); if (mk) applyMark(mk, all, ctx);
    const svc = all.filter(d => d.it.group === 'svc' && d.date);
    const wear = all.filter(d => d.it.group === 'wear');
    let visit = null;
    if (svc.length || (mk && mk.date)) {
      const first = svc.reduce((m, d) => d.date < m ? d.date : m, mk && mk.date || svc[0].date);
      const when = first < today ? today : first;
      const lim = addDays(when, set.bundleDays);
      const inc = svc.filter(d => d.date <= lim || d.status === 'over').sort((a, b) => a.date < b.date ? -1 : 1);
      visit = { first, when, over: mk && first === mk.date ? mk.over : first <= today, mark: mk && first === mk.date ? mk : null, items: inc, km: kmEst !== null && rt ? Math.round(kmEst + rt.v * days(today, when) / 30.44) : kmEst };
    }
    return { mark: mk, set, last, rate: rt, kmEst, all, visit, unknown: all.filter(d => d.status === 'unknown' && !d.it.fixed && d.it.group === 'svc'), wear: wear.filter(d => d.status !== 'ok' && d.status !== 'cond'), fixed: all.filter(d => d.it.fixed) };
  }

  const ver = v => String(v).split('.').map(n => parseInt(n, 10) || 0);
  function newer(a, b) { const x = ver(a), y = ver(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; }

  return { days, addDays, addMonths, isDate, num, merge, restore, live, readings, rate, kmAt, years, services, lastDone, items, interval, due, settings, cost, mark, plan, newer };
});
