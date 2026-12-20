// 检查 index.html 里所有「内联普通脚本」的语法。
// 为什么要有它：这个工程的主流程全在 index.html 的内联 <script> 里，
// 一旦有语法错，页面会静默停在某个时间点，而截图只会看到「没动」，
// 很容易被当成动画bug查半天。改完内联脚本先跑这个，零成本拦一道。
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';

const file = process.argv[2] || path.join(process.cwd(), 'index.html');
const html = fs.readFileSync(file, 'utf8');
const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
let m, idx = 0, bad = 0, checked = 0;
while ((m = re.exec(html))) {
  const attrs = m[1] || '';
  if (/\bsrc\s*=/.test(attrs)) continue;                 // 外链不归这里管
  if (/type\s*=\s*["']module["']/.test(attrs)) continue;  // module 另测
  if (/type\s*=\s*["']importmap["']/.test(attrs)) continue;
  idx++;
  const code = m[2];
  if (!code.trim()) continue;
  checked++;
  const line = html.slice(0, m.index).split('\n').length;
  try {
    new vm.Script(code, { filename: `${path.basename(file)}#inline@${line}` });
  } catch (e) {
    bad++;
    console.log(`FAIL  script#${idx} @line ${line}: ${e.message}`);
  }
}
console.log(bad === 0 ? `SYNTAX OK (${checked} inline blocks)` : `SYNTAX FAIL (${bad}/${checked})`);
process.exit(bad === 0 ? 0 : 1);
