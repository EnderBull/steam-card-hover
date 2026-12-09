/* 演示页逻辑：卡牌、参数滑块、S 曲线可视化、实时读数 */
(function () {
  "use strict";

  const STC = window.SteamTradingCard;
  const $ = (id) => document.getElementById(id);

  // ---------- 默认卡面（原创满铺插画，无边框/文字） ----------
  const CARDS = [
    { name: "Lantern Tower", motif: "tower", sky: ["#1b2a4a", "#e08a4a"], sun: "#ffd27a", hills: ["#3b3350", "#24203a", "#120f1e"] },
    { name: "Moss Golem",    motif: "golem", sky: ["#0f2a24", "#5f9a6a"], sun: "#e6ffb0", hills: ["#2c4a3a", "#1b3328", "#0c1a14"] },
    { name: "Sunken Bell",   motif: "bell",  sky: ["#06182e", "#2f6f9a"], sun: "#bfe8ff", hills: ["#1a3a5a", "#10263e", "#081524"] },
    { name: "Ash Tree",      motif: "tree",  sky: ["#2a1414", "#c0503a"], sun: "#ffb27a", hills: ["#4a2424", "#2e1616", "#170b0b"] },
    { name: "Starwell",      motif: "well",  sky: ["#120c2a", "#5a3f8a"], sun: "#f0d8ff", hills: ["#33285a", "#211a3e", "#110d22"] },
    { name: "Glass Fox",     motif: "fox",   sky: ["#2a2410", "#d0b050"], sun: "#fff2b0", hills: ["#5a4a24", "#3a3016", "#1c170b"] },
  ];
  const ART = CARDS.map((c, i) => CardArt.drawCard({ ...c, seed: 1337 + i * 7919 }));

  // 自定义图片：[{ url, name }]，为空时用默认卡面
  let customImgs = [];
  let objectURLs = [];
  let cards = [];

  function buildCards() {
    cards.forEach((c) => c.destroy());
    cards = [];
    CARDS.forEach((c, i) => {
      const owned = i < 3;
      const img = customImgs.length ? customImgs[i % customImgs.length] : null;
      const card = new STC(
        { strTitle: img ? img.name : c.name, strImgURL: img ? img.url : ART[i], nOwned: owned ? 1 : 0 },
        { animateHover: true, onState }
      );
      cards.push(card);
      $(owned ? "listOwned" : "listUnowned").appendChild(card.el);
    });
  }

  function setCustomImages(list) {
    objectURLs.forEach((u) => URL.revokeObjectURL(u));
    objectURLs = list.filter((x) => x.objectURL).map((x) => x.url);
    customImgs = list;
    buildCards();
  }

  function useFiles(fileList) {
    const files = [...fileList].filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    setCustomImages(files.map((f) => ({ url: URL.createObjectURL(f), name: f.name, objectURL: true })));
  }

  // ---------- 滑块 ----------
  const ctls = {};
  const fmt = (v, digits) => Number(v).toFixed(digits);

  function initControls() {
    document.querySelectorAll(".ctl").forEach((el) => {
      const key = el.dataset.key;
      const digits = +el.dataset.digits;
      const unit = el.dataset.unit;
      const label = el.querySelector("label");

      const top = document.createElement("div");
      top.className = "top";
      top.appendChild(label);
      const right = document.createElement("span");
      const val = document.createElement("span");
      val.className = "val";
      const def = document.createElement("span");
      def.className = "def";
      def.title = "点击恢复 Steam 默认值";
      right.append(val, def);
      top.appendChild(right);

      const input = document.createElement("input");
      input.type = "range";
      input.min = el.dataset.min;
      input.max = el.dataset.max;
      input.step = el.dataset.step;
      input.setAttribute("aria-label", label.textContent);

      el.append(top, input);
      ctls[key] = { el, input, val, def, digits, unit };

      input.addEventListener("input", () => {
        const v = parseFloat(input.value);
        if (key === "brightnessMin" || key === "brightnessMax") {
          // 手动调亮度：解除联动，把当前两端都固定下来
          const br = currentBrightness();
          $("linkBrightness").checked = false;
          STC.setConfig({ brightnessMin: br.min, brightnessMax: br.max, [key]: v });
        } else {
          STC.setConfig({ [key]: v });
        }
        sync();
      });
      def.addEventListener("click", () => {
        if (key === "brightnessMin" || key === "brightnessMax") {
          $("linkBrightness").checked = true;
          STC.setConfig({ brightnessMin: null, brightnessMax: null });
        } else {
          STC.setConfig({ [key]: STC.DEFAULTS[key] });
        }
        sync();
      });
    });
  }

  function currentBrightness() {
    const c = STC.config;
    if (c.brightnessMin == null || c.brightnessMax == null) return STC.linkedBrightness();
    return { min: c.brightnessMin, max: c.brightnessMax };
  }

  // 「Steam 默认值」：亮度默认值随倾斜参数变化（联动），其余为常量
  function defaultValue(key) {
    if (key === "brightnessMin") return STC.linkedBrightness(STC.DEFAULTS).min;
    if (key === "brightnessMax") return STC.linkedBrightness(STC.DEFAULTS).max;
    return STC.DEFAULTS[key];
  }

  function sync() {
    const c = STC.config;
    const br = currentBrightness();
    for (const key in ctls) {
      const { input, val, def, digits, unit } = ctls[key];
      const v = key === "brightnessMin" ? br.min : key === "brightnessMax" ? br.max : c[key];
      input.value = v;
      val.textContent = fmt(v, digits) + unit;
      const d = defaultValue(key);
      def.textContent = "Steam " + fmt(d, digits) + unit;
      val.classList.toggle("changed", Math.abs(v - d) > 1e-9 && fmt(v, digits) !== fmt(d, digits));
    }
    document.querySelectorAll('input[name="aspect"]').forEach((r) => (r.checked = r.value === c.aspectMode));
    $("lblOwned").textContent = "×" + fmt(c.scaleOwned, 2).replace(/\.?0+$/, "");
    $("lblUnowned").textContent = "×" + fmt(c.scaleUnowned, 2).replace(/\.?0+$/, "");
    $("effAngle").textContent = "±" + fmt(STC.effectiveMaxAngle(), 2) + "°";

    // 亮度条：0…2 区间内标出当前范围
    const bar = $("brightnessBar").firstElementChild;
    const lo = Math.max(0, Math.min(2, Math.min(br.min, br.max))) / 2;
    const hi = Math.max(0, Math.min(2, Math.max(br.min, br.max))) / 2;
    bar.style.left = lo * 100 + "%";
    bar.style.width = Math.max(0.5, (hi - lo) * 100) + "%";

    drawCurve();
  }

  // ---------- S 曲线可视化 ----------
  const SVGNS = "http://www.w3.org/2000/svg";
  let live = null; // { nx, ny, rotX, rotY }

  function drawCurve() {
    const svg = $("curve");
    const c = STC.config;
    const A = c.angleRange;
    const k = c.sigmoidRange;
    const eff = STC.effectiveMaxAngle();
    const yMax = Math.max(A, 1);
    const X0 = 34, X1 = 290, Y0 = 10, Y1 = 130;
    const px = (n) => X0 + ((n + 1) / 2) * (X1 - X0);
    const py = (deg) => Y0 + ((yMax - deg) / (2 * yMax)) * (Y1 - Y0);

    const parts = [];
    const line = (x1, y1, x2, y2, stroke, dash = "") =>
      parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="1"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`);
    const text = (x, y, s, anchor = "start", fill = "") =>
      parts.push(`<text x="${x}" y="${y}" text-anchor="${anchor}"${fill ? ` style="fill:${fill}"` : ""}>${s}</text>`);

    // 网格与坐标
    line(X0, py(0), X1, py(0), "#1c2430");
    line(px(0), Y0, px(0), Y1, "#1c2430");
    line(X0, Y0, X0, Y1, "#2a3340");
    text(X0 - 4, py(yMax) + 3, "+" + Math.round(yMax) + "°", "end");
    text(X0 - 4, py(0) + 3, "0°", "end");
    text(X0 - 4, py(-yMax) + 3, "−" + Math.round(yMax) + "°", "end");
    text(X0, 144, "−1 左/下");
    text(X1, 144, "右/上 +1", "end");
    text(px(0), 144, "鼠标位置", "middle");

    // 有效上下限
    line(X0, py(eff), X1, py(eff), "#ffc95c55", "3 3");
    line(X0, py(-eff), X1, py(-eff), "#ffc95c55", "3 3");
    text(X1 - 2, py(eff) - 3, "±" + eff.toFixed(1) + "°", "end", "#ffc95c");

    // 线性映射（无 S 曲线）
    parts.push(`<polyline fill="none" stroke="#56606d" stroke-dasharray="4 3" points="${px(-1)},${py(-A)} ${px(1)},${py(A)}"/>`);

    // S 曲线
    const pts = [];
    for (let i = 0; i <= 80; i++) {
      const n = -1 + (2 * i) / 80;
      const deg = A * (2 * STC.sigmoid(k * n) - 1);
      pts.push(px(n).toFixed(1) + "," + py(deg).toFixed(1));
    }
    parts.push(`<polyline fill="none" stroke="#47bfff" stroke-width="1.6" points="${pts.join(" ")}"/>`);

    // 当前鼠标
    if (live) {
      parts.push(`<circle cx="${px(live.nx)}" cy="${py(live.rotY)}" r="3.5" fill="#ff6b6b"/>`);
      parts.push(`<circle cx="${px(live.ny)}" cy="${py(live.rotX)}" r="3.5" fill="#7ee787"/>`);
      text(X0 + 4, Y0 + 8, "● X → rotateY", "start", "#ff6b6b");
      text(X0 + 4, Y0 + 19, "● Y → rotateX", "start", "#7ee787");
    }
    svg.innerHTML = parts.join("");
  }

  // ---------- 实时读数 ----------
  let curveRaf = 0;
  function onState(card, st) {
    const set = (k, v) => { const el = document.querySelector(`#readout [data-k="${k}"]`); if (el) el.textContent = v; };
    if (!st.hover) {
      if (card === hovered) { hovered = null; set("card", "—"); live = null; drawCurve(); }
      return;
    }
    hovered = card;
    set("card", card.data.strTitle + (card.owned ? "（已拥有）" : "（未拥有）"));
    set("rotX", st.rotX.toFixed(2) + "°");
    set("rotY", st.rotY.toFixed(2) + "°");
    set("brightness", st.brightness.toFixed(3));
    set("scale", "×" + +st.scale.toFixed(2) + " / " + st.shiftX.toFixed(1) + "px");
    live = st;
    if (!curveRaf) curveRaf = requestAnimationFrame(() => { curveRaf = 0; drawCurve(); });
  }
  let hovered = null;

  // ---------- 其他开关 ----------
  $("linkBrightness").addEventListener("change", (e) => {
    if (e.target.checked) STC.setConfig({ brightnessMin: null, brightnessMax: null });
    else {
      const br = STC.linkedBrightness();
      STC.setConfig({ brightnessMin: br.min, brightnessMax: br.max });
    }
    sync();
  });
  $("reset").addEventListener("click", () => {
    STC.resetConfig();
    $("linkBrightness").checked = true;
    sync();
  });
  $("bigglow").addEventListener("change", (e) => document.body.classList.toggle("tc-debug-bigglow", e.target.checked));
  $("outline").addEventListener("change", (e) => document.body.classList.toggle("tc-debug-outline", e.target.checked));
  // ---------- 卡面图片 ----------
  $("imgfile").addEventListener("change", (e) => { useFiles(e.target.files); e.target.value = ""; });
  for (const zone of [$("dropzone"), document.querySelector(".stage")]) {
    zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("over"); });
    zone.addEventListener("dragleave", (e) => { if (!zone.contains(e.relatedTarget)) zone.classList.remove("over"); });
    zone.addEventListener("drop", (e) => {
      e.preventDefault();
      zone.classList.remove("over");
      if (e.dataTransfer.files.length) return useFiles(e.dataTransfer.files);
      const url = e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain");
      if (url) setCustomImages([{ url: url.trim(), name: url.trim().split("/").pop() || "image" }]);
    });
  }
  $("applyimg").addEventListener("click", () => {
    const url = $("imgurl").value.trim();
    if (url) setCustomImages([{ url, name: url.split("/").pop() || "image" }]);
  });
  $("resetimg").addEventListener("click", () => { $("imgurl").value = ""; setCustomImages([]); });
  document.querySelectorAll('input[name="aspect"]').forEach((r) =>
    r.addEventListener("change", () => { STC.setConfig({ aspectMode: r.value }); sync(); })
  );

  initControls();
  buildCards();
  sync();
})();
