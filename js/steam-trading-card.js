/* =====================================================================
   Steam 客户端集换式卡牌悬停交互：原生 JS 逐行移植 + 参数可调
   来源：Steam 客户端 steamui/ui.js
     - r$n(animateHover, cardScale, marketHash)  → 悬停状态与样式计算 hook
     - t$n(imgURL)                                → 图片加载状态 hook
     - UK(props)                                  → 卡牌组件
   所有可调参数集中在 SteamTradingCard.config，默认值 = Steam 原值；
   默认配置下的计算结果与客户端完全一致（见各处注释）。
   ===================================================================== */
(function (global) {
  "use strict";

  // n$n = 224 / 261：卡牌宽高比（Steam 卡图 206×240 同比例）
  const CARD_ASPECT = 224 / 261;

  // 原代码中的 w(v, inMin, inMax, outMin, outMax)：线性重映射
  function remap(v, inMin, inMax, outMin, outMax) {
    if (inMax === inMin) return v >= inMax ? outMax : outMin;
    let t = (v - inMin) / (inMax - inMin);
    t = Math.min(Math.max(t, 0), 1);
    return outMin + (outMax - outMin) * t;
  }

  // r$n 内部的 S(e)：logistic sigmoid
  function sigmoid(x) {
    return 1 / (1 + Math.E ** -x);
  }

  /* ---------------- 可调参数（默认 = Steam 原值） ---------------- */
  const DEFAULTS = Object.freeze({
    // 放大
    scaleOwned: 2.5,        // 已拥有：cardScale 默认 2.5
    scaleUnowned: 1.5,      // 未拥有：cardScale 默认 1.5
    scaleDuration: 320,     // ms，.tc-card transition-duration: 0.32s
    // 倾斜
    sigmoidRange: 1,        // 鼠标位置归一化到 [-k, k] 后进 sigmoid；Steam 为 1
    angleRange: 45,         // sigmoid 输出 [0,1] 映射到 [-A, A]；Steam 为 45
    tiltDuration: 0,        // ms，旋转容器 transform 过渡；Steam 为 0（直接跟手）
    perspective: 500,       // px，.tc-card perspective
    // 卡牌比例：'steam' = 固定 224:261；'image' = 跟随图片原始比例（非 Steam 行为）
    aspectMode: "steam",
    // 亮度（在有效倾斜范围内线性映射）
    brightnessMin: null,    // null = 跟随倾斜（Steam 原逻辑：brightness = 1 + rotX / 45）
    brightnessMax: null,
  });

  const config = { ...DEFAULTS };
  const instances = new Set();

  // 有效最大倾斜角：A · (2·sigmoid(k) − 1)。Steam 默认 = 45 · 0.4621 ≈ 20.795°
  function effectiveMaxAngle(cfg = config) {
    return cfg.angleRange * (2 * sigmoid(cfg.sigmoidRange) - 1);
  }

  // Steam 原逻辑对应的亮度范围：remap(±eff, -45, 45, 0, 2) = 1 ± eff/45
  function linkedBrightness(cfg = config) {
    const eff = effectiveMaxAngle(cfg);
    const a = cfg.angleRange || 45;
    return { min: remap(-eff, -a, a, 0, 2), max: remap(eff, -a, a, 0, 2) };
  }

  function brightnessRange() {
    if (config.brightnessMin == null || config.brightnessMax == null) return linkedBrightness();
    return { min: config.brightnessMin, max: config.brightnessMax };
  }

  function applyCssVars() {
    const s = document.documentElement.style;
    s.setProperty("--tc-scale-duration", config.scaleDuration + "ms");
    s.setProperty("--tc-tilt-duration", config.tiltDuration + "ms");
    s.setProperty("--tc-perspective", config.perspective + "px");
  }

  let uid = 0;

  class SteamTradingCard {
    /**
     * @param {object} data   { strTitle, strImgURL, nOwned }
     * @param {object} opts   { animateHover, bMaxed, bClickable, cardScale, onState }
     */
    constructor(data, opts = {}) {
      this.data = data;
      this.opts = opts;
      this.animateHover = opts.animateHover !== false;
      this.bMaxed = !!opts.bMaxed;
      this.bClickable = !!opts.bClickable;
      this.onState = opts.onState || null;

      // s = i.nOwned > 0 || bMaxed
      this.owned = data.nOwned > 0 || this.bMaxed;

      // r$n 的 state
      this.hoverActive = false; // r
      this.rotY = 0;            // a（由鼠标 X 决定）
      this.rotX = 0;            // s（由鼠标 Y 决定）
      this.shiftX = 0;          // l（防止放大后超出窗口右缘的水平偏移）
      this.width = 0;           // d（外壳实际宽度，ResizeObserver 测得）
      this.nx = 0;              // 归一化鼠标位置（sigmoid 之前），仅用于可视化
      this.imgAspect = 0;       // 图片原始宽高比（加载后得到）
      this.ny = 0;

      // t$n 的 state
      this.loading = true;
      this.error = false;

      this._onMouseMove = this._onMouseMove.bind(this);
      this._onMouseEnter = this._onMouseEnter.bind(this);
      this._onMouseLeave = this._onMouseLeave.bind(this);

      this._build();
      instances.add(this);
      this.render();
    }

    // 宽高比：默认 n$n = 224/261；「跟随图片」模式下用图片自身比例
    get aspect() {
      return config.aspectMode === "image" && this.imgAspect ? this.imgAspect : CARD_ASPECT;
    }

    // cardScale ?? (已拥有 ? 2.5 : 1.5)
    get cardScale() {
      return this.opts.cardScale ?? (this.owned ? config.scaleOwned : config.scaleUnowned);
    }

    /* ---------------- DOM（与 UK 渲染结构一致） ---------------- */
    _build() {
      const id = "tc-title-" + ++uid;
      const ownCls = this.owned ? "tc-owned" : "tc-unowned";

      const wrapper = document.createElement("div");
      wrapper.setAttribute("role", "listitem");
      wrapper.className = ["tc-wrapper", ownCls, this.animateHover && "tc-animate"]
        .filter(Boolean).join(" ");

      const card = document.createElement("div");
      card.className = "tc-card";
      card.tabIndex = 0;
      card.setAttribute("aria-labelledby", id);

      const container = document.createElement("div");
      container.className = "tc-container";

      const img = document.createElement("img");
      img.className = "tc-image";
      img.alt = this.data.strTitle;
      img.draggable = false;

      const title = document.createElement("div");
      title.id = id;
      title.className = "tc-title";
      title.textContent = this.data.strTitle;

      // 三层光照：W(y)、E(b)、S(x)，顺序与原代码一致
      const mk = (cls) => {
        const layer = document.createElement("div");
        layer.className = cls;
        const glow = document.createElement("div");
        glow.className = "tc-glow";
        layer.appendChild(glow);
        container.appendChild(layer);
        return { layer, glow };
      };

      container.appendChild(img);
      container.appendChild(title);
      this.shineW = mk("tc-shine-w");
      this.shineE = mk("tc-shine-e");
      this.shineS = mk("tc-shine-s");

      card.appendChild(container);
      wrapper.appendChild(card);

      this.el = wrapper;
      this.card = card;
      this.container = container;
      this.img = img;
      this.title = title;

      if (this.animateHover) {
        card.addEventListener("mouseenter", this._onMouseEnter);
        card.addEventListener("mouseleave", this._onMouseLeave);
      }

      // 图片加载（Il 组件：rgSources = [卡图, 占位图]，失败时回退）
      img.addEventListener("load", () => {
        if (this.error) return;
        this.loading = false;
        if (img.naturalWidth && img.naturalHeight) this.imgAspect = img.naturalWidth / img.naturalHeight;
        this.render();
      });
      img.addEventListener("error", () => {
        this.loading = false;
        this.error = true;
        if (global.STEAM_CARD_PLACEHOLDER) img.src = global.STEAM_CARD_PLACEHOLDER;
        this.render();
      });
      img.src = this.data.strImgURL;

      // Wl：ResizeObserver 取外壳 contentRect.width
      this._ro = new ResizeObserver((entries) => {
        for (const e of entries) {
          this.width = e.contentRect.width;
          this.render();
        }
      });
      this._ro.observe(wrapper);
    }

    /* ---------------- 事件（与 r$n 一致） ---------------- */

    // C：挂在 window 上的 mousemove。e.offsetX/offsetY 相对于鼠标下最上层元素
    // （位于已旋转容器内的光照层，浏览器换算为其本地坐标），范围 [0, m] × [0, h]。
    _onMouseMove(e) {
      const t = this.cardScale;
      const d = this.width;
      const m = d * t;
      const h = (d / this.aspect) * t;
      const k = config.sigmoidRange;
      const A = config.angleRange;
      // Steam：w(offsetX, 0, m, -1, 1) / w(offsetY, 0, h, 1, -1)，即 k = 1
      this.nx = remap(e.offsetX, 0, m, -1, 1);
      this.ny = remap(e.offsetY, 0, h, 1, -1);
      const x = sigmoid(this.nx * k);
      const y = sigmoid(this.ny * k);
      // Steam：w(x, 0, 1, -45, 45)
      this.rotY = remap(x, 0, 1, -A, A);
      this.rotX = remap(y, 0, 1, -A, A);
      this.render();
    }

    _onMouseEnter(e) {
      const win = e.currentTarget.ownerDocument.defaultView;
      if (!this.hoverActive) {
        const r = e.currentTarget.getBoundingClientRect();
        const i = r.left + r.width / 2 + (r.width * this.cardScale) / 2;
        this.shiftX = i > win.innerWidth - 30 ? win.innerWidth - i - 30 : 0;
      }
      this.hoverActive = true;
      win.addEventListener("mousemove", this._onMouseMove);
      this.render();
    }

    // 注意 rotX/rotY 不重置（原实现如此）：下次进入、第一次 mousemove 前沿用旧角度。
    _onMouseLeave(e) {
      e.currentTarget.ownerDocument.defaultView.removeEventListener("mousemove", this._onMouseMove);
      this.hoverActive = false;
      this.render();
    }

    /* ---------------- 渲染（与 r$n / UK 的样式计算一致） ---------------- */
    render() {
      const t = this.cardScale;
      const d = this.width;
      const p = d / this.aspect;
      const m = d * t;
      const h = p * t;
      const a = this.rotY;
      const s = this.rotX;
      const r = this.hoverActive;
      const A = config.angleRange || 45;

      let containerTransform = "rotate3D( 0, 0, 0, 0deg)";
      let brightnessVal = 1;
      let brightness = "";
      let y = 1, b = 1, x = 1;

      if (r) {
        containerTransform = "rotateX(" + s + "deg) rotateY(" + a + "deg)";
        // Steam：brightness(w(s, -45, 45, 0, 2))。这里改为在有效倾斜范围
        // [-eff, eff] 上线性映射到 [min, max]；默认 min/max = 1 ∓ eff/45，结果完全相同。
        const eff = effectiveMaxAngle();
        const br = brightnessRange();
        brightnessVal = eff > 0 ? remap(s, -eff, eff, br.min, br.max) : 1;
        brightness = "brightness(" + brightnessVal + ")";
        y = remap(a, -A, A, -1, 1);
        b = remap(a, -A, A, 1, -1);
        x = remap(s, -A, A, -1, 1);
      }

      let cardTransform = `scale(${1 / t})`;
      if (this.animateHover && r) {
        cardTransform = "scale(1.0)";
        if (this.shiftX) cardTransform = `translateX(${this.shiftX}px) ` + cardTransform;
      }

      this.el.style.height = p + "px";

      const cs = this.card.style;
      cs.transform = cardTransform;
      cs.width = m + "px";
      cs.height = h + "px";
      cs.left = (-1 * (m - d)) / 2 + "px";
      cs.top = (-1 * (h - p)) / 2 + "px";

      const ownCls = this.owned ? "tc-owned" : "tc-unowned";
      const loadCls = this.loading ? "tc-loading" : this.error ? "tc-errored" : "tc-loaded";
      this.card.className = [
        "tc-card",
        loadCls,
        ownCls,
        (this.owned || this.bClickable) && "tc-clickable",
        this.animateHover && "tc-animate",
      ].filter(Boolean).join(" ");
      this.title.className = "tc-title" + (this.error ? " tc-error" : "");

      this.container.style.transform = containerTransform;

      this.img.style.filter =
        "saturate(" + (this.owned ? "1" : r ? "0.3" : "0.1") + ") " + brightness;

      this.shineW.layer.style.opacity = y;
      this.shineE.layer.style.opacity = b;
      this.shineS.layer.style.opacity = x;
      for (const g of [this.shineW.glow, this.shineE.glow, this.shineS.glow]) {
        g.style.left = -a * 2 + "px";
        g.style.top = s * 2 + "px";
      }

      if (this.onState) {
        this.onState(this, {
          hover: r, rotX: s, rotY: a, nx: this.nx, ny: this.ny,
          brightness: brightnessVal, shiftX: this.shiftX, scale: t,
        });
      }
    }

    destroy() {
      this._ro.disconnect();
      global.removeEventListener("mousemove", this._onMouseMove);
      instances.delete(this);
      this.el.remove();
    }

    /* ---------------- 静态：参数 ---------------- */
    static setConfig(partial) {
      Object.assign(config, partial);
      applyCssVars();
      instances.forEach((c) => c.render());
    }
    static resetConfig() {
      SteamTradingCard.setConfig({ ...DEFAULTS });
    }
  }

  SteamTradingCard.CARD_ASPECT = CARD_ASPECT;
  SteamTradingCard.DEFAULTS = DEFAULTS;
  SteamTradingCard.config = config;
  SteamTradingCard.sigmoid = sigmoid;
  SteamTradingCard.effectiveMaxAngle = effectiveMaxAngle;
  SteamTradingCard.linkedBrightness = linkedBrightness;
  applyCssVars();

  global.SteamTradingCard = SteamTradingCard;
})(window);
