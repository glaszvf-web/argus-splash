/* AEMEATH-ORIGIN · Aemeath 自产资产（AEMEATH 开屏插件 · 通用宿主版）· 2026-11-21 */
/* ============================================================
   subtitles-data.js — 九句语音的完整字幕（2026-11-18）
   ------------------------------------------------------------
   为什么要有它：
   以前只有四句有字幕（I'm here / 进入工作台 / 跳过 / 八屏标题），
   "Sir." 那句一句字幕都没有；八屏的字幕显示的是模块名（"近距雷达"），
   跟真正念出来的那句英文简报对不上。漂泊者的要求是：每一句贾维斯
   说出来的语音都要有字幕。

   内容来源：docs/voice-transcript.json —— 用 faster-whisper 把
   assets/voice/*.mp3 逐条转写出来的实际台词，不是照提示词猜的。
   dur 是实测时长（秒），用来对齐字幕停留时间。
   ============================================================ */
window.SUBS = {
  sir:      { zh: '先生，正在启动系统。', en: 'Sir, starting up the system.',   dur: 2.38 },
  imhere:   { zh: '我在这儿。',           en: "I'M HERE",                      dur: 1.75 },
  enter:    { zh: '正在进入工作台。',     en: 'Entering workspace.',           dur: 2.47 },
  brief_01: { zh: '史塔克工业简报。各分部状态正常。', en: 'Aemeath Industries Briefing. All divisions report nominal.', dur: 5.52 },
  brief_02: { zh: '反应堆输出稳定，冷却回路保持中。', en: 'Arc reactor output stable, coolant loop holding.',        dur: 5.14 },
  brief_03: { zh: '温度遥测在容差内，核心温度正常。', en: 'Thermal telemetry within tolerance. Core temperature nominal.', dur: 5.57 },
  brief_04: { zh: '启动序列完成，所有子系统在线。',   en: 'Boot sequence complete. All subsystems online.',          dur: 5.14 },
  brief_05: { zh: '近距扫描无异常，无敌意信号。',     en: 'Proximity scan clear. No hostile signatures.',            dur: 5.18 },
  brief_06: { zh: '航向已锁定，航线保持稳定。',       en: 'Heading locked. Course holding steady.',                  dur: 4.15 },
  brief_07: { zh: '通讯阵列已上线，信号强度最佳。',   en: 'Communications array online. Signal strength optimal.',   dur: 5.38 },
  brief_08: { zh: '工作台链路已建立，听候你的指令。', en: 'Workspace link established. Ready on your command.',      dur: 5.23 }
};

/* 交给主流程统一取：缺 key 时退回一个安全值，不让字幕层抛错 */
window.subFor = function (key) {
  var t = (window.SUBS || {})[key];
  if (t && t.zh) return t;
  return { zh: '', en: '', dur: 3.2 };
};
