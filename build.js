/* node build.js [έκδοση] : βάζει την έκδοση παντού, τον κώδικα της γέφυρας μέσα στην εφαρμογή και τα αποτυπώματα στο version.json */
const fs = require('fs'), sha = f => require('crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const j = JSON.parse(fs.readFileSync('version.json')), v = process.argv[2] || j.version, apk = 'apk/navara-service.apk';
fs.writeFileSync('sw.js', fs.readFileSync('sw.js', 'utf8').replace(/'navara-[\d.]+'/, `'navara-${v}'`));
fs.writeFileSync('app.js', fs.readFileSync('app.js', 'utf8').replace(/const VERSION = '[\d.]+'/, `const VERSION = '${v}'`));
fs.writeFileSync('bridge-code.js', '/* Παράγεται από το build.js */\nself.BRIDGE_CODE = ' + JSON.stringify(fs.readFileSync('bridge/Code.gs', 'utf8')) + ';\n');
/* native: ο μικρότερος αριθμός APK που αρκεί για αυτή την έκδοση. Ανεβαίνει μόνο όταν η σελίδα ζητά νέα λειτουργία από τον κώδικα Android */
j.version = v; j.native = j.native || 1; j.files = {};
for (const f of ['index.html', 'style.css', 'core.js', 'catalog.js', 'bridge-code.js', 'app.js', 'manifest.webmanifest', 'fonts/commissioner-greek.woff2', 'fonts/commissioner-latin.woff2', 'icons/icon-192.png', 'icons/icon-512.png']) j.files[f] = sha(f);
if (fs.existsSync(apk)) j.apk = { file: apk, sha256: sha(apk) };
fs.writeFileSync('version.json', JSON.stringify(j, null, 2) + '\n');
console.log('v' + v);
