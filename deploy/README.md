# deploy · 开屏的一键入口（2026-11-22 重做）

双击 → 确认 DSH 网页端活着 → 直接打开它 → 页面里的 `dsh-jarvis-splash` 插件演开屏。

## 双击哪个

| 入口 | 调的脚本 | 做什么 |
|---|---|---|
| `开屏-网页端.cmd` | `tools\open-jarvis.mjs` | 验 `last-url.txt` → 没跑就拉 DSH → 打开那个带 token 的地址 |
| `开屏-桌面端.cmd` | `tools\open-jarvis.mjs --desktop` | 已在跑就切前台，没跑就 spawn `DeepSeek Harness.exe` |

桌面上的入口：`C:\Users\<user>\Desktop\爱弥斯的纸飞机\贾维斯开屏\`（两个 .lnk，都配了鲸鱼图标）。

## 为什么不再走 8955

2026-11-21 那版是「起独立开屏页（8955）→ 演完 `location.href` 跳 DSH」。
但 DSH 页面里现在也有插件版开屏，那条路会变成：

```
外部开屏演 40 秒 → 跳转 → 插件开屏再演一遍
```

用户得看两遍。所以改成直接开宿主页，让**页面里那一场**就是他要看的那一场。
要真无缝，插件版还比外部页强：同源 iframe 盖遮罩，撤掉就露出早就渲染好的真界面，零白屏。

## 为什么用 node 写启动器

PowerShell 5.1 读**无 BOM 的 UTF-8** 脚本会把中文当 ANSI 读坏 —— 2026-11-22 凌晨
计划任务就是这么挂的（`Last Result = 1`）。node 读 UTF-8 没这个坑，还能直接 `fetch` 验地址。

## 历史文件

`start-web.ps1` / `start-desktop.ps1` 是 11-21 版的外部启动器逻辑，**已不再被 cmd 调用**，
留作参考。8955 那套独立包仍在 `E:\<assets>\通用AI插件技能资产包\packages\jarvis-splash-generic`，
也归档进了 `aemeath\asset_pack_jarvis_splash_20261122\`。

## 验过的

```
[开屏] 检查 DSH 网页端...
[开屏] 打开：http://127.0.0.1:52672/?token=***
[开屏] --no-open：只验证，没真开浏览器
```

`node open-jarvis.mjs --no-open` 就是干跑，不弹浏览器，用来确认链路。
