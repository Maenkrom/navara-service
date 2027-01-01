const t = require('node:test'), a = require('node:assert'), { world } = require('./fake-google.js');
t('λάθος κωδικός απορρίπτεται', () => a.equal(world().call({ op: 'ping' }, 'x').err, 'key'));
t('δύο συσκευές: καμία εγγραφή δεν χάνεται', () => { const w = world(); w.call({ op: 'sync', docs: [{ id: 'a', u: 1 }] }); const r = w.call({ op: 'sync', docs: [{ id: 'b', u: 2 }] }); a.deepEqual(r.docs.map(d => d.id).sort(), ['a', 'b']); a.equal(w.call({ op: 'sync', docs: [{ id: 'a', u: 0, old: 1 }] }).n, 0); });
t('χαλασμένο αρχείο δεν πατιέται', () => { const w = world(); w.call({ op: 'sync', docs: [{ id: 'a', u: 1 }] }); const f = w.roots[0].files[0]; f.c = '{κομμένο'; a.equal(w.call({ op: 'sync', docs: [{ id: 'b', u: 2 }] }).ok, false); a.equal(f.c, '{κομμένο'); });
t('αντίγραφα: ένα ανά μέρα, 90 ημέρες και ένα ανά μήνα, ανάκτηση', () => { const w = world(); for (let i = 0; i < 200; i++) { w.call({ op: 'sync', docs: [{ id: 'a', u: i + 1 }] }); w.tick(1); } const l = w.call({ op: 'list' }).files; a.ok(l.length >= 90 && l.length <= 97, String(l.length)); a.equal(JSON.parse(w.call({ op: 'get', id: l[0].id }).data).docs[0].u, 200); a.equal(w.call({ op: 'get', id: 'f1' }).err, 'notfound'); });
t('ημερολόγιο: ενημέρωση στη θέση του, σβήσιμο μόνο δικών του', () => {
  const w = world(); w.ev.mine = { id: 'mine' }; const E = (id, date, x) => Object.assign({ id, date, title: id, remind: 21 }, x);
  a.equal(w.call({ op: 'calendar', events: [E('visit', '2027-01-08', { soft: true }), E('kteo', '2028-12-02', { remind: 60 })] }).made, 2);
  const v = Object.values(w.ev).find(e => e.ti === 'visit'); v.d = new Date(2027, 0, 20);
  w.call({ op: 'calendar', events: [E('visit', '2027-01-09', { soft: true })] }); a.equal(w.local(v.d), '2027-01-20');
  a.equal(Object.keys(w.ev).length, 2); a.ok(w.ev.mine);
  w.call({ op: 'calendar', events: [E('visit', '2028-01-09')] }); a.equal(w.local(v.d), '2028-01-09');
});
t('ημερολόγιο: αποτυχία στη μέση δεν αφήνει διπλά', () => { const w = world(); const E = [1, 2, 3].map(i => ({ id: 'x' + i, date: '2027-05-0' + i, title: 't' })); w.failAt = 3; a.equal(w.call({ op: 'calendar', events: E }).ok, false); w.call({ op: 'calendar', events: E }); a.equal(Object.keys(w.ev).length, 3); });
t('αναφορές με αύξουσα έκδοση', () => { const w = world(); a.match(w.call({ op: 'report', html: 'x' }).name, /v01\.pdf$/); a.match(w.call({ op: 'report', html: 'x' }).name, /v02\.pdf$/); });
const PN = '2027-01-01_Προσωπικά_Navara-Παραστατικό-abc12345_v01.jpg';
t('παραστατικά: ανέβασμα χωρίς διπλά, ανάγνωση, Κάδος', () => {
  const w = world(), F = { op: 'file', name: PN, mime: 'image/jpeg', data: Buffer.from('φωτό').toString('base64') }; const x = w.call(F), y = w.call(F); a.ok(x.ok); a.equal(x.id, y.id);
  const d = w.roots[0].subs.find(s => s.name === 'Παραστατικά'); a.equal(d.files.length, 1); a.equal(Buffer.from(w.call({ op: 'fileget', id: x.id }).data, 'base64').toString(), 'φωτό'); a.equal(w.call({ op: 'filetrash', id: x.id }).gone, true); a.equal(d.files[0].tr, true);
});
t('παραστατικά: άλλα αρχεία, τύποι και ονόματα απορρίπτονται', () => { const w = world(); w.call({ op: 'sync', docs: [{ id: 'a', u: 1 }] }); const f = w.roots[0].files[0]; a.equal(w.call({ op: 'fileget', id: f.id }).err, 'notfound'); a.equal(w.call({ op: 'filetrash', id: f.id }).gone, false); a.ok(!f.tr); a.equal(w.call({ op: 'file', name: PN, mime: 'text/html', data: 'eA==' }).err, 'file'); a.equal(w.call({ op: 'file', name: '../x.jpg', mime: 'image/jpeg', data: 'eA==' }).err, 'file'); });
