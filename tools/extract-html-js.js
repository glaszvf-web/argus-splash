// 把 index.html 里的内联 script 逐个切出来，交给 node --check 验语法。
// 页面脚本里有 import，所以必须写成 .mjs 才能被当作 module 解析。
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'src/boot/index.html'), 'utf8');
const re = /<script([^>]*)>([\s\S]*?)<\/script>/g;
const outDir = path.join(root, 'build/syntax');
fs.mkdirSync(outDir, { recursive: true });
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
console.log(written.join('\n'));
