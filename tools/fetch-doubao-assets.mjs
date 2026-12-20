// 把豆包素材索引页里的图批量拉回本地，并生成 manifest。
// 为什么要有它：豆包给的 aka.doubaocdn.com 是快照链接，会过期；
// 图必须落到工程里，后面建模 / 参考比对才不受外部站点变化影响。
import fs from 'node:fs';
import path from 'node:path';

const SRC = process.argv[2] ?? 'C:\\Users\\21289\\Doubao\\chats\\2026-11-18\\new-chat\\星辉战甲方舟反应堆与装甲素材库.html';
const OUT = process.argv[3] ?? 'E:\\Aemeath\\projects\\jarvis-splash\\research\\assets\\doubao';

fs.mkdirSync(OUT, { recursive: true });
const html = fs.readFileSync(SRC, 'utf8');

const cards = [];
const re = /<div class="card">([\s\S]*?)<\/div>\s*<\/div>\s*(?=<div class="card">|<\/div>)/g;
// 逐个 card 块抓字段，用更宽松的切法避免嵌套 div 干扰
const chunks = html.split('<div class="card">').slice(1);
for (const chunk of chunks) {
  const badge = (chunk.match(/<span class="badge[^"]*">([^<]+)<\/span>/) ?? [])[1] ?? '';
  const img = (chunk.match(/<img[^>]*src="([^"]+)"/) ?? [])[1] ?? '';
  const name = (chunk.match(/<div class="name">([\s\S]*?)<\/div>/) ?? [])[1] ?? '';
  const src = (chunk.match(/<div class="src">([\s\S]*?)<\/div>/) ?? [])[1] ?? '';
  const note = (chunk.match(/<div class="note">([\s\S]*?)<\/div>/) ?? [])[1] ?? '';
  const page = (chunk.match(/class="btn alt" href="([^"]+)"/) ?? [])[1] ?? '';
  if (!img) continue;
  cards.push({
    badge: badge.trim(),
    img: img.trim(),
    name: name.replace(/<[^>]+>/g, '').trim(),
    src: src.replace(/<[^>]+>/g, '').trim(),
    note: note.replace(/<[^>]+>/g, '').trim(),
    page: page.trim(),
  });
}

const slug = (s, i) => {
  const base = s.replace(/[\\/:*?"<>|\s·]+/g, '-').replace(/[^\w\-\u4e00-\u9fa5]/g, '').slice(0, 40) || 'img';
  return String(i + 1).padStart(2, '0') + '-' + base;
};

const manifest = [];
let ok = 0, fail = 0;
for (let i = 0; i < cards.length; i++) {
  const c = cards[i];
  const name = slug(c.name || 'asset', i) + '.jpg';
  const dest = path.join(OUT, name);
  try {
    const res = await fetch(c.img, { headers: { 'user-agent': 'Mozilla/5.0', referer: 'https://www.doubao.com/' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 2048) throw new Error('too small ' + buf.length);
    fs.writeFileSync(dest, buf);
    ok++;
    manifest.push({ file: name, bytes: buf.length, ...c });
    console.log(`OK   ${name}  ${(buf.length / 1024).toFixed(0)} KB  ${c.badge}`);
  } catch (e) {
    fail++;
    console.log(`FAIL ${c.img}  ${e.message}`);
    manifest.push({ file: null, error: e.message, ...c });
  }
}

fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ source: SRC, count: manifest.length, ok, fail, items: manifest }, null, 2), 'utf8');
console.log(`\ncards=${cards.length} ok=${ok} fail=${fail}`);
