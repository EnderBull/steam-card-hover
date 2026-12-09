/* =====================================================================
   原创默认卡面（Canvas）：满铺插画，不含边框、名称、编号
   逻辑尺寸 206×240（Steam 卡图比例），按 2 倍分辨率输出 412×480 PNG。
   可在面板中用任意图片整张替换。
   ===================================================================== */
(function (global) {
  "use strict";

  const W = 206, H = 240, DPR = 2;

  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  function ridge(ctx, rand, baseY, amp, rough, color) {
    ctx.beginPath();
    ctx.moveTo(0, H);
    let y = baseY;
    for (let x = 0; x <= W + 3; x += 3) {
      y += (rand() - 0.5) * rough;
      y = Math.max(baseY - amp, Math.min(baseY + amp * 0.4, y));
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  /**
   * @param {object} o { seed, sky:[top,bottom], sun, hills:[c1,c2,c3], motif }
   * @returns {string} PNG data URL
   */
  function drawCard(o) {
    const c = document.createElement("canvas");
    c.width = W * DPR;
    c.height = H * DPR;
    const ctx = c.getContext("2d");
    ctx.scale(DPR, DPR);
    const rand = rng(o.seed);

    // 天空
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, o.sky[0]);
    sky.addColorStop(0.75, o.sky[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // 星点
    for (let i = 0; i < 60; i++) {
      ctx.globalAlpha = 0.25 + rand() * 0.6;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(rand() * W, rand() * H * 0.55, rand() * 1.1 + 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 光源 + 光晕
    const sx = W * (0.25 + rand() * 0.5), sy = 50 + rand() * 40;
    const halo = ctx.createRadialGradient(sx, sy, 2, sx, sy, 90);
    halo.addColorStop(0, o.sun + "cc");
    halo.addColorStop(0.25, o.sun + "44");
    halo.addColorStop(1, o.sun + "00");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = o.sun;
    ctx.beginPath();
    ctx.arc(sx, sy, 15, 0, Math.PI * 2);
    ctx.fill();

    // 远、中景山脊
    ridge(ctx, rand, H * 0.6, 32, 10, o.hills[0]);
    ridge(ctx, rand, H * 0.74, 26, 12, o.hills[1]);

    // 主体剪影
    drawMotif(ctx, o.motif, sx, H * 0.88, o, rand);

    // 近景山脊
    ridge(ctx, rand, H * 0.9, 14, 8, o.hills[2]);

    return c.toDataURL("image/png");
  }

  function drawMotif(ctx, motif, cx, groundY, o, rand) {
    ctx.save();
    ctx.fillStyle = o.hills[1];
    switch (motif) {
      case "tower": {
        const x = cx - 11, base = groundY;
        ctx.fillRect(x, base - 84, 22, 84);
        ctx.beginPath();
        ctx.moveTo(x - 6, base - 84); ctx.lineTo(x + 11, base - 110); ctx.lineTo(x + 28, base - 84);
        ctx.fill();
        ctx.fillStyle = o.sun;
        ctx.fillRect(x + 8, base - 70, 6, 10);
        break;
      }
      case "tree": {
        const x = cx, base = groundY;
        ctx.fillRect(x - 3, base - 56, 6, 56);
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.arc(x + (rand() - 0.5) * 30, base - 62 - rand() * 26, 15 + rand() * 9, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case "bell": {
        const x = cx, top = groundY - 120;
        ctx.fillRect(x - 1, top - 34, 2, 34);
        ctx.beginPath();
        ctx.moveTo(x - 23, top + 34);
        ctx.quadraticCurveTo(x - 21, top, x, top);
        ctx.quadraticCurveTo(x + 21, top, x + 23, top + 34);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case "fox": {
        const x = cx - 24, base = groundY;
        ctx.beginPath();
        ctx.moveTo(x, base);
        ctx.lineTo(x + 7, base - 26); ctx.lineTo(x + 14, base - 40); ctx.lineTo(x + 19, base - 28);
        ctx.lineTo(x + 28, base - 40); ctx.lineTo(x + 31, base - 24); ctx.lineTo(x + 52, base - 16);
        ctx.quadraticCurveTo(x + 78, base - 36, x + 71, base);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case "golem": {
        const x = cx, base = groundY;
        ctx.beginPath(); ctx.arc(x, base - 36, 26, Math.PI, 0); ctx.fill();
        ctx.fillRect(x - 26, base - 36, 52, 36);
        ctx.beginPath(); ctx.arc(x, base - 70, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = o.sun;
        ctx.fillRect(x - 6, base - 72, 3, 3); ctx.fillRect(x + 3, base - 72, 3, 3);
        break;
      }
      default: { // well
        const x = cx, base = groundY;
        ctx.fillRect(x - 21, base - 19, 42, 19);
        ctx.fillRect(x - 19, base - 54, 3, 35);
        ctx.fillRect(x + 16, base - 54, 3, 35);
        ctx.beginPath();
        ctx.moveTo(x - 26, base - 52); ctx.lineTo(x, base - 68); ctx.lineTo(x + 26, base - 52);
        ctx.fill();
        ctx.fillStyle = o.sun;
        ctx.beginPath(); ctx.arc(x, base - 36, 5, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  global.CardArt = { drawCard, W, H };
})(window);
