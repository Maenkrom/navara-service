/* Navara Σέρβις · γέφυρα για Google Drive και Google Calendar (Apps Script)
   Τρέχει στον δικό σου λογαριασμό. Όποιος έχει διεύθυνση και κωδικό διαβάζει και γράφει τα δεδομένα. */
const KEY = '__KEY__';
const BRIDGE = 2; // 2: φωτογραφίες και PDF παραστατικών
const ROOT = 'Navara Σέρβις', DATA = 'navara-data.json', BACK = 'Αντίγραφα', REP = 'Αναφορές', PAP = 'Παραστατικά';
const KEEP_DAYS = 90;
const MARK = 'navaraId';

function doGet() { return out_({ ok: true, app: 'navara-service', bridge: BRIDGE }); }
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const b = JSON.parse(e.postData.contents);
    if (KEY.length < 20 || b.key !== KEY) return out_({ ok: false, err: 'key' });
    lock.waitLock(25000);
    if (b.op === 'ping') return out_({ ok: true, bridge: BRIDGE, folder: root_().getUrl() });
    if (b.op === 'sync') return out_(sync_(b));
    if (b.op === 'list') return out_(list_());
    if (b.op === 'get') return out_(get_(b));
    if (b.op === 'report') return out_(report_(b));
    if (b.op === 'calendar') return out_(calendar_(b));
    if (b.op === 'file') return out_(file_(b));
    if (b.op === 'fileget') return out_(fileget_(b));
    if (b.op === 'filetrash') return out_(filetrash_(b));
    return out_({ ok: false, err: 'op' });
  } catch (err) { return out_({ ok: false, err: String(err && err.message || err) }); }
  finally { try { lock.releaseLock(); } catch (x) {} }
}
/* Τρέξε την μία φορά από το Apps Script αν θέλεις να δώσεις άδειες πριν την ανάπτυξη */
function authorize() { root_(); CalendarApp.getDefaultCalendar().getName(); }

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function root_() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('root');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (x) {} }
  const f = DriveApp.createFolder(ROOT); p.setProperty('root', f.getId()); return f;
}
function sub_(name) { const r = root_(), it = r.getFoldersByName(name); return it.hasNext() ? it.next() : r.createFolder(name); }
function put_(folder, name, text) {
  const it = folder.getFilesByName(name);
  if (it.hasNext()) { const f = it.next(); f.setContent(text); return f; }
  return folder.createFile(name, text, 'application/json');
}
function read_() {
  const it = root_().getFilesByName(DATA);
  if (!it.hasNext()) return {};
  const o = JSON.parse(it.next().getBlob().getDataAsString('UTF-8')); // αν είναι χαλασμένο σταματά εδώ, δεν το πατά
  const m = {}; (o.docs || []).forEach(d => m[d.id] = d); return m;
}
function wins_(a, b) { return !a || (b.u !== a.u ? b.u > a.u : JSON.stringify(b) > JSON.stringify(a)); }
function today_() { return Utilities.formatDate(new Date(), 'Europe/Athens', 'yyyy-MM-dd'); }
function pack_(m) { return JSON.stringify({ app: 'navara-service', schema: 1, saved: new Date().toISOString(), docs: Object.keys(m).map(k => m[k]) }); }

