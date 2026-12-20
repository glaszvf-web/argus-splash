// 从 Electron 的 app.asar 里取一个文件的原始内容
//   node asar-read.mjs <path/to/app.asar> <inner/path/with/slashes>
// asar 格式：8 字节头（[pickleSize][?]）+ JSON header + 数据区（offset 相对数据区起点）
// 这里只做只读提取，不写任何东西回 asar。
import fs from 'node:fs'

const [asarPath, inner] = process.argv.slice(2)
if (!asarPath || !inner) {
  console.error('usage: node asar-read.mjs <app.asar> <inner/path>')
  process.exit(1)
}

const fd = fs.openSync(asarPath, 'r')
const head = Buffer.alloc(16)
fs.readSync(fd, head, 0, 16, 0)
const pickleSize = head.readUInt32LE(4)
const headerBuf = Buffer.alloc(pickleSize)
fs.readSync(fd, headerBuf, 0, pickleSize, 8)
const jsonLen = headerBuf.readUInt32LE(4)
const json = headerBuf.slice(8, 8 + jsonLen).toString('utf8')
let tree
try {
  tree = JSON.parse(json)
} catch (e) {
  console.error('header parse failed:', e.message)
  process.exit(4)
}
const base = 8 + pickleSize

const parts = inner.split('/').filter(Boolean)
let node = tree
for (const p of parts) {
  if (!node || !node.files || !node.files[p]) {
    console.error('not found at:', p)
    process.exit(2)
  }
  node = node.files[p]
}
if (node.files) {
  console.error('that path is a directory')
  process.exit(3)
}

const size = Number(node.size)
const off = base + Number(node.offset)
const buf = Buffer.alloc(size)
fs.readSync(fd, buf, 0, size, off)
process.stdout.write(buf)
