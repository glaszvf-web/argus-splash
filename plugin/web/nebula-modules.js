/* AEMEATH-ORIGIN · Aemeath 自产资产（AEMEATH 开屏插件 · 通用宿主版）· 2026-11-21 */
// 星云阶段：左右八块可点读模块。点一块，播对应简报，那块亮起来。
window.NebulaModules = {
  build(container, opts) {
    opts = opts || {};
    const W = window.innerWidth, H = window.innerHeight;
    const defs = [
      { key: 'brief_01', no: '01', title: 'AEMEATH BRIEFING', side: 'left',  zh: '史塔克工业简报' },
      { key: 'brief_02', no: '02', title: 'ARC REACTOR',    side: 'left',  zh: '反应堆' },
      { key: 'brief_03', no: '03', title: 'THERMAL',        side: 'left',  zh: '温度遥测' },
      { key: 'brief_04', no: '04', title: 'BOOT LOG',       side: 'left',  zh: '启动日志' },
      { key: 'brief_05', no: '05', title: 'PROXIMITY',      side: 'right', zh: '近距雷达' },
      { key: 'brief_06', no: '06', title: 'HEADING',        side: 'right', zh: '航向' },
      { key: 'brief_07', no: '07', title: 'COMMS',          side: 'right', zh: '通信' },
      { key: 'brief_08', no: '08', title: 'WORKSPACE LINK', side: 'right', zh: '工作台连接' }
    ];

    const els = [];
    defs.forEach(function (d, i) {
      const el = document.createElement('div');
      el.className = 'mod mod-' + d.side;
      el.dataset.key = d.key;
      el.style.top = (H * 0.17 + (i % 4) * (H * 0.185)) + 'px';
      if (d.side === 'left') el.style.left = '56px';
      else el.style.right = '56px';
      el.style.animationDelay = (0.12 * i) + 's';

      el.innerHTML =
        '<div class="mod-line"></div>' +
        '<div class="mod-no">' + d.no + '</div>' +
        '<div class="mod-body">' +
          '<div class="mod-title">' + d.title + '</div>' +
          '<div class="mod-zh">' + d.zh + '</div>' +
        '</div>' +
        '<div class="mod-dot"></div>';

      el.addEventListener('click', function () {
        opts.onPick && opts.onPick(d, el);
      });
      container.appendChild(el);
      els.push(el);
    });
    return { els: els, defs: defs };
  },

  activate(el) {
    el.classList.add('active');
    setTimeout(function () { el.classList.remove('active'); }, 1800);
  }
};