function sync_(b) {
  if (!Array.isArray(b.docs)) return { ok: false, err: 'docs' };
  const m = read_(), before = pack_(m); let n = 0;
  b.docs.forEach(d => { if (d && typeof d.id === 'string' && d.id && isFinite(d.u) && wins_(m[d.id], d) && JSON.stringify(m[d.id]) !== JSON.stringify(d)) { m[d.id] = d; n++; } });
  if (b.keep && Object.keys(m).length) // στιγμιότυπο πριν από επαναφορά ή αναβάθμιση
    put_(sub_(BACK), today_() + '_Προσωπικά_Navara-Αντίγραφο-' + Utilities.formatDate(new Date(), 'Europe/Athens', 'HHmmss') + '.json', before);
  if (n) {
    put_(root_(), DATA, pack_(m));
    put_(sub_(BACK), today_() + '_Προσωπικά_Navara-Αντίγραφο.json', pack_(m));
    prune_();
  }
  return { ok: true, n: n, docs: Object.keys(m).map(k => m[k]) };
}
function backs_() {
  const L = [], it = sub_(BACK).getFiles();
  while (it.hasNext()) { const f = it.next(), n = f.getName(); if (/^\d{4}-\d\d-\d\d_.*\.json$/.test(n)) L.push({ f: f, n: n }); }
  return L.sort((a, b) => a.n < b.n ? 1 : -1);
}
/* Κρατά 90 ημέρες και ένα αντίγραφο ανά μήνα για πάντα. Τα υπόλοιπα πάνε στον Κάδο. */
function prune_() {
  const lim = Utilities.formatDate(new Date(Date.now() - KEEP_DAYS * 864e5), 'Europe/Athens', 'yyyy-MM-dd'), seen = {};
  backs_().forEach(x => { const mo = x.n.slice(0, 7); if (x.n.slice(0, 10) >= lim) { seen[mo] = 1; return; } if (!seen[mo]) { seen[mo] = 1; return; } x.f.setTrashed(true); });
}
function list_() { return { ok: true, folder: root_().getUrl(), files: backs_().slice(0, 100).map(x => ({ id: x.f.getId(), name: x.n, size: x.f.getSize() })) }; }
function get_(b) {
  const hit = backs_().filter(x => x.f.getId() === String(b.id))[0];
  return hit ? { ok: true, name: hit.n, data: hit.f.getBlob().getDataAsString('UTF-8') } : { ok: false, err: 'notfound' };
}
function report_(b) {
  if (typeof b.html !== 'string') return { ok: false, err: 'html' };
  const folder = sub_(REP), stem = today_() + '_Προσωπικά_Navara-Αναφορά_v'; let v = 1;
  const name = () => stem + ('0' + v).slice(-2) + '.pdf';
  while (folder.getFilesByName(name()).hasNext()) v++;
  const f = folder.createFile(Utilities.newBlob(b.html, 'text/html', 'r.html').getAs('application/pdf').setName(name()));
  return { ok: true, name: f.getName(), url: f.getUrl() };
}
/* Παραστατικά: το ίδιο όνομα δεν ανεβαίνει δεύτερη φορά, ώστε μια επανάληψη μετά από διακοπή να μην αφήνει διπλά */
const MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf' };
function file_(b) {
  if (!MIME[b.mime] || !/^\d{4}-\d\d-\d\d_Προσωπικά_Navara-Παραστατικό-[a-z0-9]{6,20}_v01\.[a-z]{3,4}$/.test(b.name || '') || typeof b.data !== 'string' || !b.data) return { ok: false, err: 'file' };
  const folder = sub_(PAP), it = folder.getFilesByName(b.name);
  const f = it.hasNext() ? it.next() : folder.createFile(Utilities.newBlob(Utilities.base64Decode(b.data), b.mime, b.name));
  return { ok: true, id: f.getId(), url: f.getUrl() };
}
function paper_(id) { // μόνο αρχεία μέσα στον φάκελο Παραστατικά
  try { const f = DriveApp.getFileById(String(id)), me = sub_(PAP).getId(), p = f.getParents(); while (p.hasNext()) if (p.next().getId() === me) return f; } catch (x) {}
  return null;
}
function fileget_(b) { const f = paper_(b.id); if (!f) return { ok: false, err: 'notfound' }; const c = f.getBlob(); return { ok: true, name: f.getName(), mime: c.getContentType(), data: Utilities.base64Encode(c.getBytes()) }; }
function filetrash_(b) { const f = paper_(b.id); if (f) f.setTrashed(true); return { ok: true, gone: !!f }; } // στον Κάδο, επαναφέρεται για 30 ημέρες

/* Ένα γεγονός ανά υπενθύμιση. Ενημερώνεται στη θέση του, και σβήνονται μόνο όσα έφτιαξε η εφαρμογή. */
function calendar_(b) {
  if (!Array.isArray(b.events)) return { ok: false, err: 'events' };
  const cal = CalendarApp.getDefaultCalendar(), p = PropertiesService.getScriptProperties();
  const map = JSON.parse(p.getProperty('cal') || '{}'), next = {}, today = today_(); let made = 0, upd = 0, gone = 0;
  const find = id => { try { const e = map[id] && cal.getEventById(map[id]); return e && e.getTag(MARK) === id ? e : null; } catch (x) { return null; } };
  const day = s => { const a = s.split('-').map(Number); return new Date(a[0], a[1] - 1, a[2]); };
  let done = false;
  try {
    b.events.slice(0, 40).forEach(x => {
      if (!/^[\w-]+$/.test(x.id) || !/^\d{4}-\d\d-\d\d$/.test(x.date)) return;
      let e = find(x.id);
      if (!e) { e = cal.createAllDayEvent(x.title, day(x.date)); e.setTag(MARK, x.id); made++; }
      else {
        const at = Utilities.formatDate(e.getAllDayStartDate(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
        if (at !== x.date && !(x.soft && at >= today)) e.setAllDayDate(day(x.date)); // ό,τι μετακίνησες στο μέλλον μένει εκεί όταν το σέρβις είναι ήδη εκπρόθεσμο
        if (e.getTitle() !== x.title) e.setTitle(x.title);
        upd++;
      }
      next[x.id] = e.getId();
      e.setDescription(x.text || ''); e.removeAllReminders();
      const d = Math.max(1, Math.min(28, Number(x.remind) || 14));
      e.addPopupReminder(d * 1440); e.addEmailReminder(d * 1440); if (d > 1) e.addPopupReminder(1440);
    });
    Object.keys(map).forEach(id => { if (!next[id]) { const e = find(id); if (e) { e.deleteEvent(); gone++; } } });
    done = true;
  } finally { p.setProperty('cal', JSON.stringify(done ? next : Object.assign({}, map, next))); } // σε αποτυχία στη μέση κρατάμε και τους παλιούς δεσμούς
  return { ok: true, made: made, upd: upd, gone: gone };
}
