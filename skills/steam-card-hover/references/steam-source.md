# Steam 源码对照

只有在需要核对「与 Steam 是否一致」或者深入改动算法时才读这一节。

## 来源

SteamDatabase/SteamTracking 仓库追踪的 Steam 客户端前端文件（2026-12）：
- `ClientExtracted/steamui/ui.js`：hook `r$n`（悬停计算）、`t$n`（图片加载状态）、组件 `UK`（卡牌）、`a$n`（库详情页「集换式卡牌」区块）
- `ClientExtracted/steamui/css/ui.css`：CSS Modules 哈希类
- `ClientExtracted/steamui/images/bump_paper_{n,s,e,w}.png`：256×256 白色 + alpha 的纸纹遮罩（本库没有使用这几张原图，而是用 `tools/generate-paper-texture.py` 生成的原创纹理代替）

## 原始算法（r$n，去混淆）

```js
const ASPECT = 224 / 261;                     // n$n
// d = 外壳宽度（ResizeObserver），t = cardScale（已拥有 2.5，未拥有 1.5）
p = d / ASPECT; m = d * t; h = p * t;

onMouseEnter(e):                              // ee
  if (!hover) {
    r = e.currentTarget.getBoundingClientRect();
    right = r.left + r.width/2 + r.width*t/2;
    shift = right > innerWidth - 30 ? innerWidth - right - 30 : 0;
  }
  hover = true; window.addEventListener("mousemove", onMove);

onMove(e):                                    // C，注意监听在 window 上
  x = w(e.offsetX, 0, m, -1, 1);  y = w(e.offsetY, 0, h, 1, -1);
  x = sigmoid(x); y = sigmoid(y);
  rotY = w(x, 0, 1, -45, 45); rotX = w(y, 0, 1, -45, 45);

onMouseLeave: removeEventListener; hover = false   // 倾斜角不清零

render:
  container.transform = hover ? `rotateX(${rotX}deg) rotateY(${rotY}deg)` : "rotate3D( 0, 0, 0, 0deg)";
  img.filter = `saturate(${owned ? 1 : hover ? 0.3 : 0.1}) ` + (hover ? `brightness(${w(rotX,-45,45,0,2)})` : "");
  shineW.opacity = hover ? w(rotY,-45,45,-1,1) : 1;
  shineE.opacity = hover ? w(rotY,-45,45,1,-1) : 1;
  shineS.opacity = hover ? w(rotX,-45,45,-1,1) : 1;
  glow.left = -rotY*2 px; glow.top = rotX*2 px;          // 三层共用
  card.style = { width: m, height: h, left: -(m-d)/2, top: -(h-p)/2,
                 transform: hover ? `${shift ? `translateX(${shift}px) ` : ""}scale(1.0)` : `scale(${1/t})` };
  wrapper.height = p;
```

`w(v, a, b, c, d)` 是线性重映射。sigmoid(±1) = 0.731 / 0.269，所以：
- 最大倾斜 = 45 × (2 × 0.731059 − 1) = **±20.795°**
- 亮度 = 1 ± 20.795/45 = **0.5379 ～ 1.4621**

`e.offsetX` 是相对鼠标下最上层元素计算的，即 S 光照层。这一层位于已旋转的容器内，浏览器会把坐标换算到它未变换前的本地坐标系，所以范围始终是 [0, m]，不受放大过渡和倾斜的影响。

## 类名映射（ui.css）

| 哈希 | 角色 | 本库 |
|---|---|---|
| `-Eg4Kk-lyFI-` | 外壳（31%，56–85px） | `.stc-wrapper` |
| `mNVfMlNyTfg-` | animateHover | `.stc-animate` |
| `ZOcxh9dTYM8-` | 卡牌（perspective 500px，font-size 0.1px，transform 0.32s） | `.stc-card` |
| `u0Z54CBaCPE-` | 旋转容器（#000 底，0.5px 边，2px 圆角，transition 0s/0.21s） | `.stc-container` |
| `qlNSqVdZTIM-` | 卡图 | `.stc-media` |
| `Hfe0edN6RZs-` / `IVO2Xd6xfzo-` | 失败时的标题 / 显示 | `.stc-title` / `.stc-title-visible` |
| `HUXXxnwSDAg-` / `G9t3xQKmCUo-` / `g57Ldsgsi0I-` | 光照层 S / E / W（mask 30% 平铺） | `.stc-shine-s/e/w` |
| `XMMPX7v7eQk-` | 径向高光 20em，margin -6em/-8em | `.stc-glow` |
| `MSjDvepf0g0-` / `D8Idbs6QJmw-` | 未拥有 / 已拥有 | `.stc-unowned` / `.stc-owned` |
| `IzVoYePg7F8-` / `BlzDnGuOY9Y-` | 加载中 / 已加载 | `.stc-loading` / `.stc-loaded` |
| `GVclM0SWAIA-` | 可点击 | `.stc-clickable` |
| `wQglBzCOM6Q-` | z-index 9→1 关键帧 | `stc-zindex-settle` |

悬停样式：`.VQn.anim:hover .JQn{opacity:1}`，`.VQn.anim:hover .HQn{box-shadow:10px 20px 32px 1px #000000ab}`，外壳 `:hover{z-index:10}`。

## 本库与 Steam 的差异（均可还原）

| 项 | Steam | 本库默认 | 还原方式 |
|---|---|---|---|
| 卡图尺寸 | `width:100%; margin-bottom:-2.5%`（高度随图） | 铺满，object-fit cover | 图片比例为 224:261 时两者视觉相同 |
| 高光 em 基准 | 在卡牌上设置 font-size 0.1px | 设在光照层上 `--stc-glow-base` | 结果相同，并且不影响 content 模式下的文字 |
| 减少动态效果 | 无 | 系统开启时禁用 | `respectReducedMotion: false` |
| 键盘焦点 | 始终可聚焦 | 仅设置 onClick 时可聚焦 | — |
| 加载失败 | 灰色占位图 + 标题 | 底色 + 标题 | — |
