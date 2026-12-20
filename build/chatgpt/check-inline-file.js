// 对任意一份 index.html 做内联脚本语法检查（打包后复核用）
const fs = require('fs');
const path = require('path');
const os = require('os');

const htmlPath = process.argv[2];
if (!htmlPath) { console.error('usage: node check-inline-file.js <index.html>'); process.exit(1); }
const html = fs.readFileSync(htmlPath, 'utf8');
const re = /<script([^>]*)>([\s\S]*?)<\/script>/g;
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inline-chk-'));
let m, i = 0;
const written = [];
while ((m = re.exec(html))) {
  i++;
  const attrs = m[1] || '';
  const code = m[2];
  if (!code.trim()) continue;
  const isModule = /type\s*=\s*["']module["']/.test(attrs) || /\bimport\s/.test(code) || /\bexport\s/.test(code);
  const p = path.join(outDir, 'chunk_' + String(i).padStart(2, '0') + (isModule ? '.mjs' : '.js'));
  fs.writeFileSync(p, code, 'utf8');
  written.push(p);
}
console.log(outDir);
written.forEach((p) => console.log(p));
