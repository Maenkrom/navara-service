/* Η γέφυρα σε προσομοίωση Google (Drive, Calendar). Δεν αγγίζει πραγματικό λογαριασμό. */
const a = require('node:assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const KEY = 'k'.repeat(32);
function world() {
  let n = 0, clock = Date.parse('2027-01-01T10:00:00Z'); const byId = {};
  const iter = l => { let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; };
  const files = {}; const file = (name, c, mime) => { const f = files['f' + (++n)] = { id: 'f' + n, name, c, mime, tr: false, getParents: () => iter(Object.values(byId).filter(d => d.files.includes(f))), getId: () => f.id, getName: () => f.name, getUrl: () => 'u', setContent: x => { f.c = x; }, getSize: () => f.c.length, getBlob: () => ({ getDataAsString: () => f.c, getBytes: () => f.c, getContentType: () => f.mime }), setTrashed: x => { f.tr = x; }, setName: x => { f.name = x; } }; return f; };
  const folder = name => { const F = { id: 'd' + (++n), name, files: [], subs: [], getId: () => F.id, getUrl: () => 'https://drive/' + F.id, isTrashed: () => false, getFilesByName: x => iter(F.files.filter(f => !f.tr && f.name === x)), getFiles: () => iter(F.files.filter(f => !f.tr)), getFoldersByName: x => iter(F.subs.filter(s => s.name === x)), createFolder: x => { const s = folder(x); F.subs.push(s); return s; }, createFile: (x, c) => { const f = typeof x === 'string' ? file(x, c) : file(x.name, x.bytes || 'pdf', x.mime); F.files.push(f); return f; } }; byId[F.id] = F; return F; };
  const props = {}, ev = {}; const local = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const w = { ev, props, roots: [], tick: d => clock += d * 864e5, failAt: 0 };
  class FD extends Date { constructor(...x) { x.length ? super(...x) : super(clock); } static now() { return clock; } }
  const ctx = { JSON, Object, Array, String, Number, Math, isFinite, Date: FD,
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: s => ({ s, setMimeType() { return this; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    DriveApp: { createFolder: x => { const f = folder(x); w.roots.push(f); return f; }, getFolderById: i => { if (!byId[i]) throw Error('no'); return byId[i]; }, getFileById: i => { if (!files[i]) throw Error('no'); return files[i]; } },
    Session: { getScriptTimeZone: () => 'x' },
    Utilities: { formatDate: (d, z, f) => f === 'HHmmss' ? '100000' : local(d), base64Decode: s => Buffer.from(s, 'base64'), base64Encode: b => Buffer.from(b).toString('base64'), newBlob: (bytes, mime, name) => ({ bytes, mime, name, getAs: () => ({ setName(x) { this.name = x; return this; } }) }) },
    CalendarApp: { getDefaultCalendar: () => ({ getEventById: i => ev[i] || null, createAllDayEvent: (ti, d) => { if (w.failAt && --w.failAt === 0) throw Error('quota'); const e = { id: 'e' + (++n), ti, d, tags: {}, rem: [], getId: () => e.id, setTag: (k, v) => e.tags[k] = v, getTag: k => e.tags[k], getTitle: () => e.ti, setTitle: x => e.ti = x, getAllDayStartDate: () => e.d, setAllDayDate: x => e.d = x, setDescription: x => e.de = x, removeAllReminders: () => e.rem = [], addPopupReminder: m => { a.ok(m <= 40320); e.rem.push(m); }, addEmailReminder: m => e.rem.push(m), deleteEvent: () => delete ev[e.id] }; ev[e.id] = e; return e; } }) } };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../bridge/Code.gs'), 'utf8').replace('__KEY__', KEY), ctx);
  w.call = (o, k) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ key: k || KEY }, o)) } }).s); w.raw = s => ctx.doPost({ postData: { contents: s } }).s; w.local = local; return w;
}
module.exports = { world, KEY };
