// 移除八屏 → 中心的虚线引线（用户 2026-11-22 要求：第一阶段、第二阶段都不留）
// 对 src 主页面与两个插件包内的 boot/index.html 做同样三处定点替换，幂等。
import fs from 'node:fs';

const CSS_OLD = `  #links{position:absolute;inset:0;z-index:5;pointer-events:none;
    /* 八条引线都从画面中心出发，前 18% 挤在一起就成了一团白噪点
       （推镜到反应堆特写时特别明显）。中心挖空，只留外侧那一段。 */
    mask-image:radial-gradient(circle at 50% 50%, transparent 17%, #000 34%);
    -webkit-mask-image:radial-gradient(circle at 50% 50%, transparent 17%, #000 34%)}`;

const CSS_NEW = `  /* 2026-11-22 用户要求移除八屏到中心的虚线引线：整层直接隐藏，path/dot 也不再创建 */
  #links{display:none}`;

const CREATE_OLD = `    var left = d.x + d.w < W / 2;
    var sy = d.y + d.h / 2;
    var sx = left ? d.x + d.w : d.x;
    var midX = (sx + cx) / 2;
    var path = document.createElementNS(NS, 'path');
    path.setAttribute('d', 'M ' + cx + ' ' + cy + ' L ' + midX + ' ' + cy + ' L ' + midX + ' ' + sy + ' L ' + sx + ' ' + sy);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'rgba(110,231,255,0.16)');
    path.setAttribute('stroke-width', '1');
    path.setAttribute('stroke-dasharray', '3 5');
    svg.appendChild(path);
    d.path = path;
    var dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('cx', sx); dot.setAttribute('cy', sy); dot.setAttribute('r', '2.2');
    dot.setAttribute('fill', 'rgba(140,235,255,0.55)');
    svg.appendChild(dot);
    d.dot = dot;`;

const CREATE_NEW = `    // 引线已移除（用户 2026-11-22）：不再创建 path / dot，SVG 图层整体 display:none`;

const RE_OLD = `      if (d.path && d.dot) {
        var onLeft = p.x + d.w < W / 2;
        var sy = p.y + d.h / 2;
        var sx = onLeft ? p.x + d.w : p.x;
        var midX = (sx + cx) / 2;
        d.path.setAttribute('d', 'M ' + cx + ' ' + cy + ' L ' + midX + ' ' + cy + ' L ' + midX + ' ' + sy + ' L ' + sx + ' ' + sy);
        d.dot.setAttribute('cx', sx); d.dot.setAttribute('cy', sy);
      }
`;

const RE_NEW = `      // 引线重画段已随引线一起移除（2026-11-22）
`;

const targets = [
  'E:/Aemeath/projects/jarvis-splash/src/boot/index.html',
  'E:/21289/通用AI插件技能资产包/packages/jarvis-splash-generic/boot/index.html',
  'E:/21289/通用AI插件技能资产包/packages/jarvis-splash-chatgpt/boot/index.html',
];

let fail = 0;
for (const p of targets) {
  if (!fs.existsSync(p)) { console.log('MISS file ->', p); fail++; continue; }
  const raw = fs.readFileSync(p, 'utf8');
  const crlf = raw.includes('\r\n');
  let t = raw.replace(/\r\n/g, '\n');

  if (t.includes('#links{display:none}')) {
    console.log('SKIP already patched ->', p);
    continue;
  }

  let hits = 0;
  for (const [oldS, newS, tag] of [[CSS_OLD, CSS_NEW, 'A'], [CREATE_OLD, CREATE_NEW, 'B'], [RE_OLD, RE_NEW, 'C']]) {
    if (t.includes(oldS)) { t = t.replace(oldS, newS); hits++; console.log(`  ${tag} OK`); }
    else console.log(`  ${tag} MISS`);
  }

  if (hits === 0) { console.log('FAIL no anchor ->', p); fail++; continue; }

  const out = crlf ? t.replace(/\n/g, '\r\n') : t;
  fs.writeFileSync(p, out, 'utf8');
  console.log(`PATCHED ${p} (hits=${hits}, crlf=${crlf}, bytes=${raw.length} -> ${out.length})`);
}
process.exitCode = fail ? 1 : 0;
