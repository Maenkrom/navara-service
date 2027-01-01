/* node tests/app.js <αρχείο δεδομένων> [φάκελος εικόνων] : η σελίδα όπως τρέχει μέσα στο APK, με εικονική γέφυρα Android. Κάθε αρχείο έρχεται από τον φάκελο, όπως στο κινητό */
const { chromium, devices } = require('playwright'), fs = require('fs'), path = require('path'), a = require('assert'), { world, KEY } = require('./fake-google.js');
const root = path.join(__dirname, '..'), seed = process.argv[2], out = process.argv[3], U = 'https://maenkrom.github.io/navara-service/', mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', woff2: 'font/woff2' };
(async () => {
  const V = JSON.parse(fs.readFileSync(path.join(root, 'version.json'))), br = await chromium.launch(), G = world(), errs = []; let online = true, remote = V, page = V.version;
  const c = await br.newContext({ ...devices['Pixel 7'], locale: 'el-GR', timezoneId: 'Europe/Athens' }), log = [];
  await c.exposeFunction('__log', x => { log.push(x); });
  await c.addInitScript(() => { const L = (...x) => self.__log(x); self.__code = 10100; self.__fail = '';
    self.NavaraApp = { code: () => self.__code, ready: () => L('ready'), save: (...x) => { L('save', ...x); return self.__fail; }, copy: t => { L('copy', t); return true; }, print: t => L('print', t), update: (v, f) => L('update', v, f), install: s => L('install', s) }; });
  await c.route('**/*', r => { const u = new URL(r.request().url()); if (u.origin + '/navara-service/' !== U) return u.host === 'script.google.com' && online ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: G.raw(r.request().postData()) }) : r.abort();
    const f = u.pathname.slice('/navara-service/'.length) || 'index.html'; if (f === 'version.json') return online ? r.fulfill({ json: remote }) : r.abort(); let b = fs.readFileSync(path.join(root, f)); if (f === 'app.js') b = String(b).replace(`VERSION = '${V.version}'`, `VERSION = '${page}'`); return r.fulfill({ body: b, contentType: mime[f.split('.').pop()] }); });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(String(e))); await p.clock.install({ time: new Date('2027-01-01T10:00:00+02:00') }); await p.goto(U);
  const act = (x, v) => p.locator(`[data-a="${x}"]${v === undefined ? '' : `[data-x="${v}"]`}:visible`).first().click(), last = async k => { await p.waitForTimeout(50); return log.filter(l => l[0] === k).pop(); }, toast = s => p.locator('#toast', { hasText: s }).waitFor(), store = () => p.evaluate(() => JSON.parse(localStorage['navara.docs'] || '{}'));
  a.ok(await last('ready')); a.ok(!(await p.evaluate(() => navigator.serviceWorker.getRegistration())), 'χωρίς service worker'); if (out) await p.screenshot({ path: path.join(out, 'apk-first.png') });
  // φόρτωση αρχείου, όχι αυτόματο αντίγραφο στην πρώτη εκτέλεση
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), act('import')]); await fc.setFiles(seed); await p.locator('.odo').waitFor(); const n = Object.keys(await store()).length; await p.reload(); await p.locator('.odo').waitFor(); a.ok(!await last('save')); if (out) await p.screenshot({ path: path.join(out, 'apk-home.png') });
  // κουμπί πίσω: φύλλο, μετά αρχική, μετά έξοδος
  await act('tab', 'set'); await act('calc'); const back = () => p.evaluate(() => self.NavaraBack()); a.equal(await back(), true); a.equal(await p.evaluate(() => document.querySelector('dialog').open), false); a.equal(await back(), true); a.equal(await back(), false);
  // αποθήκευση, αντιγραφή, εκτύπωση
  await act('tab', 'set'); await act('export'); await toast('φάκελος Navara'); const sv = await last('save'); a.match(sv[1], /^2027-01-01_Προσωπικά_Navara-Δεδομένα_v01\.json$/); a.equal(JSON.parse(sv[2]).docs.length, n); a.equal(sv[4], false);
  await p.evaluate(() => { self.__fail = 'Δεν αποθηκεύτηκε'; }); await act('export'); await toast('Δεν αποθηκεύτηκε'); await p.evaluate(() => { self.__fail = ''; });
  await act('report'); await act('print'); a.match((await last('print'))[1], /Navara-Αναφορά_v01$/); a.ok((await p.evaluate(() => document.querySelector('#print').textContent)).includes('αναφορά συντήρησης'));
  await act('cal'); await act('ics'); a.equal((await last('save'))[4], true); await act('close');
  // σύνδεση Drive με εικονικό Google, σύνδεσμος για άλλη συσκευή
  await act('setup'); await act('code'); a.match((await last('copy'))[1], /const KEY = '/); await p.evaluate(k => { const v = JSON.parse(localStorage['navara.dev']); v.newKey = k; localStorage['navara.dev'] = JSON.stringify(v); }, KEY); await p.reload(); await act('tab', 'set'); await act('setup'); await p.fill('[name=url]', 'https://script.google.com/macros/s/AKfy_test/exec'); await p.click('dialog .btn.p:not([type])'); await p.getByText('Στο Drive', { exact: true }).waitFor();
  await act('tab', 'set'); await act('setup'); await act('cfg'); a.ok((await last('copy'))[1].startsWith(U + '#NAVARA1:')); await act('close');
  // χωρίς internet ανοίγει και κρατά τις αλλαγές
  online = false; await p.reload(); await p.locator('.odo').waitFor(); await act('odo'); await p.fill('[name=km]', '161.900'); await p.click('dialog .btn.p'); await p.clock.runFor(4000); await p.getByText('Δεν συγχρονίστηκε').waitFor(); online = true;
  // αναβάθμιση σελίδας
  remote = { ...V, version: '1.9.9', changes: ['Δοκιμή'] }; await act('tab', 'set'); await act('check'); await p.getByText('Νέα έκδοση 1.9.9').waitFor(); await act('upgrade'); await p.waitForTimeout(300); const up = await last('update'); a.equal(up[1], '1.9.9'); a.deepEqual(JSON.parse(up[2]), V.files);
  await p.evaluate(() => NavaraUpdated('δεν κατέβηκε')); await toast('δεν κατέβηκε'); a.ok(await p.locator('[data-a=upgrade]').isEnabled());
  page = '1.9.9'; await act('upgrade'); await p.waitForTimeout(300); await Promise.all([p.waitForNavigation(), p.evaluate(() => NavaraUpdated(''))]); await toast(`Αναβάθμιση από ${V.version} σε 1.9.9. Τα δεδομένα σου διατηρήθηκαν`); if (out) await p.screenshot({ path: path.join(out, 'apk-upgraded.png') }); a.ok(Object.keys(await store()).length > n);
  // έκδοση που θέλει νέο APK
  remote = { ...V, version: '2.0.0', native: 20000 }; await act('tab', 'set'); await act('check'); await p.getByText('χρειάζεται νέα εγκατάσταση').waitFor(); await act('upgrade'); await p.waitForTimeout(300); a.equal((await last('install'))[1], V.apk.sha256); await p.evaluate(() => NavaraUpdated('Επίτρεψε την εγκατάσταση')); await toast('Επίτρεψε');
  // εβδομαδιαίο αντίγραφο
  await p.clock.setFixedTime(new Date('2027-01-07T10:00:00+02:00')); log.length = 0; await p.reload(); await p.locator('.odo').waitFor(); a.ok(!await last('save')); await p.clock.setFixedTime(new Date('2027-01-08T10:00:00+02:00')); await p.reload(); await p.locator('.odo').waitFor(); a.match((await last('save'))[1], /^2027-01-08_Προσωπικά_Navara-AUTO_v01\.json$/); log.length = 0; await p.reload(); await p.locator('.odo').waitFor(); a.ok(!await last('save'));
  a.deepEqual(errs, []); console.log('OK'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
