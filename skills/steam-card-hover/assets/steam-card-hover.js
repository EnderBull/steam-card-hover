/*!
 * steam-card-hover — Steam 客户端集换式卡牌悬停交互（放大 / 3D 倾斜 / 亮度 / 阴影 / 纸纹光照）
 * 逻辑逐行移植自 Steam 客户端 steamui/ui.js 的 r$n / UK；默认参数 = Steam 原值。
 * 零依赖，UMD：<script> 全局 SteamCardHover / CommonJS / AMD / ESM 打包器均可用。
 * 需配合 steam-card-hover.css（必需）与 steam-card-hover-masks.css（可选，纸纹遮罩）。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else if (typeof define === "function" && define.amd) define([], factory);
  else root.SteamCardHover = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Steam 卡牌宽高比 n$n = 224/261（卡图 206×240 同比例）
  const STEAM_ASPECT = 224 / 261;

  const DEFAULTS = Object.freeze({
    // ---- 内容 ----
    image: null,            // 图片 URL（与 content 二选一）
    content: null,          // HTMLElement 或 HTML 字符串，作为卡面
    alt: "",                // 图片 alt；加载失败时作为卡面文字
    // ---- 尺寸 ----
    width: null,            // 静止宽度：数字(px) 或 CSS 字符串；null = 交给 CSS（默认 85px）
    aspect: "steam",        // 'steam'(224:261) | 'image'(跟随图片) | 数字(宽/高)
    fit: "cover",           // 图片 object-fit
    radius: 2,              // px，圆角
    // ---- 放大 ----
    variant: "owned",       // 'owned' 全彩 | 'unowned' 灰度 30% 不透明（Steam 未拥有卡）
    scale: null,            // 悬停放大倍数；null = owned 2.5 / unowned 1.5（Steam）
    scaleDuration: 320,     // ms
    // ---- 倾斜 ----
    sigmoidRange: 1,        // S 曲线输入范围 k
    angleRange: 45,         // 角度映射上限 A；有效最大倾斜 = A·(2σ(k)−1) ≈ 20.80°
    tiltDuration: 0,        // ms，0 = 直接跟手（Steam）
    perspective: 500,       // px
    // ---- 亮度 ----
    brightnessMin: null,    // null = 跟随倾斜（Steam：1 + rotateX/45，≈0.538）
    brightnessMax: null,    //                                         ≈1.462
    // ---- 阴影 / 高光 ----
    shadow: "10px 20px 32px 1px #000000ab",
    shadowDuration: 210,    // ms，同时用于高光淡入淡出
    glowBase: 0.1,          // px，高光层 em 基准；Steam 为 0.1（高光仅 2px），10 = 明显可见
    paperTexture: true,     // 是否使用纸纹遮罩（需加载 masks CSS）
    // ---- 行为 ----
    animateHover: true,
    edgeAvoid: true,        // 放大后超出窗口右缘时左移（Steam 行为）
    edgeMargin: 30,         // px
    respectReducedMotion: true, // 系统开启「减少动态效果」时关闭倾斜与过渡（非 Steam 行为）
    interactiveContent: false,  // 卡面内有按钮/链接需要点击时设为 true（见文档）
    onClick: null,          // (instance, event) => void；设置后卡牌可点击、可键盘聚焦
    onState: null,          // (instance, state) => void；每次渲染回调，用于调试/联动
    className: "",          // 附加到外壳的类名
  });

  function remap(v, inMin, inMax, outMin, outMax) {
    if (inMax === inMin) return v >= inMax ? outMax : outMin;
    let t = (v - inMin) / (inMax - inMin);
    t = Math.min(Math.max(t, 0), 1);
    return outMin + (outMax - outMin) * t;
  }
  function sigmoid(x) {
    return 1 / (1 + Math.E ** -x);
  }
  function effectiveMaxAngle(o) {
    o = o || DEFAULTS;
    return o.angleRange * (2 * sigmoid(o.sigmoidRange) - 1);
  }
  function linkedBrightness(o) {
    o = o || DEFAULTS;
    const e = effectiveMaxAngle(o);
    const a = o.angleRange || 45;
    return { min: remap(-e, -a, a, 0, 2), max: remap(e, -a, a, 0, 2) };
  }
  const px = (v) => (typeof v === "number" ? v + "px" : v);
  const reduceMQ =
    typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

  let uid = 0;

  class SteamCardHover {
    constructor(options) {
      this.options = Object.assign({}, DEFAULTS, options || {});
      this.hoverActive = false;
      this.rotX = 0;        // s
      this.rotY = 0;        // a
      this.shiftX = 0;      // l
      this.width = 0;       // d
      this.mediaAspect = 0;
      this.loading = false;
      this.error = false;
      this._onMouseMove = this._onMouseMove.bind(this);
      this._onMouseEnter = this._onMouseEnter.bind(this);
      this._onMouseLeave = this._onMouseLeave.bind(this);
      this._onClick = this._onClick.bind(this);
      this._onKey = this._onKey.bind(this);
      this._build();
      this._applyOptions();
      this.render();
    }

    /* ---------- 派生值 ---------- */
    get owned() { return this.options.variant !== "unowned"; }
    get scale() { return this.options.scale ?? (this.owned ? 2.5 : 1.5); }
    get aspect() {
      const a = this.options.aspect;
      if (typeof a === "number" && a > 0) return a;
      if (a === "image" && this.mediaAspect) return this.mediaAspect;
      return STEAM_ASPECT;
    }
    get reducedMotion() {
      return !!(this.options.respectReducedMotion && reduceMQ && reduceMQ.matches);
    }

    /* ---------- DOM ---------- */
    _build() {
      const wrapper = document.createElement("div");
      const card = document.createElement("div");
      const container = document.createElement("div");
      const title = document.createElement("div");
      wrapper.className = "stc-wrapper";
      card.className = "stc-card";
      container.className = "stc-container";
      title.className = "stc-title";
      title.id = "stc-title-" + ++uid;
      card.setAttribute("aria-labelledby", title.id);

      container.appendChild(title);
      const mk = (dir) => {
        const layer = document.createElement("div");
        layer.className = "stc-shine stc-shine-" + dir;
        const glow = document.createElement("div");
        glow.className = "stc-glow";
        layer.appendChild(glow);
        container.appendChild(layer);
        return { layer, glow };
      };
      // 顺序与 Steam 一致：W、E、S（S 在最上层，是 mousemove 的 offsetX 参照）
      this.shineW = mk("w");
      this.shineE = mk("e");
      this.shineS = mk("s");

      card.appendChild(container);
      wrapper.appendChild(card);
      Object.assign(this, { el: wrapper, card, container, title });

      card.addEventListener("mouseenter", this._onMouseEnter);
      card.addEventListener("mouseleave", this._onMouseLeave);
      card.addEventListener("click", this._onClick);
      card.addEventListener("keydown", this._onKey);

      this._buildMedia();

      this._ro = new ResizeObserver((entries) => {
        for (const e of entries) this.width = e.contentRect.width;
        this.render();
      });
      this._ro.observe(wrapper);
    }

    _buildMedia() {
      if (this.media) this.media.remove();
      const o = this.options;
      this.error = false;
      this.title.textContent = o.alt || "";
      let media;
      if (o.content != null) {
        media = document.createElement("div");
        media.className = "stc-media stc-content";
        if (typeof o.content === "string") media.innerHTML = o.content;
        else media.appendChild(o.content);
        this.loading = false;
      } else {
        media = document.createElement("img");
        media.className = "stc-media";
        media.alt = o.alt || "";
        media.draggable = false;
        media.decoding = "async";
        this.loading = !!o.image;
        media.addEventListener("load", () => {
          this.loading = false;
          if (media.naturalWidth && media.naturalHeight) {
            this.mediaAspect = media.naturalWidth / media.naturalHeight;
          }
          this.render();
        });
        media.addEventListener("error", () => {
          this.loading = false;
          this.error = true;
          this.render();
        });
        if (o.image) media.src = o.image;
      }
      this.container.insertBefore(media, this.container.firstChild);
      this.media = media;
    }

    _applyOptions() {
      const o = this.options;
      const s = this.el.style;
      s.setProperty("--stc-scale-duration", o.scaleDuration + "ms");
      s.setProperty("--stc-tilt-duration", o.tiltDuration + "ms");
      s.setProperty("--stc-perspective", o.perspective + "px");
      s.setProperty("--stc-shadow", o.shadow);
      s.setProperty("--stc-shadow-duration", o.shadowDuration + "ms");
      s.setProperty("--stc-radius", px(o.radius));
      s.setProperty("--stc-glow-base", o.glowBase + "px");
      s.setProperty("--stc-fit", o.fit);
      if (o.width != null) s.width = px(o.width);

      const clickable = typeof o.onClick === "function";
      this.card.tabIndex = clickable ? 0 : -1;
      if (clickable) this.card.setAttribute("role", "button");
      else this.card.removeAttribute("role");

      this.el.className = [
        "stc-wrapper",
        this.owned ? "stc-owned" : "stc-unowned",
        o.animateHover && "stc-animate",
        !o.paperTexture && "stc-no-texture",
        o.interactiveContent && "stc-interactive",
        o.className,
      ].filter(Boolean).join(" ");
    }

    /* ---------- 事件（Steam r$n） ---------- */
    _onMouseMove(e) {
      const o = this.options;
      let nx, ny;
      if (o.interactiveContent) {
        // 光照层不拦截指针时，用卡牌（未旋转）外框归一化
        const r = this.card.getBoundingClientRect();
        nx = remap(e.clientX, r.left, r.right, -1, 1);
        ny = remap(e.clientY, r.top, r.bottom, 1, -1);
      } else {
        // Steam 原算法：offsetX/offsetY 相对最上层光照层（旋转容器内的本地坐标）
        const t = this.scale, d = this.width;
        const m = d * t, h = (d / this.aspect) * t;
        nx = remap(e.offsetX, 0, m, -1, 1);
        ny = remap(e.offsetY, 0, h, 1, -1);
      }
      const k = o.sigmoidRange, A = o.angleRange;
      this.nx = nx;
      this.ny = ny;
      this.rotY = remap(sigmoid(nx * k), 0, 1, -A, A);
      this.rotX = remap(sigmoid(ny * k), 0, 1, -A, A);
      this.render();
    }

    _onMouseEnter(e) {
      if (!this.options.animateHover) return;
      const win = e.currentTarget.ownerDocument.defaultView;
      if (!this.hoverActive) {
        this.shiftX = 0;
        if (this.options.edgeAvoid) {
          const r = e.currentTarget.getBoundingClientRect();
          const right = r.left + r.width / 2 + (r.width * this.scale) / 2;
          const limit = win.innerWidth - this.options.edgeMargin;
          if (right > limit) this.shiftX = limit - right;
        }
      }
      this.hoverActive = true;
      win.addEventListener("mousemove", this._onMouseMove);
      this.render();
    }

    // 与 Steam 一致：离开时不清零倾斜角
    _onMouseLeave(e) {
      e.currentTarget.ownerDocument.defaultView.removeEventListener("mousemove", this._onMouseMove);
      this.hoverActive = false;
      this.render();
    }

    _onClick(e) {
      if (typeof this.options.onClick === "function") this.options.onClick(this, e);
    }
    _onKey(e) {
      if ((e.key === "Enter" || e.key === " ") && typeof this.options.onClick === "function") {
        e.preventDefault();
        this.options.onClick(this, e);
      }
    }

    /* ---------- 渲染（Steam r$n / UK） ---------- */
    render() {
      const o = this.options;
      const t = this.scale, d = this.width;
      const p = d / this.aspect, m = d * t, h = p * t;
      const reduced = this.reducedMotion;
      const r = this.hoverActive && o.animateHover;
      const a = reduced ? 0 : this.rotY;
      const s = reduced ? 0 : this.rotX;
      const A = o.angleRange || 45;

      let containerTransform = "rotate3D( 0, 0, 0, 0deg)";
      let bVal = 1, brightness = "";
      let y = 1, b = 1, x = 1;
      if (r) {
        containerTransform = "rotateX(" + s + "deg) rotateY(" + a + "deg)";
        const eff = effectiveMaxAngle(o);
        const lb = linkedBrightness(o);
        const bMin = o.brightnessMin ?? lb.min;
        const bMax = o.brightnessMax ?? lb.max;
        bVal = eff > 0 ? remap(s, -eff, eff, bMin, bMax) : 1;
        brightness = "brightness(" + bVal + ")";
        y = remap(a, -A, A, -1, 1);
        b = remap(a, -A, A, 1, -1);
        x = remap(s, -A, A, -1, 1);
      }

      let cardTransform = `scale(${1 / t})`;
      if (r) {
        cardTransform = "scale(1.0)";
        if (this.shiftX) cardTransform = `translateX(${this.shiftX}px) ` + cardTransform;
      }

      this.el.style.height = p + "px";
      this.el.classList.toggle("stc-reduced", reduced);
      const cs = this.card.style;
      cs.transform = cardTransform;
      cs.width = m + "px";
      cs.height = h + "px";
      cs.left = (-(m - d)) / 2 + "px";
      cs.top = (-(h - p)) / 2 + "px";

      const cl = this.card.classList;
      cl.toggle("stc-loading", this.loading);
      cl.toggle("stc-errored", this.error);
      cl.toggle("stc-loaded", !this.loading && !this.error);
      cl.toggle("stc-clickable", typeof o.onClick === "function");
      cl.toggle("stc-hover", r);
      this.title.classList.toggle("stc-title-visible", this.error);

      this.container.style.transform = containerTransform;
      this.media.style.filter =
        "saturate(" + (this.owned ? "1" : r ? "0.3" : "0.1") + ") " + brightness;

      this.shineW.layer.style.opacity = y;
      this.shineE.layer.style.opacity = b;
      this.shineS.layer.style.opacity = x;
      for (const g of [this.shineW.glow, this.shineE.glow, this.shineS.glow]) {
        g.style.left = -a * 2 + "px";
        g.style.top = s * 2 + "px";
      }

      if (typeof o.onState === "function") {
        o.onState(this, {
          hover: r, rotateX: s, rotateY: a, brightness: bVal,
          scale: t, shiftX: this.shiftX, width: d, height: p,
        });
      }
    }

    /* ---------- 公共方法 ---------- */
    setOptions(partial) {
      const prev = this.options;
      this.options = Object.assign({}, prev, partial || {});
      if (prev.image !== this.options.image || prev.content !== this.options.content) {
        this.mediaAspect = 0;
        this._buildMedia();
      } else if (prev.alt !== this.options.alt) {
        this.title.textContent = this.options.alt || "";
        if (this.media.tagName === "IMG") this.media.alt = this.options.alt || "";
      }
      this._applyOptions();
      this.render();
      return this;
    }

    mount(parent, before) {
      parent.insertBefore(this.el, before || null);
      this.measure();
      return this;
    }

    // 立即按当前布局测量宽度并渲染（ResizeObserver 要到下一帧才回调，这里避免首帧高度为 0）。
    // 若外壳是通过其他方式插入 DOM 的，插入后调用一次即可。
    measure() {
      const w = this.el.getBoundingClientRect().width;
      if (w && w !== this.width) {
        this.width = w;
        this.render();
      }
      return this;
    }

    destroy() {
      this._ro.disconnect();
      const win = this.el.ownerDocument.defaultView;
      if (win) win.removeEventListener("mousemove", this._onMouseMove);
      this.el.remove();
    }

    /* ---------- 静态工厂 ---------- */
    static create(options) {
      return new SteamCardHover(options);
    }

    // 原地增强页面上已有的 <img> 或任意元素：替换为卡牌，保留其当前宽度与比例
    static enhance(target, options) {
      if (target.__steamCardHover) return target.__steamCardHover;
      const o = Object.assign({}, options || {});
      const rect = target.getBoundingClientRect();
      const isImg = target.tagName === "IMG";
      if (o.width == null && rect.width) o.width = rect.width;
      if (isImg) {
        if (o.image == null) o.image = target.currentSrc || target.src;
        if (o.alt == null || o.alt === "") o.alt = target.alt;
        if (o.aspect == null) {
          o.aspect = target.complete && target.naturalWidth
            ? target.naturalWidth / target.naturalHeight
            : "image";
        }
      } else {
        if (o.content == null) o.content = target;
        if (o.aspect == null && rect.width && rect.height) o.aspect = rect.width / rect.height;
      }
      const marker = document.createComment("steam-card-hover");
      target.parentNode.insertBefore(marker, target);
      const inst = new SteamCardHover(o);
      marker.parentNode.replaceChild(inst.el, marker);
      if (isImg) target.remove();
      inst.measure();
      inst.el.__steamCardHover = inst;
      target.__steamCardHover = inst;
      return inst;
    }

    // 声明式：<img data-steam-card data-scale="1.5" data-variant="unowned" ...>
    static autoInit(root, selector) {
      root = root || document;
      selector = selector || "[data-steam-card]";
      const out = [];
      root.querySelectorAll(selector).forEach((el) => {
        if (el.__steamCardHover) return;
        const opts = {};
        for (const key of Object.keys(DEFAULTS)) {
          if (!(key in el.dataset)) continue;
          const raw = el.dataset[key];
          let v = raw;
          if (raw === "true") v = true;
          else if (raw === "false") v = false;
          else if (raw !== "" && !isNaN(raw)) v = Number(raw);
          opts[key] = v;
        }
        out.push(SteamCardHover.enhance(el, opts)); // 已增强的元素会被 __steamCardHover 标记跳过
      });
      return out;
    }
  }

  SteamCardHover.DEFAULTS = DEFAULTS;
  SteamCardHover.STEAM_ASPECT = STEAM_ASPECT;
  SteamCardHover.effectiveMaxAngle = effectiveMaxAngle;
  SteamCardHover.linkedBrightness = linkedBrightness;
  SteamCardHover.sigmoid = sigmoid;
  return SteamCardHover;
});
