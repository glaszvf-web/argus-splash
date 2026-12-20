// 把任意 index.html 里的内联 script 切出来逐个 node --check。
// 与 tools/extract-html-js.js 的区别：那个写死读 src/boot/index.html，这个吃参数，用来验打包后的插件包。
//
//   node tools/check-inline-pkg.mjs <index.html 绝对路径>
//
// 通过输出 OK n 段；失败输出每段的报错并 exit 1。

import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const target = process.argv[2];
if (!target) { console.error('用法: node check-inline-pkg.mjs <index.html>'); process.exit(2); }

const html = readFileSync(target, 'utf8');
const re = /<script([^>]*)>([\s\S]*?)<\/script>/g;
const outDir = join(here, '..', 'build', 'syntax-pkg');
mkdirSync(outDir, { recursive: true });

let m, i = 0, written = 0, failed = 0;
while ((m = re.exec(html))) {
  i++;
  const attrs = m[1] || '';
  const code = m[2];
  if (!code.trim()) continue;
  // importmap / JSON 载荷不是 JS，跳过（总册 10.1 的验收口径就是这么写的）
  if (/type\s*=\s*["'](importmap|application\/json)["']/.test(attrs)) continue;
  const isModule = /type\s*=\s*["']module["']/.test(attrs) || /\bimport\s/.test(code) || /\bexport\s/.test(code);
  const p = join(outDir, 'chunk_' + String(i).padStart(2, '0') + (isModule ? '.mjs' : '.js'));
  writeFileSync(p, code, 'utf8');
  written++;
  try {
    execFileSync(process.execPath, ['--check', p], { stdio: 'pipe' });
  } catch (e) {
    failed++;
    console.error('FAIL ' + p);
    console.error(String(e.stderr || e.message).split('\n').slice(0, 6).join('\n'));
  }
}
console.log((failed ? 'FAILED ' + failed : 'OK') + ' / ' + written + ' 段');
process.exit(failed ? 1 : 0);
