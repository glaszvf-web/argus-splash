
  // 调试钩子：开屏脚本任何一处抛错都写进 title，方便无头截图时一眼看到
  window.addEventListener('error', function (e) {
    var t = 'ERR: ' + (e.message || '') + ' @' + (e.filename || '').split('/').pop() + ':' + (e.lineno || 0);
    document.title = t;
  });
