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
