// 单测注入逻辑：模拟一个最小 ctx，看 tapIndex 的 transform 到底注入了什么。
import { apply } from '../plugin/lib/index.js'

const taps = []
const registers = []
const ctx = {
  webServer: {
    register: (route) => { registers.push(route); return () => {} },
    tapIndex: (fn) => { taps.push(fn); return () => {} }
  },
  effect: (fn) => { const d = fn(); return () => { if (typeof d === 'function') d() } }
}

apply(ctx)
console.log('routes registered =', registers.length, registers.map((r) => r.kind + ' ' + r.path).join(', '))
console.log('taps registered =', taps.length)
if (taps.length !== 1) { console.log('FAIL: 期望 1 个 tap'); process.exit(1) }

const input = '<!doctype html><html><head><title>x</title></head><body><div id="root"></div></body></html>'
const out = taps[0](input)
console.log('--- 输入长度', input.length, '输出长度', out.length)
console.log('has djs-stage   :', out.includes('djs-stage'))
console.log('has djs-critical:', out.includes('djs-critical'))
console.log('has djs-boot    :', out.includes('djs-boot'))
console.log('has jarvis-splash:', out.includes('/jarvis-splash/index.html?target=inline'))
console.log('has iframe tag  :', out.includes('<iframe id="djs-stage"'))

// 幂等性：再注一次应该原样返回
const twice = taps[0](out)
console.log('idempotent      :', twice === out)

// 截一段看看结构
const at = out.indexOf('<style id="djs-critical"')
console.log('--- head 注入片段 ---')
console.log(out.slice(at, at + 180))
const bt = out.indexOf('<iframe')
console.log('--- body 注入片段 ---')
console.log(out.slice(bt, bt + 200))
