/* AEMEATH-ORIGIN · Aemeath 自产资产（AEMEATH 开屏插件 · 通用宿主版）· 2026-11-21 */
// ============================================================================
// 粒子星云 v3 —— THREE.Points 单次 draw call
//
// 为什么整块重写：
//   v2（render-ribbon2.js）用 20 条 Mesh 丝带沿轮廓缠绕，本质仍是「面」，二十层
//   加法混合叠在一起就成了一团亮糊的线。参考片里主体是几万颗能数出来的小点，
//   边缘密、内部空，靠「点的疏密」读出鲸鱼剪影。这个差别没法靠调参补上，
//   所以换成 Points + BufferGeometry + ShaderMaterial。
//
// 三个性能上的取舍（2560×1600 要稳 60fps）：
//   1) 六万粒子塞进一个 geometry，一次 draw call，不做逐粒子 Mesh；
//   2) 尺寸/亮度/相位全部走 attribute，CPU 每帧只更新 uniform，一个顶点都不碰；
//   3) 流动动画在 vertex shader 里算，CPU 不重算 position 数组（v2 那种每帧
//      遍历数组改坐标的写法正是掉帧的根）。
//
// 对外接口与 v2 保持一致，主程序照旧调用：
//   var rt = window.Nebula3(canvas, contour, {});
//   rt.setEnergy(v) / rt.disperse() / rt.resetDisperse() / rt.getEnergy() / rt.dispose()
// ============================================================================
(function () {
  'use strict';

  var TAU = Math.PI * 2;

  // ==========================================================================
  // 形状生成 —— 与渲染完全分开
  //
  // 只吃「轮廓 + 粒子数」，吐出一整包扁平数组。换图标、换剪影时只动这一段，
  // 渲染、交互、动画一行都不用改。
  //
  // 原理一句话：对轮廓上每个点算出「朝内的法线」和「朝内能走多深」（射线打自己
  // 身的最近距离），然后沿法线在 0~深度之间撒粒子 —— 靠边密、往内稀，天然
  // 贴合剪影，也不会在嘴缝、鳍根这些凹口处漏出轮廓外。
  // ==========================================================================
  function buildCloud(contour, count, opts) {
    opts = opts || {};
    var loop = (contour && contour.loops && contour.loops[0] && contour.loops[0].points) || [];
    if (loop.length < 3) return null;

    // 固定种子：形状每次刷新一致。换成随机种子的话星云每次开机都不一样，
    // 校色调参就没法复现了。
    var seed = (opts.seed === undefined ? 20261118 : opts.seed) | 0;
    function rnd() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    var i, j;

    // ---- 1. 按轮廓自身 bbox 归一化 ----
    // 用 bbox 而不是 contour.w/h：图标画布里鲸鱼不一定占满，用画布尺寸缩放会
    // 让主体偏小或偏在一角。按 bbox 居中 + 长边定尺寸，换任何图标都自动适配。
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (i = 0; i < loop.length; i++) {
      var rawX = loop[i][0], rawY = loop[i][1];
      if (rawX < minX) minX = rawX;
      if (rawX > maxX) maxX = rawX;
      if (rawY < minY) minY = rawY;
      if (rawY > maxY) maxY = rawY;
    }
    var cx0 = (minX + maxX) * 0.5, cy0 = (minY + maxY) * 0.5;
    var longSide = Math.max(maxX - minX, maxY - minY) || 1;
    // 拆了三段原版参考动画（docs/REF-GAP.md）之后定的值：3.1 在 camZ 3.5 + 45°
    // FOV 下约占屏宽六成，对得上参考片的五到六成；3.6 那版撑到七成、比参考片更满。
    var span = opts.size || 3.1;              // 归一化后长边的世界尺度
    var k = span / longSide;

    var N = loop.length;
    var PX = new Float64Array(N), PY = new Float64Array(N);
    for (i = 0; i < N; i++) {
      PX[i] = (loop[i][0] - cx0) * k;
      PY[i] = -(loop[i][1] - cy0) * k;        // 图像 y 向下，翻成世界 y 向上
    }

    // ---- 2. 绕序判定：内法线朝哪边，全看这个 ----
    var area2 = 0;
    for (i = 0; i < N; i++) {
      j = (i + 1) % N;
      area2 += PX[i] * PY[j] - PX[j] * PY[i];
    }
    var ccw = area2 > 0;

    // 归一化后的包围盒，内部体积撒点要用
    var bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
    for (i = 0; i < N; i++) {
      if (PX[i] < bx0) bx0 = PX[i];
      if (PX[i] > bx1) bx1 = PX[i];
      if (PY[i] < by0) by0 = PY[i];
      if (PY[i] > by1) by1 = PY[i];
    }

    // ---- 3. 切线与内法线（中心差分） ----
    // 用前后各退一点的差分而不是相邻点差：480 个点里个别坐标抖一下，
    // 相邻差分会放大成尖刺，中心差分把噪声摊掉了。
    var T = new Float64Array(N * 2), NR = new Float64Array(N * 2);
    for (i = 0; i < N; i++) {
      var a = (i - 1 + N) % N, b = (i + 1) % N;
      var tx = PX[b] - PX[a], ty = PY[b] - PY[a];
      var tl = Math.hypot(tx, ty) || 1;
      tx /= tl; ty /= tl;
      T[i * 2] = tx; T[i * 2 + 1] = ty;
      // 逆时针时内部在切线左侧，取左法线；顺时针反过来
      NR[i * 2] = ccw ? -ty : ty;
      NR[i * 2 + 1] = ccw ? tx : -tx;
    }

    // ---- 4. 法线朝内自检 ----
    // 轮廓数据可能来自不同工具，绕序不一定和假定的相反 —— 方向反了粒子会全部
    // 飞到剪影外面，那是灾难性的。抽查 12 个点沿法线走一小步，多数落在外面
    // 就整体翻号。便宜、且能挡住这类致命错误。
    function inPoly(x, y) {
      var hit = false;
      for (var q = 0; q < N; q++) {
        var q2 = (q + 1) % N;
        var ax = PX[q], ay = PY[q], bx = PX[q2], by = PY[q2];
        if (((ay > y) !== (by > y)) && (x < (bx - ax) * (y - ay) / (by - ay) + ax)) hit = !hit;
      }
      return hit;
    }

    // ---- 4b. 扫描线加速 ----
    // C 段（内部体积）原本是「撒点 → inPoly → 落在外面丢掉重来」，上限 nInner*14。
    // 粒子上到三十万时，nInner 约 14.4 万，上限两百万次，每次还要扫 480 条边 ——
    // 那是十亿级运算，开屏直接冻住。
    // 先按 GY 条水平线预计算 x 区间（构建一次约 48 万次边判定），之后判定与取样
    // 都是查表；顺手把拒绝采样换成零浪费的直接区间取样。
    var GY = 1000;
    var spanH = by1 - by0;
    var scanSpans = new Array(GY);
    for (var gy = 0; gy < GY; gy++) {
      var yy = by0 + spanH * (gy + 0.5) / GY;
      var xsCross = [];
      for (var qq = 0; qq < N; qq++) {
        var qq2 = (qq + 1) % N;
        var yA = PY[qq], yB = PY[qq2];
        if ((yA > yy) === (yB > yy)) continue;
        xsCross.push(PX[qq] + (PX[qq2] - PX[qq]) * ((yy - yA) / (yB - yA)));
      }
      xsCross.sort(function (a, b) { return a - b; });
      var spRow = [];
      // 偶数-奇数组对就是多边形内部的那几段。鲸鱼有嘴缝、鳍根，同一水平线上
      // 可能不止一段，所以老实存成列表，不假设单区间。
      for (var kk = 0; kk + 1 < xsCross.length; kk += 2) {
        if (xsCross[kk + 1] - xsCross[kk] > 1e-6) spRow.push([xsCross[kk], xsCross[kk + 1]]);
      }
      scanSpans[gy] = spRow;
    }

    // 按面积加权取样。
    // 扫描线均匀取样等于「每条线拿一样的点数」，可鲸鱼肚皮那条线一千多像素宽、
    // 尾柄只有几十像素宽 —— 宽的地方被摊薄、窄的地方堆成亮块，截图里就是尾巴
    // 亮成一片、腹部透出黑底。先算每行总宽做累积分布，按面积权重挑行。
    var rowCum = new Float64Array(GY);
    var cumW = 0;
    for (var gw = 0; gw < GY; gw++) {
      var rowW = scanSpans[gw], widSum = 0;
      for (var k2 = 0; k2 < rowW.length; k2++) widSum += rowW[k2][1] - rowW[k2][0];
      cumW += widSum;
      rowCum[gw] = cumW;
    }
    function pickRow() {
      var r = rnd() * cumW;
      var lo = 0, hi = GY - 1;
      while (lo < hi) {
        var mid = (lo + hi) >> 1;
        if (rowCum[mid] < r) lo = mid + 1; else hi = mid;
      }
      return lo;
    }

    // 零浪费取样：按面积权重挑一条扫描线 → 该线上随机一段 → 段内随机 x。
    // 结果一定落在剪影内部，不需要再判一次归属，面密度也均匀。
    function pickInBody() {
      for (var guard = 0; guard < 32; guard++) {
        var g2 = pickRow();
        var sp2 = scanSpans[g2];
        if (!sp2 || !sp2.length) continue;
        var seg2 = sp2[(rnd() * sp2.length) | 0];
        return {
          x: seg2[0] + rnd() * (seg2[1] - seg2[0]),
          // y 落在格子内部随机位置：全用格心会在画面上留下一千条等高横纹
          y: by0 + spanH * (g2 + rnd()) / GY
        };
      }
      return null;
    }
    var probe = span * 0.012, hitIn = 0, tested = 0;
    for (var s = 0; s < 12; s++) {
      var pi = Math.floor(s * N / 12);
      tested++;
      if (inPoly(PX[pi] + NR[pi * 2] * probe, PY[pi] + NR[pi * 2 + 1] * probe)) hitIn++;
    }
    if (hitIn < tested * 0.5) {
      for (i = 0; i < N * 2; i++) NR[i] = -NR[i];
    }

    // ---- 5. 每个点「朝内能走多深」 ----
    // 沿内法线打一条射线，求与轮廓自身的最近交点。为什么必须逐点算：鲸鱼有
    // 嘴缝、鳍根这些凹口，用一个统一的偏移量，那一带的粒子就直接穿到外面去了。
    function rayDepth(idx) {
      var ox = PX[idx], oy = PY[idx];
      var dx = NR[idx * 2], dy = NR[idx * 2 + 1];
      var best = Infinity;
      for (var q = 0; q < N; q++) {
        var q2 = (q + 1) % N;
        var ax2 = PX[q], ay2 = PY[q];
        var ex = PX[q2] - ax2, ey = PY[q2] - ay2;
        var den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-9) continue;
        var tt = ((ax2 - ox) * ey - (ay2 - oy) * ex) / den;   // 沿射线
        var ss = ((ax2 - ox) * dy - (ay2 - oy) * dx) / den;   // 沿边
        // tt 太小的是自己的两条相邻边，滤掉
        if (tt > 1e-3 && ss >= 0 && ss <= 1 && tt < best) best = tt;
      }
      return isFinite(best) ? best : span * 0.4;
    }

    var DEP = new Float64Array(N);
    for (i = 0; i < N; i++) {
      // 只用一半深度：再往里就已经在"体中心"了，留着会让内部变实心
      DEP[i] = Math.min(rayDepth(i) * 0.5, span * 0.42);
    }
    // 邻域取最小：凹口处单个点可能给出异常大的深度，平滑反而会把粒子推出去，
    // 保守一点宁可那一段稀一些。
    var DMIN = new Float64Array(N);
    for (i = 0; i < N; i++) {
      var mn = DEP[i];
      for (var o = -2; o <= 2; o++) {
        var dv = DEP[(i + o + N) % N];
        if (dv < mn) mn = dv;
      }
      DMIN[i] = mn;
    }

    // ---- 6. 按弧长等距重采样 ----
    // 原始 480 点在弧长上并不均匀（曲率大的地方点密），直接按索引取点会让
    // 弯折处堆成亮斑。重采样成 2048 个等距样本，密度才由我们控制。
    var cum = new Float64Array(N + 1);
    for (i = 0; i < N; i++) {
      j = (i + 1) % N;
      cum[i + 1] = cum[i] + Math.hypot(PX[j] - PX[i], PY[j] - PY[i]);
    }
    var totalLen = cum[N] || 1;

    var M = 2048;
    var EX = new Float32Array(M), EY = new Float32Array(M);
    var ENX = new Float32Array(M), ENY = new Float32Array(M);
    var ETX = new Float32Array(M), ETY = new Float32Array(M);
    var ED = new Float32Array(M);

    var seg = 0;
    for (var m = 0; m < M; m++) {
      var want = (m / M) * totalLen;
      while (seg < N - 1 && cum[seg + 1] < want) seg++;
      var segStart = cum[seg], segLen = Math.max(1e-9, cum[seg + 1] - segStart);
      var f = Math.min(1, Math.max(0, (want - segStart) / segLen));
      var jj = (seg + 1) % N;

      EX[m] = PX[seg] + (PX[jj] - PX[seg]) * f;
      EY[m] = PY[seg] + (PY[jj] - PY[seg]) * f;

      var nx = NR[seg * 2] + (NR[jj * 2] - NR[seg * 2]) * f;
      var ny = NR[seg * 2 + 1] + (NR[jj * 2 + 1] - NR[seg * 2 + 1]) * f;
      var nl = Math.hypot(nx, ny) || 1;
      ENX[m] = nx / nl; ENY[m] = ny / nl;

      var ttx = T[seg * 2] + (T[jj * 2] - T[seg * 2]) * f;
      var tty = T[seg * 2 + 1] + (T[jj * 2 + 1] - T[seg * 2 + 1]) * f;
      var ttl = Math.hypot(ttx, tty) || 1;
      ETX[m] = ttx / ttl; ETY[m] = tty / ttl;

      ED[m] = Math.min(DMIN[seg], DMIN[jj]);
    }

    // ---- 7. 灌粒子 ----
    var total = Math.max(1000, count | 0);
    var pos = new Float32Array(total * 3);
    var aSize = new Float32Array(total);
    var aBright = new Float32Array(total);
    var aSeed = new Float32Array(total);
    var aFlow = new Float32Array(total);
    var aDepth = new Float32Array(total);
    var aSoft = new Float32Array(total);
    var aDir = new Float32Array(total * 3);
    var aTan = new Float32Array(total * 3);

    // 厚度：剪影长边的 15.5%，正 z 朝相机。10.5% 时侧面几乎没有体感，
    // 过了 18% 又会盖住剪影、远处看变成一团蓝雾，取中间。
    var zMax = span * (opts.thickness || 0.155);

    // 全局增益：粒子数七万→三十二万后，加法混合的累积亮度约涨 2.5 倍，直接照原
    // 亮度会糊成一片过曝白。用一个旋钮统一压，好过去改四段公式里的常数 ——
    // 那样改一处还得回头核另外三处有没有被连带影响。
    // 0.28：对着三段参考片量出来的。
    // 参考片里鲸鱼是**背景纹理**，比全息面板暗一个量级；我们之前 0.60 把它做成
    // 了主角，整屏最亮的就是它，面板反被压住 —— 明暗关系是反的。
    // 压暗不等于变稀：密度、云团、丝缕都留着，只是不发光。
    var GAIN = opts.gain === undefined ? 0.28 : opts.gain;

    var w = 0;
    function put(px, py, pz, size, bright, depth, flow, nx2, ny2, tx2, ty2, soft) {
      if (w >= total) return;
      var i3 = w * 3;
      pos[i3] = px; pos[i3 + 1] = py; pos[i3 + 2] = pz;
      aSize[w] = size;
      aBright[w] = bright * GAIN;
      aSeed[w] = rnd();
      aFlow[w] = flow;
      aDepth[w] = depth;
      aSoft[w] = soft;
      aDir[i3] = nx2; aDir[i3 + 1] = ny2; aDir[i3 + 2] = 0;
      aTan[i3] = tx2; aTan[i3 + 1] = ty2; aTan[i3 + 2] = 0;
      w++;
    }

    // 沿轮廓的低频疏密：参考片里边缘不是一圈均匀的线，而是几段亮团 + 几段
    // 几乎断开的暗口。用固定相位做一个伪噪声，形状才可复现（校色要能复现）。
    function clusterAt(m2) {
      var u = m2 / M;
      var na = Math.sin(u * TAU * 3.0 + 1.3);
      var nb = Math.sin(u * TAU * 7.0 + 4.1);
      var v = 0.5 + 0.5 * (na * 0.68 + nb * 0.32);
      // 谷底留 0.40 而不是 0：参考片的鲸背是一条连续的弧，只是有明暗起伏，
      // 真压到 0 轮廓就断了，远处看像散点。0.30 那版头部会密成一团盐粒。
      return 0.40 + 0.60 * Math.max(0, Math.min(1, v));
    }

    // 上缘加权：参考片里鲸背那条亮边是把剪影「读出来」的关键，下腹要虚一些。
    // 拒绝采样（最多重抽 5 次），比先算权重再分箱简单，也比均匀分布更像参考片。
    function pickIdx(biasUp) {
      var m2 = (rnd() * M) | 0;
      for (var tries = 0; tries < 5; tries++) {
        var wgt = clusterAt(m2);
        if (biasUp) {
          var nyn = EY[m2] / (span * 0.5);               // -1 下缘 .. 1 上缘
          wgt *= 0.55 + 0.45 * (nyn * 0.5 + 0.5);        // 再乘 0.55 .. 1.0
        }
        if (rnd() < wgt) return m2;
        m2 = (rnd() * M) | 0;
      }
      return m2;
    }

    // 比例是照着截图一轮轮调出来的：边带撑主体、丝流给"在流动"，内部留一层
    // 透气的底，外围薄雾让鲸鱼不贴死背景。
    // 配比（2026-11-18 重调）：参考片里鲸鱼是「密到接近实体」，而我们原先内部只占
    // 30%、亮度又压到 0.10~0.27，肚子透出黑底，整只看着像一层壳。
    // 现在内部提到 45%、边带收到 30%、丝收到 18%，剩下的边角留给外围薄雾填满。
    var nShell = Math.round(total * 0.30);
    var nLine = Math.round(total * 0.22);
    var nInner = Math.round(total * 0.41);

    // --- A. 贴轮廓的边带：主体密度都在这，剪影靠它读出来 ---
    for (var n1 = 0; n1 < nShell; n1++) {
      var m1 = pickIdx(true);

      // 深度分布做成「亮脊」：最亮的不是几何轮廓线本身，而是离边一点点的那
      // 条带。第一版把三成粒子压在 t<0.045，结果整只鲸鱼看着像用虚线笔描的
      // 轮廓。参考片里边缘是一束有宽度的光，所以这里改成两段混合。
      var t1;
      if (rnd() < 0.86) {
        // 主体压在离边 0.015~0.28 这一条里：边带才是主体密度
        t1 = 0.015 + Math.pow(rnd(), 1.75) * 0.27;
      } else {
        // 少数往内摊，做厚度的底；比例再大就会把内部填实，变成一片蓝噪点
        t1 = 0.27 + Math.pow(rnd(), 1.20) * 0.50;
      }
      // 留一小撮严格贴边削硬边。比例压到 0.06：给到 0.12 时它会和后面那条
      // "亮脊"分成两条平行的线，截图里看着像描了双轮廓，很假。
      if (rnd() < 0.06) t1 = rnd() * 0.022;

      var inset1 = t1 * ED[m1];
      // 沿切向散开，否则粒子排成一根亮线（那正是 v2 的病）
      var jit1 = (rnd() - 0.5) * span * 0.030 * (0.25 + t1);
      // 沿法线细抖，避免同一深度上出现"等高线"
      var njit1 = (rnd() - 0.5) * span * 0.010;

      var x1 = EX[m1] + ENX[m1] * (inset1 + njit1) + ETX[m1] * jit1;
      var y1 = EY[m1] + ENY[m1] * (inset1 + njit1) + ETY[m1] * jit1;

      // 剖面像个充气的鲸鱼：边缘薄、往内厚，侧看才有体积
      var zf1 = Math.sqrt(Math.min(1, t1 * 1.6));
      var z1 = (Math.pow(rnd(), 0.75) * 2 - 1) * zMax * zf1;
      var near1 = z1 / zMax;                              // -1 远 .. 1 近

      // 亮度按到脊线的距离衰减：脊上接近 1，往内外两侧都掉 —— 这样"边"是
      // 一束有厚度的光，而不是一根线。脊线压到 t=0.045：再往外会让边缘变毛，
      // 再往里就和贴边那一撮拉开距离、出现双线。
      var ridge = Math.exp(-Math.pow((t1 - 0.045) / 0.062, 2));
      // 再乘沿弧长的亮团系数：轮廓因此断成几段明暗起伏的弧，而不是一圈一样亮
      var ck1 = clusterAt(m1);

      // 近处大而虚、远处小而密 —— 参考片里的纵深感就是这一条给的
      var size1 = (0.0040 + rnd() * 0.0058) * (0.85 + 0.55 * (1 - t1)) * (1 + 0.42 * near1);
      // 动态范围：暗的多、亮的少。峰顶从 1.5 收到 1.33 —— 前一版大片过曝成
      // 纯白，参考片的亮部是青蓝，纯白只该留在零星点上。
      var bright1 = (0.26 + 0.92 * ridge) * (0.50 + 0.50 * ck1) * (0.80 + 0.20 * rnd());
      var soft1 = 0.20 + 0.28 * rnd() + 0.18 * Math.max(0, near1);

      // 热点：比例 5%、倍数 1.55，只做零星的高光点
      if (rnd() < 0.05) { bright1 *= 1.55; size1 *= 1.15; soft1 *= 0.60; }
      // 极少数大而虚的颗粒，让画面带点颗粒感而不是细沙
      if (rnd() < 0.007) { size1 *= 1.5; bright1 *= 0.72; soft1 *= 1.5; }

      put(x1, y1, z1, size1, bright1, t1, m1 / M,
        ENX[m1], ENY[m1], ETX[m1], ETY[m1], soft1);
    }

    // --- B. 斜插而进的丝：参考片里最"在流动"的就是这些 ---
    // 第一版这里是把轮廓整体内推成几条同心流线，截图里出现一圈圈等高线，
    // 假得像填充图案。改成从轮廓某点斜着插进内部的短丝：方向 = 法线掺一点
    // 切向，一路带弯曲、两端渐隐 —— 看起来才像被搅动起来的一缕烟。
    var FLOW_N = 30;
    var flows = [];
    for (var fi = 0; fi < FLOW_N; fi++) {
      var sm = (rnd() * M) | 0;
      // 方向 = 内法线再随机偏 ±36°。全按法线走的话，圆形头部那一片的丝会
      // 齐刷刷指向圆心，叠起来像球面的经纬网格 —— 上一版就是这样露馅的。
      var ang = (rnd() - 0.5) * 1.25;
      var ca = Math.cos(ang), sa = Math.sin(ang);
      var dxs = ENX[sm] * ca - ENY[sm] * sa;
      var dys = ENX[sm] * sa + ENY[sm] * ca;
      var dl = Math.hypot(dxs, dys) || 1;
      flows.push({
        m0: sm,
        dx: dxs / dl, dy: dys / dl,
        tx: ETX[sm], ty: ETY[sm],
        // 起点允许从内部开始（占该点可用深度的比例）。都从轮廓起跳的话，
        // 丝全挤在边上，鲸鱼肚子正中就空成一块。
        // 起点允许从内部开始（占该点可用深度的比例）。rnd()*rnd() 压得太靠外，
        // 丝只覆盖外侧一半、肚子正中仍是平的；改成 0.04~0.59 让丝能穿进深处。
        start: 0.04 + rnd() * 0.55,
        len: (0.10 + rnd() * 0.30) * span,
        curve: (rnd() - 0.5) * 1.9,
        bright: 0.45 + rnd() * 0.65,
        z: (rnd() * 2 - 1) * 0.9
      });
    }

    for (var n2 = 0; n2 < nLine; n2++) {
      var fl = flows[(rnd() * FLOW_N) | 0];
      var lt = rnd();                                   // 沿丝的位置 0..1
      // 丝不能窜出剪影：起跳点 + 长度一起夹到该点的可用深度里
      var startLen = fl.start * ED[fl.m0];
      var maxLen = Math.max(0.001, Math.min(fl.len, ED[fl.m0] * 0.95 - startLen));
      var e = startLen + lt * maxLen;
      // 横向弯曲：sin(π·lt) 两端归零、中段最弯，像一缕被搅开的烟。
      // 系数从 0.38 提到 0.55：0.38 时丝在屏幕上几乎是一条直线，看着像划痕。
      var bend = Math.sin(Math.PI * lt) * fl.curve * maxLen * 0.55;
      // 抖动给大一点：丝的粒子太密太齐时，一条条弧会连成清晰的"线"，
      // 反而比 v2 更像描线。抖开之后才是"点的聚集"。
      var jx2 = (rnd() - 0.5) * span * 0.022;
      var jy2 = (rnd() - 0.5) * span * 0.022;

      var x2 = EX[fl.m0] + fl.dx * e + fl.tx * bend + jx2;
      var y2 = EY[fl.m0] + fl.dy * e + fl.ty * bend + jy2;
      var t2 = Math.min(1, e / Math.max(1e-4, ED[fl.m0]));
      var z2 = fl.z * zMax * (0.35 + 0.65 * rnd());

      // 两端渐隐：硬切会看出一段一段的亮线
      var taper = Math.sin(Math.PI * lt);
      var size2 = (0.0032 + rnd() * 0.0042) * (1 + 0.30 * (z2 / zMax));
      var bright2 = fl.bright * (0.18 + 0.82 * taper) * (0.80 + 0.32 * rnd());
      var soft2 = 0.24 + rnd() * 0.26;
      if (rnd() < 0.05) { bright2 *= 1.7; size2 *= 1.25; }   // 丝上的亮点

      put(x2, y2, z2, size2, bright2, t2, fl.m0 / M,
        ENX[fl.m0], ENY[fl.m0], ETX[fl.m0], ETY[fl.m0], soft2);
    }

    // --- C. 内部体积散点 ---
    // 这里原本是"沿法线深入 t×可用深度"。对圆形头部来说，等深度线就是等距
    // 偏移轮廓，于是自然长成一圈圈同心圆 —— 截图里就成了球面经纬网格。
    // 内部必须按「面」均匀撒、按多边形判定归属，不能按「线」偏移。
    var cxm = (bx0 + bx1) * 0.5, cym = (by0 + by1) * 0.5;
    var halfW = Math.max(1e-6, (bx1 - bx0) * 0.5);
    var halfH = Math.max(1e-6, (by1 - by0) * 0.5);
    var innerDone = 0, innerMiss = 0;
    while (innerDone < nInner && innerMiss < 512) {
      var hit3 = pickInBody();
      if (!hit3) { innerMiss++; continue; }        // 偶发空扫描线才可能落空
      innerMiss = 0;
      var rx = hit3.x;
      var ry = hit3.y;

      // 透镜剖面：越靠中心越厚，侧看才有"充满的体"而不是一层薄膜
      var nx3 = (rx - cxm) / halfW, ny3 = (ry - cym) / halfH;
      var rr3 = Math.sqrt(nx3 * nx3 + ny3 * ny3);
      var lens = Math.max(0.04, 1 - rr3 * rr3);
      var z3 = (rnd() * 2 - 1) * zMax * Math.sqrt(lens);

      // 内部点做「大而虚」：目的不是画细节，是让肚子里有一层看得见的暗蓝底。
      // 前几版点又小又暗，屏幕上几乎不贡献像素，整只鲸鱼就成了空壳。
      var size3 = 0.0052 + rnd() * 0.0060;
      // 亮度 0.10~0.27 → 0.20~0.46：内部得能真的贡献像素，加法混合下这层才是
      // 「实心」的底。再往上就糊成一片没有层次，反而丢掉参考片里的明暗过渡。
      // 低频亮度调制：让内部浮出明暗云团。
      // 均匀撒点永远是「一层平铺的细沙」，参考片那团是被搅过、疏密不均的。
      // 两个不同频率的正弦交叉就够造出不重复的低频斑块，不必引入噪声库。
      var swirl = Math.sin(rx * 2.7 + ry * 1.9) * Math.sin(ry * 1.6 - rx * 1.2);
      var bright3 = (0.22 + rnd() * 0.28) * (0.50 + 0.50 * Math.min(1, rr3))
        * (0.62 + 0.34 * swirl);
      var soft3 = 0.55 + rnd() * 0.35;

      // 内部没有明确法线，给个随机方向，让 shader 的呼吸位移不会把点都
      // 往同一个方向推（那样整块内部会跟着轮廓一起"鼓"，很怪）
      var ang3 = rnd() * TAU;
      put(rx, ry, z3, size3, bright3, 0.60, rnd(),
        -Math.sin(ang3), Math.cos(ang3), Math.cos(ang3), Math.sin(ang3), soft3);
      innerDone++;
    }

    // --- D. 外围薄雾：允许稍微跑到剪影外面一点 ---
    // 一点散雾能让鲸鱼不贴死背景，像真飘在空间里；多了就脏。
    while (w < total) {
      var m4 = pickIdx(false);
      // 外扩收到 -0.04~+0.02：早先最远跑到剪影外 0.14 个 span，
      // 屏幕上就是一圈飞出去的散点，把清晰的鲸鱼边缘搅成一团雾。
      var out4 = -0.04 + rnd() * 0.06;
      var inset4 = out4 * span;
      var jit4 = (rnd() - 0.5) * span * 0.03;
      var x4 = EX[m4] + ENX[m4] * inset4 + ETX[m4] * jit4;
      var y4 = EY[m4] + ENY[m4] * inset4 + ETY[m4] * jit4;
      var z4 = (rnd() * 2 - 1) * zMax * 0.85;
      var size4 = 0.0022 + rnd() * 0.0026;
      var bright4 = 0.055 + rnd() * 0.10;
      var soft4 = 0.40 + rnd() * 0.35;
      put(x4, y4, z4, size4, bright4, 0, m4 / M,
        ENX[m4], ENY[m4], ETX[m4], ETY[m4], soft4);
    }

    return {
      positions: pos,
      size: aSize,
      bright: aBright,
      seed: aSeed,
      flow: aFlow,
      depth: aDepth,
      soft: aSoft,
      dir: aDir,
      tan: aTan,
      meta: { count: total, span: span, thickness: zMax, contourPoints: N, resampled: M }
    };
  }

  // ==========================================================================
  // 着色器
  // ==========================================================================

  // 所有位移都在这里算。每帧只更新几个 uniform，六万个顶点在 GPU 里跑，
  // CPU 碰都不碰 position 数组。
  var VERT = [
    'attribute float aSize;',
    'attribute float aBright;',
    'attribute float aSeed;',
    'attribute float aFlow;',   // 沿轮廓的归一化弧长 0..1，流动相位靠它
    'attribute float aDepth;',  // 0 = 贴边，1 = 最中心
    'attribute float aSoft;',   // 羽化宽度，近处的粒子要更虚
    'attribute vec3 aDir;',     // 内法线（平面内）
    'attribute vec3 aTan;',     // 轮廓切向',
    '',
    'uniform float uTime, uEnergy, uDisperse, uProj, uAmp, uFade;',
    '',
    'varying float vBright;',
    'varying float vSoft;',
    '',
    'void main() {',
    '  vec3 p = position;',
    '  float ph = aFlow * 6.2831853;',
    '',
    '  // 沿轮廓跑的行波。相位分别由 aFlow（空间）和 aSeed（打散同步）决定：',
    '  // 所有粒子同相位会整团一起呼吸，像在打拍子，看不出"流动"。',
    '  float w1 = sin(ph * 3.0 - uTime * 0.55 + aSeed * 6.28);',
    '  float w2 = sin(ph * 9.0 - uTime * 1.15 + aSeed * 12.57);',
    '',
    '  // 边缘动、内部静：轮廓才立得住。内部也跟着抖就会糊成一团。',
    '  float edge = 1.0 - clamp(aDepth, 0.0, 1.0) * 0.85;',
    '  float amp = uAmp * edge * (0.60 + uEnergy * 1.50);',
    '',
    '  p += aDir * (w1 * amp + w2 * amp * 0.32);',
    '  p += aTan * (cos(ph * 2.0 - uTime * 0.42 + aSeed * 4.0) * amp * 0.85);',
    '',
    '  // 语音能量：整团往外撑开，同时亮度抬高 —— 说话时呼吸幅度要肉眼可见',
    '  p += aDir * (uEnergy * 0.075 * (0.5 + aSeed));',
    '',
    '  // 散开：进工作台时向外推开 + 上浮，配合 uFade 淡出',
    '  vec3 radial = normalize(p + vec3(0.0001, 0.0001, 0.0));',
    '  p += radial * (uDisperse * uDisperse * 3.2);',
    '  p.y += uDisperse * uDisperse * 1.1;',
    '',
    '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
    '  gl_Position = projectionMatrix * mv;',
    '',
    '  // 透视尺寸：近大远小。uProj = 画布高(设备像素) / (2*tan(fov/2))，',
    '  // 这样 aSize 是世界尺寸，换算成像素由着色器自己做，不用 CPU 逐帧算。',
    '  gl_PointSize = max(1.0, aSize * (1.0 + uEnergy * 0.30) * uProj / max(0.25, -mv.z));',
    '',
    '  float tw = 0.80 + 0.20 * sin(uTime * 1.6 + aSeed * 12.0);',
    '  vBright = aBright * tw * (1.0 + uEnergy * 0.55) * uFade;',
    '  vSoft = aSoft;',
    '}'
  ].join('\n');

  var FRAG = [
    'uniform vec3 uC1;',   // 深冷蓝：暗部
    'uniform vec3 uC2;',   // 冷青：主调
    'uniform vec3 uC3;',   // 近白：高光',
    '',
    'varying float vBright;',
    'varying float vSoft;',
    '',
    'void main() {',
    '  // 圆形软边：把方形 point sprite 切成圆，边缘按 vSoft 羽化。',
    '  // 方点一眼露馅，加法混合下更是整片噪点。',
    '  vec2 q = gl_PointCoord * 2.0 - 1.0;',
    '  float r2 = dot(q, q);',
    '  if (r2 > 1.0) discard;',
    '  float r = sqrt(r2);',
    '',
    '  float core = 1.0 - smoothstep(0.0, mix(0.40, 1.0, vSoft), r);',
    '  float halo = 1.0 - smoothstep(0.0, 1.0, r);',
    '  float a = core * 0.82 + halo * halo * 0.55;',
    '',
    '  vec3 col = mix(uC1, uC2, clamp(vBright * 1.60, 0.0, 1.0));',
    '  col = mix(col, uC3, smoothstep(0.95, 1.70, vBright));',
    '',
    '  // 预乘输出（rgb 已乘 alpha），配合下面材质里的 ONE/ONE 加法。',
    '  // 为什么不用 THREE.AdditiveBlending：它是 SrcAlpha/One，配合透明画布会把',
    '  // 画布 alpha 抬到 1、却只加进极少颜色。合成到页面上，整只鲸鱼就变成',
    '  // 一块"比背景更黑"的剪影 —— 这个坑肉眼看着像"太暗"，其实跟亮度无关。',
    '  float amt = a * vBright;',
    '  gl_FragColor = vec4(col * amt, clamp(amt, 0.0, 1.0));',
    '}'
  ].join('\n');

  // ==========================================================================
  // 主入口
  // ==========================================================================
  function Nebula3(canvas, contour, opts) {
    opts = opts || {};
    var THREE = window.THREE;
    if (!THREE) throw new Error('Nebula3 需要先加载 vendor/three.min.js');
    if (!canvas) throw new Error('Nebula3 需要一个 canvas');

    var t0 = performance.now();

    // ---- 渲染器（提前建）----
    // 必须先建渲染器：只有拿到 GL 上下文才能问出这台机器是不是软件渲染，
    // 而粒子数得在建模之前定。反过来的话会先按三十二万建完再发现扛不住。
    // antialias 对 Points 没意义（点不是多边形），关掉省一点填充开销
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    // 透明底：让页面自己的深色背景透出来，模块不硬占一块黑
    renderer.setClearColor(0x000000, 0);

    // ---- 弱渲染降级 ----
    // 无头浏览器、远程桌面、虚拟机常常落到软件光栅化（Basic Render Driver /
    // SwiftShader / llvmpipe）。本机实测三十二万粒子在 Basic Render Driver 上
    // 只有 16~23 帧，开屏会变成卡顿的幻灯片。宁可密度低一点也要跑顺。
    // 探测拿不到就当有显卡 —— 不能因为探测失败就无条件降级。
    var softGpu = false;
    try {
      var gl = renderer.getContext();
      var dbgExt = gl.getExtension('WEBGL_debug_renderer_info');
      var rendererName = dbgExt ? String(gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL)) : '';
      softGpu = /Basic Render|SwiftShader|llvmpipe|Software|软渲染/i.test(rendererName);
    } catch (e) { softGpu = false; }

    // 显式传了 count 就按传的来：那是调用方刻意指定的（调试、截图取证、纯享版），
    // 不该被自动降级悄悄改掉。只有走默认值时才允许按渲染器能力调。
    var baseCount = opts.count || 320000;
    var wantCount = Math.round(baseCount * (softGpu && !opts.count ? 0.38 : 1));
    var cloud = buildCloud(contour, wantCount, opts);
    if (!cloud) throw new Error('Nebula3 拿到的轮廓点不足 3 个');

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    camera.position.set(0, 0, opts.camZ || 3.5);

    var group = new THREE.Group();
    if (opts.rotX !== undefined) group.rotation.x = opts.rotX;
    if (opts.rotY !== undefined) group.rotation.y = opts.rotY;
    // 整体偏移：参考片里鲸鱼偏左下、给右侧仪表留位置，我们居中会跟两边面板抢眼。
    // 世界单位，span 3.1 时 -0.40 约等于左移屏宽 13%。
    if (opts.offsetX !== undefined) group.position.x = opts.offsetX;
    if (opts.offsetY !== undefined) group.position.y = opts.offsetY;
    scene.add(group);

    // ---- 主体几何 ----
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(cloud.positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(cloud.size, 1));
    geo.setAttribute('aBright', new THREE.BufferAttribute(cloud.bright, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(cloud.seed, 1));
    geo.setAttribute('aFlow', new THREE.BufferAttribute(cloud.flow, 1));
    geo.setAttribute('aDepth', new THREE.BufferAttribute(cloud.depth, 1));
    geo.setAttribute('aSoft', new THREE.BufferAttribute(cloud.soft, 1));
    geo.setAttribute('aDir', new THREE.BufferAttribute(cloud.dir, 3));
    geo.setAttribute('aTan', new THREE.BufferAttribute(cloud.tan, 3));

    var uniforms = {
      uTime: { value: 0 },
      uEnergy: { value: 0 },
      uDisperse: { value: 0 },
      uProj: { value: 1000 },
      uAmp: { value: opts.amp || 0.020 },
      uFade: { value: 0 },      // 从 0 淡入，避免冒出时"啪"一下
      uC1: { value: new THREE.Color(opts.colorDeep || '#2C74D8') },
      uC2: { value: new THREE.Color(opts.colorMain || '#4FC3FF') },
      uC3: { value: new THREE.Color(opts.colorHot || '#E8FBFF') }
    };

    var material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: uniforms,
      transparent: true,
      depthWrite: false,        // 粒子互相遮挡会切出硬边，加法混合下要关掉
      depthTest: false,
      // ONE/ONE 的纯加法。fragment 输出的是预乘颜色，alpha 也一同累加，
      // 这样透明画布叠在页面深色背景上才是"加法光"，不会把背景压黑。
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor
    });

    var points = new THREE.Points(geo, material);
    points.frustumCulled = false;
    group.add(points);

    // ---- 背景深空星点 ----
    // 比主体暗一个量级。没有它们，加法混合的黑底会显得太空太假；
    // 有了它们，鲸鱼周围才有"在空间里"的参照。
    var bg = buildStars((opts.background || 2400), 8, 26);
    var bgGeo = new THREE.BufferGeometry();
    bgGeo.setAttribute('position', new THREE.BufferAttribute(bg.positions, 3));
    bgGeo.setAttribute('aSize', new THREE.BufferAttribute(bg.size, 1));
    bgGeo.setAttribute('aBright', new THREE.BufferAttribute(bg.bright, 1));
    bgGeo.setAttribute('aSeed', new THREE.BufferAttribute(bg.seed, 1));
    bgGeo.setAttribute('aFlow', new THREE.BufferAttribute(bg.flow, 1));
    bgGeo.setAttribute('aDepth', new THREE.BufferAttribute(bg.depth, 1));
    bgGeo.setAttribute('aSoft', new THREE.BufferAttribute(bg.soft, 1));
    bgGeo.setAttribute('aDir', new THREE.BufferAttribute(bg.dir, 3));
    bgGeo.setAttribute('aTan', new THREE.BufferAttribute(bg.tan, 3));
    // 和主体共用材质：语音响度、散开、淡出会一起作用，星空跟着呼吸更自然
    var stars = new THREE.Points(bgGeo, material);
    stars.frustumCulled = false;
    scene.add(stars);

    function buildStars(n, rMin, rMax) {
      var seed = 99001;
      function r() { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; }
      var positions = new Float32Array(n * 3);
      var size = new Float32Array(n), bright = new Float32Array(n);
      var aseed = new Float32Array(n), flow = new Float32Array(n);
      var depth = new Float32Array(n), soft = new Float32Array(n);
      var dir = new Float32Array(n * 3), tan = new Float32Array(n * 3);
      for (var i = 0; i < n; i++) {
        // 球壳分布：只能在外圈，不能挡着鲸鱼
        var rr = rMin + r() * (rMax - rMin);
        var th = r() * TAU, ph = Math.acos(2 * r() - 1);
        positions[i * 3] = rr * Math.sin(ph) * Math.cos(th);
        positions[i * 3 + 1] = rr * Math.sin(ph) * Math.sin(th);
        positions[i * 3 + 2] = rr * Math.cos(ph);
        size[i] = 0.028 + r() * 0.062;          // 远处要被透视缩成小点
        bright[i] = 0.10 + r() * 0.22;          // 比主体暗一个量级，只做底
        aseed[i] = r();
        flow[i] = r();
        depth[i] = 0;
        soft[i] = 0.3 + r() * 0.4;
      }
      return { positions: positions, size: size, bright: bright, seed: aseed,
               flow: flow, depth: depth, soft: soft, dir: dir, tan: tan };
    }

    // ---- 尺寸自适应 ----
    function resize() {
      var w = canvas.clientWidth || window.innerWidth || 1;
      var h = canvas.clientHeight || window.innerHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      // 像素换算系数：用 drawingBuffer 的物理高度，高分屏才不会把粒子缩掉
      var bufH = renderer.domElement.height || h;
      uniforms.uProj.value = bufH / (2 * Math.tan(camera.fov * Math.PI / 360));
    }
    resize();
    window.addEventListener('resize', resize);

    // ---- 交互 ----
    // 只在 canvas 上监听 pointerdown：页面其余元素（面板、按钮）的鼠标事件
    // 一律不碰。move/up 挂 window，才拖得出手滑到画布外的情形。
    var dragging = false, lastX = 0, lastY = 0, vx = 0, vy = 0;
    canvas.style.touchAction = 'none';

    function onDown(e) {
      dragging = true;
      lastX = e.clientX; lastY = e.clientY;
      vx = 0; vy = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 老浏览器没有 */ }
    }
    function onMove(e) {
      if (!dragging) return;
      var dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      group.rotation.y += dx * 0.0045;
      group.rotation.x += dy * 0.0045;
      // 记成"每帧增量"，松手后按 60fps 基准衰减，惯性手感才一致
      vy = dx * 0.0045;
      vx = dy * 0.0045;
    }
    function onUp() { dragging = false; }

    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    function onWheel(e) {
      e.preventDefault();
      var z = camera.position.z + e.deltaY * 0.0013;
      camera.position.z = Math.max(2.0, Math.min(9.0, z));
    }
    canvas.addEventListener('wheel', onWheel, { passive: false });

    // ---- 状态 ----
    var targetEnergy = 0, energy = 0;
    var disperseT = -1;          // >=0 表示正在散开
    var t = 0, last = performance.now();
    var raf = 0, disposed = false;
    var fade = 0;
    // 淡入时长（秒）。测试页传很小的值，截图才不会拍到还没亮起来的样子；
    // 主程序用默认值，入场才够电影感。
    var fadeIn = opts.fadeIn === undefined ? 0.9 : opts.fadeIn;
    // 默认 0：参考片里这团是缓慢呼吸变形，整团平移微微漂，不绕中心自转。
    // 早先默认 0.045 看着慢，叠上 shader 的流动就被读成"一直在转圈"。
    var autoSpin = opts.autoSpin === undefined ? 0 : opts.autoSpin;

    // ---- 帧率实测 ----
    // 跑满 60 帧或 1.8 秒就出数（谁先到算谁）：headless 下 rAF 可能只推进很少
    // 几帧，死等 60 帧会一直没数据，截图上的读数就永远是 --。
    var t0b = performance.now();   // 与 t0 一起构成建模耗时
    var probeFrames = 0, probeStart = 0, probeDone = false;
    function probe(now) {
      if (probeFrames === 0) probeStart = now;
      probeFrames++;
      var el = now - probeStart;
      if (probeFrames >= 60 || el >= 1800) {
        probeDone = true;
        var ms = probeFrames > 1 ? el / (probeFrames - 1) : 0;
        if (!(ms > 0.3)) ms = 16.7;          // 虚拟时间可能一次跳完，兜个底
        var info = {
          count: cloud.meta.count,
          stars: opts.background || 1100,
          frames: probeFrames,
          ms: Math.round(ms * 100) / 100,
          fps: Math.round((1000 / ms) * 10) / 10,
          buildMs: Math.round((t0b - t0) * 100) / 100
        };
        window.__nebulaStats = info;
        console.log('[Nebula3] 粒子 ' + info.count + ' · ' + info.frames + ' 帧均耗时 ' +
          info.ms + 'ms · 约 ' + info.fps + 'fps · 建模 ' + info.buildMs + 'ms');
      }
    }

    function tick(now) {
      if (disposed) return;
      if (document.hidden) { raf = 0; return; }   // 后台彻底停，别空转 GPU
      raf = requestAnimationFrame(tick);

      var dt = Math.min(0.05, (now - last) / 1000);   // 夹住，切回来时不会跳一大步
      last = now;
      t += dt;

      // 能量用阻尼跟随：直接吸语音响度会一顿一顿，跟一下才有呼吸感
      energy += (targetEnergy - energy) * Math.min(1, dt * 8);

      // 淡入
      fade += (1 - fade) * Math.min(1, dt / Math.max(0.02, fadeIn));

      // 松手惯性 + 缓慢自转
      if (!dragging) {
        group.rotation.y += vy * (dt * 60);
        group.rotation.x += vx * (dt * 60);
        var damp = Math.pow(0.94, dt * 60);
        vy *= damp; vx *= damp;
        group.rotation.y += autoSpin * dt;
      }
      group.rotation.x = Math.max(-1.2, Math.min(1.2, group.rotation.x));

      // 散开进度
      if (disperseT >= 0 && disperseT < 1) {
        disperseT = Math.min(1, disperseT + dt * 0.85);
      }

      uniforms.uTime.value = t;
      uniforms.uEnergy.value = energy;
      uniforms.uDisperse.value = disperseT < 0 ? 0 : disperseT;
      uniforms.uFade.value = fade * (disperseT < 0 ? 1 : Math.max(0, 1 - disperseT * 1.15));

      // 散开跑完就别画了：uFade 已经到 0，继续提交顶点等于白烧 GPU。
      // 留 tick 不停，是为了 resetDisperse 能再亮回来。
      var shown = uniforms.uFade.value > 0.002;
      if (group.visible !== shown) {
        group.visible = shown;
        stars.visible = shown;
      }

      renderer.render(scene, camera);

      if (!probeDone) probe(now);
    }

    function onVis() {
      if (document.hidden) {
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
      } else if (!raf && !disposed) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    }
    document.addEventListener('visibilitychange', onVis);

    last = performance.now();
    raf = requestAnimationFrame(tick);

    return {
      // 语音响度 0..1
      setEnergy: function (v) {
        targetEnergy = Math.max(0, Math.min(1, v || 0));
      },
      // 进工作台时散开
      disperse: function () {
        if (disperseT < 0) disperseT = 0;
      },
      resetDisperse: function () {
        disperseT = -1;
        fade = 0.2;
      },
      getEnergy: function () { return energy; },
      dispose: function () {
        if (disposed) return;
        disposed = true;
        if (raf) cancelAnimationFrame(raf);
        document.removeEventListener('visibilitychange', onVis);
        window.removeEventListener('resize', resize);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('wheel', onWheel);
        geo.dispose(); bgGeo.dispose();
        material.dispose(); renderer.dispose();
      },
      // 调试用：形状统计与相机
      info: function () { return cloud.meta; },
      // 渲染基准：同步渲染 frames 帧，结果直接读回像素来强制同步。
      // 为什么用 readPixels 而不是 gl.finish：Chromium 是多进程 GPU 架构，
      // gl.finish 只把命令 flush 进 GPU 进程的队列就返回，主线程立刻继续，
      // 测出来会是 0.09ms 这种假数字。readPixels(1×1) 会真的等 GPU 执行完，
      // 才是可信的一帧成本。
      bench: function (frames) {
        frames = frames || 60;
        var gl = renderer.getContext();
        var dbg = gl.getExtension('WEBGL_debug_renderer_info');
        var gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'unknown';
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        var savedFade = uniforms.uFade.value;
        uniforms.uFade.value = 1;
        var px = new Uint8Array(4);
        var k;
        for (k = 0; k < 6; k++) {                                // 预热
          renderer.render(scene, camera);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        }
        var tA = performance.now();
        for (k = 0; k < frames; k++) {
          uniforms.uTime.value = k * 0.016;
          renderer.render(scene, camera);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        }
        var per = (performance.now() - tA) / frames;
        uniforms.uFade.value = savedFade;
        last = performance.now();
        raf = requestAnimationFrame(tick);
        return {
          count: cloud.meta.count,
          frames: frames,
          ms: Math.round(per * 100) / 100,
          fps: Math.round((1000 / per) * 10) / 10,
          gpu: gpu
        };
      },
      camera: camera,
      group: group
    };
  }

  Nebula3.buildCloud = buildCloud;    // 换图标只改形状，外部也能单独取用
  window.Nebula3 = Nebula3;
})();
