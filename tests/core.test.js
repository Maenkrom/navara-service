const t = require('node:test'), a = require('node:assert'), C = require('../core.js'), K = require('../catalog.js');
const D = (...l) => Object.fromEntries(l.map(d => [d.id, Object.assign({ u: 1 }, d)]));
const base = () => D({ id: 'r1', t: 'rec', date: '2024-11-28', km: 156099, items: ['oil', 'cabin'] }, { id: 'r2', t: 'rec', date: '2024-11-28', km: 156700, items: [] }, { id: 'o1', t: 'odo', date: '2027-01-01', km: 161584 });
const get = (p, id) => p.all.find(x => x.it.id === id);
t('μήνες στο τέλος του μήνα', () => { a.equal(C.addMonths('2024-02-29', 12), '2025-02-28'); a.equal(C.addMonths('2026-08-31', 6), '2027-02-28'); a.equal(C.addMonths('2026-12-02', 1), '2027-01-02'); });
t('ρυθμός από το ιστορικό, με τη μικρότερη ένδειξη της ίδιας μέρας', () => { const r = C.rate(base(), {}); a.ok(Math.abs(r.v - 5485 / 764 * 30.44) < .01); });
t('εκπρόθεσμο λάδι από μήνες, όχι από χιλιόμετρα', () => { const d = get(C.plan(K, base(), '2027-01-01'), 'oil'); a.equal(d.status, 'over'); a.equal(d.date, '2025-11-28'); a.ok(d.kmLeft > 0); });
t('άγνωστο μένει άγνωστο', () => { const p = C.plan(K, base(), '2027-01-01'); a.equal(get(p, 'brakefluid').status, 'unknown'); a.equal(get(p, 'kteo').status, 'unknown'); a.ok(p.unknown.some(x => x.it.id === 'brakefluid')); a.ok(!p.visit.items.some(x => x.it.id === 'brakefluid')); });
t('νέο σέρβις μεταφέρει το επόμενο', () => { const d = base(); d.n = { id: 'n', t: 'rec', date: '2027-01-10', km: 161700, items: ['oil'], u: 2 }; const o = get(C.plan(K, d, '2027-01-10'), 'oil'); a.equal(o.status, 'ok'); a.equal(o.date, '2028-01-10'); a.equal(o.kmDue, 176700); });
t('δική μου ρύθμιση για νωρίτερα', () => { const d = base(); d.n = { id: 'n', t: 'rec', date: '2027-01-01', km: 161584, items: ['oil'], u: 2 }; d['item-oil'] = { id: 'item-oil', t: 'item', item: 'oil', mode: 'own', km: 8000, mo: 6, u: 3 }; const o = get(C.plan(K, d, '2027-01-01'), 'oil'); a.equal(o.kmDue, 169584); a.equal(o.date, '2027-07-01'); a.equal(o.iv.km.src, 'own'); });
t('υπέρβαση χιλιομέτρων', () => { const d = base(); d.n = { id: 'n', t: 'odo', date: '2027-01-01', km: 172000, u: 2 }; const o = get(C.plan(K, d, '2027-01-01'), 'oil'); a.equal(o.status, 'over'); a.ok(o.kmLeft < 0); });
t('συγχώνευση: δύο συσκευές χωρίς απώλεια, διαγραφή δεν ανασταίνεται', () => {
  const pc = base(), ph = base(); pc.a = { id: 'a', t: 'odo', date: '2027-02-01', km: 162000, u: 10 }; ph.b = { id: 'b', t: 'rec', date: '2027-02-02', items: [], u: 11 }; ph.o1 = { id: 'o1', t: 'odo', del: 1, u: 12 };
  const srv = {}; C.merge(srv, Object.values(pc)); C.merge(srv, Object.values(ph)); C.merge(srv, Object.values(pc)); C.merge(pc, Object.values(srv)); C.merge(ph, Object.values(srv));
  a.deepEqual(pc, ph); a.ok(pc.a && pc.b); a.equal(pc.o1.del, 1);
});
t('ίδια ώρα αλλαγής: όλες οι συσκευές καταλήγουν στο ίδιο', () => { const x = { id: 'x', u: 5, v: 1 }, y = { id: 'x', u: 5, v: 2 }, p = {}, q = {}; C.merge(p, [x, y]); C.merge(q, [y, x]); a.deepEqual(p, q); });
t('επαναφορά διαγράφει τα μεταγενέστερα και κερδίζει παντού', () => { const cur = base(); cur.z = { id: 'z', t: 'odo', u: 50 }; const r = C.restore(cur, Object.values(base()), 100); a.equal(r.z.del, 1); C.merge(cur, Object.values(r)); a.equal(cur.z.del, 1); a.equal(cur.o1.u, 100); });
t('κόστος: εύρος, προτίμηση, λείπει τιμή', () => {
  const it = [{ id: 'q', name: 'Q', h: 1 }, { id: 'w', name: 'W', h: 0 }], P = [{ item: 'q', slot: 's', price: 10, qty: 2 }, { item: 'q', slot: 's', price: 30 }, { item: 'q', slot: 's', price: 1, alt: true }];
  let c = C.cost(it, P, 60); a.equal(c.lo, 80); a.equal(c.hi, 90); a.deepEqual(c.missing, ['W']); P[1].fav = true; c = C.cost(it, P, 60); a.equal(c.lo, 90); a.equal(c.hi, 90);
});
t('κενά δεδομένα δεν σπάνε', () => { const p = C.plan(K, {}, '2027-01-01'); a.equal(p.visit, null); a.equal(p.kmEst, null); });
t('σύγκριση εκδόσεων', () => { a.ok(C.newer('1.10.0', '1.9.9')); a.ok(!C.newer('1.0.0', '1.0.0')); });
const withMark = (x, m) => { const d = Object.assign(base(), x); d.r0 = { id: 'r0', t: 'rec', date: '2023-09-15', km: 150010, items: ['air', 'fuel', 'coolant', 'padsF'], u: 1 }; d.mark = Object.assign({ id: 'mark', t: 'mark', mo: '2027-09', km: 170000, seen: '2027-01-01', u: 2 }, m); return d; };
t('αυτοκόλλητο: καθορίζει το επόμενο σέρβις, τα παλιά γίνονται προς επιβεβαίωση', () => {
  const p = C.plan(K, withMark(), '2027-01-01'); for (const i of ['oil', 'air', 'fuel', 'cabin']) a.equal(get(p, i).status, 'confirm', i);
  a.equal(p.visit.over, false); a.equal(p.visit.first, '2027-09-01'); a.ok(p.visit.mark); a.equal(get(p, 'brakefluid').status, 'unknown'); a.equal(get(p, 'coolant').status, 'ok'); a.notEqual(get(p, 'padsF').status, 'confirm');
});
t('αυτοκόλλητο: εκπρόθεσμο μετά το τέλος του μήνα ή στα χιλιόμετρα', () => {
  a.equal(C.plan(K, withMark(), '2027-09-30').visit.over, false); const p = C.plan(K, withMark(), '2027-10-01'); a.equal(p.visit.over, true); a.equal(get(p, 'oil').status, 'over');
  const q = C.plan(K, withMark({ n: { id: 'n', t: 'odo', date: '2027-03-01', km: 170000, u: 2 } }), '2027-03-01'); a.equal(q.visit.over, true); a.equal(q.visit.first, '2027-03-01');
});
t('αυτοκόλλητο μόνο με χιλιόμετρα ή μόνο με μήνα', () => { const k = C.plan(K, withMark({}, { mo: '' }), '2027-01-01').visit; a.ok(k.first > '2028-01-01' && !k.over); const m = C.plan(K, withMark({}, { km: null }), '2027-01-01').visit; a.equal(m.first, '2027-09-01'); a.equal(C.mark(withMark({}, { mo: '', km: null })), null); });
t('αυτοκόλλητο: το σβήνει νεότερη αλλαγή λαδιού, όχι άλλη εργασία', () => {
  const w = C.plan(K, withMark({ n: { id: 'n', t: 'rec', date: '2027-02-01', km: 162000, items: ['wipers'], u: 2 } }), '2027-02-01'); a.ok(w.mark);
  const o = C.plan(K, withMark({ n: { id: 'n', t: 'rec', date: '2027-08-20', km: 166000, items: ['oil', 'air', 'fuel', 'cabin'], u: 2 } }), '2027-08-21'); a.equal(o.mark, null); a.equal(get(o, 'oil').date, '2028-08-20');
});
t('αυτοκόλλητο: αν βρεθεί το σέρβις και καταχωριστεί, μετρούν οι καταχωρίσεις', () => { const p = C.plan(K, withMark({ n: { id: 'n', t: 'rec', date: '2026-09-15', km: 160000, items: ['oil', 'cabin'], u: 2 } }), '2027-01-01'); a.equal(get(p, 'oil').status, 'ok'); a.equal(get(p, 'fuel').status, 'over'); a.ok(p.all.every(x => x.status !== 'confirm')); });
t('ανά έτος: μετρημένο, εκτίμηση, άγνωστο', () => {
  const d = D({ id: 'a', t: 'rec', date: '2020-06-01', type: 'Επισκευή', items: [], cost: 50 }, { id: 'b', t: 'rec', date: '2021-12-31', km: 1000, type: 'Σέρβις', items: ['oil'] }, { id: 'c', t: 'rec', date: '2022-07-01', km: 9000, type: 'Σέρβις', items: ['oil'], cost: 100 }, { id: 'e', t: 'odo', date: '2023-01-01', km: 15000 }, { id: 'f', t: 'odo', date: '2025-01-01', km: 35000 });
  const y = Object.fromEntries(C.years(d).map(x => [x.y, x]));
  a.equal(y[2020].km, null); a.equal(y[2020].cost, 50); a.equal(y[2020].svc, 0); a.equal(y[2021].cost, null); a.equal(y[2021].unpaid, 1);
  a.ok(y[2022].km > 13900 && y[2022].km < 14000); a.equal(y[2022].est, false); a.equal(y[2023].est, true); a.equal(y[2024].est, true); a.equal(y[2023].km + y[2024].km, 20000); a.equal(y[2025].km, null);
  a.deepEqual(C.services(d).map(x => [x.km, x.d]), [[1000, null], [9000, 8000]]); a.deepEqual(C.years({}), []);
});
