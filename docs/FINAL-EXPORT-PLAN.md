# 纯享版导出方案（3840×2160 / 60fps / 11 段）

> 2026-11-19 立。这一块一直没做，先把「为什么难」和「怎么做」写清楚，
> 免得下一轮又从头猜。

## 一、目标（需求原文 §渲染规格）

- 从启动页按固定 **1/60 秒** 时间步逐帧生成
- **3840×2160、60fps**
- 纯享版共 **11 段**：
  - 01 独立反应堆启动
  - 02 白光穿越 + 星云唤醒
  - 03–10 中间八段逐屏点读
  - 11 从点击 ENTER WORKSPACE 进入战甲 HUD
- 每块屏的淡入、光标移动和点击节奏都要保留
- 每句语音完整播完；字幕细字重，中文在上、小号英文在下

## 二、真正的卡点：时钟不是可推进的

页面时间轴是这么写的：

```js
function at(ms, fn) { setTimeout(fn, ms); }
```

`setTimeout` 绑在真实时间上。截一帧再等下一帧，动画会按真实秒数继续走，
不可能「一帧一帧地推」。再加上：

- 星云是 `requestAnimationFrame` + three.js 实时渲染
- 反应堆段是 `<video>` 播放（视频有自己的时钟）
- 字幕停留是按 `audio.duration` 算的

所以「打开页面录屏」只能拿到实时分辨率，拿不到 4K 逐帧。

## 三、方案：CDP 注入虚拟时钟

### 3.1 在页面脚本执行前注入 shim

```js
// Page.addScriptToEvaluateOnNewDocument 注入
(function () {
  const realRaf = window.requestAnimationFrame.bind(window);
  let vt = 0;                     // 虚拟毫秒
  const timers = [];              // { id, at, fn, cancelled }
  let seq = 1;

  window.setTimeout = function (fn, d) {
    const id = seq++;
    timers.push({ id, at: vt + (d || 0), fn });
    return id;
  };
  window.clearTimeout = function (id) {
    const t = timers.find(x => x.id === id); if (t) t.cancelled = true;
  };
  window.__vt = {
    now: () => vt,
    // 推进一帧：先跑到期的定时器，再按虚拟时间跑一次 rAF 回调
    tick(ms) {
      vt += ms;
      timers.filter(t => !t.cancelled && t.at <= vt)
            .sort((a, b) => a.at - b.at)
            .forEach(t => { try { t.fn(); } catch (e) {} });
      // rAF 队列
      const q = rafQ.splice(0);
      q.forEach(cb => { try { cb(vt); } catch (e) {} });
      return vt;
    }
  };
  const rafQ = [];
  window.requestAnimationFrame = cb => { rafQ.push(cb); return rafQ.length; };
})();
```

### 3.2 视频怎么办

`<video>` 用的是自己的时钟，虚拟时间推不动它。两条路：

1. **离线解好**：把 `reactor-ignite.mp4` 先拆成 384 张 PNG（已经有了，
   `build/rx13/rx13_####.png`），录屏时按虚拟帧号直接 `<img src>` 换帧 —— 最稳。
2. 或者 `video.currentTime = vt/1000` 每帧设一次再 `await seeked` —— 慢，4K 下更慢。

**选 1。**

### 3.3 音频与字幕

纯享版不需要真实出声，但字幕节奏要跟语音对齐。做法：把每句的 `dur`（已经有实测值）
当作「虚拟时长」推进字幕区间，不依赖 `<audio>`。

### 3.4 逐帧捕获

```js
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 3840, height: 2160, deviceScaleFactor: 1, mobile: false });
for (let f = 0; f < TOTAL_FRAMES; f++) {
  await page.evaluate(() => window.__vt.tick(1000 / 60));
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(`${dir}/f${String(f).padStart(5, '0')}.png`, Buffer.from(data, 'base64'));
}
```

然后 ffmpeg：

```
ffmpeg -y -framerate 60 -i f%05d.png -c:v libx264 -pix_fmt yuv420p -crf 16 -preset slow out.mp4
```

## 四、性能预估（要提前知道，别到 4K 才傻眼）

| 项 | 估算 |
|---|---|
| 单帧（1080p，星云段） | 0.3~0.6 s（含截图编码） |
| 单帧（4K，星云段） | 1.5~3 s，显存与 bloom 都在 4K 下翻 4 倍 |
| 总帧数（40 秒 × 60） | 2400 帧 |
| 4K 全片 | 1~2 小时，取决于 GPU |

**建议先跑 1080p 全流程验证**（20 分钟内能出来），确认 11 段的切点都对，
再上 4K。

## 五、11 段怎么切

时间轴现在是「一条连续流程」，纯享版要切成 11 段。切点建议：

| 段 | 起 | 止 | 内容 |
|---|---|---|---|
| 01 | 0 | 6400 | 反应堆启动（到白光铺满） |
| 02 | 6400 | ~13000 | 白光穿越 → 星云唤醒（I'm here 说完） |
| 03–10 | 依次 | 依次 | 八屏逐块点读（每块：点亮 + 播简报 + 字幕） |
| 11 | 点击 ENTER | HUD 稳定 | 散开 → 战甲 HUD |

注意 03–10 这八段在现在的实现里是「用户点哪块播哪块」，
纯享版要改成按固定顺序自动播 —— 这是**额外的改动**，不是导出脚本能解决的。

## 六、前置条件清单（做完才能开工）

- [ ] 页面支持「强制自动播八屏」（一个 `?auto=1` 参数）
- [ ] 虚拟时钟 shim（本文 §3.1）
- [ ] 反应堆段改用帧序列（`build/rx13/` 已有 384 张）
- [ ] 字幕按 dur 推进，不依赖 audio
- [ ] 1080p 全流程跑通一次，逐段截图核对
- [ ] 再上 4K
