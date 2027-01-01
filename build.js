/* node build.js [έκδοση] : βάζει την έκδοση παντού και τον κώδικα της γέφυρας μέσα στην εφαρμογή */
const fs = require('fs'), v = process.argv[2] || JSON.parse(fs.readFileSync('version.json')).version;
const j = JSON.parse(fs.readFileSync('version.json')); j.version = v; fs.writeFileSync('version.json', JSON.stringify(j, null, 2) + '\n');
fs.writeFileSync('sw.js', fs.readFileSync('sw.js', 'utf8').replace(/'navara-[\d.]+'/, `'navara-${v}'`));
fs.writeFileSync('app.js', fs.readFileSync('app.js', 'utf8').replace(/const VERSION = '[\d.]+'/, `const VERSION = '${v}'`));
fs.writeFileSync('bridge-code.js', '/* Παράγεται από το build.js */\nself.BRIDGE_CODE = ' + JSON.stringify(fs.readFileSync('bridge/Code.gs', 'utf8')) + ';\n');
console.log('v' + v);
