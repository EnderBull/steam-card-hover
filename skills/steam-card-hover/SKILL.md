---
name: steam-card-hover
description: Add the Steam client's trading-card hover interaction to any web page or app UI. On hover the card scales up, tilts in 3D toward the mouse through a sigmoid curve, changes brightness with the tilt, casts a soft drop shadow and shows a paper-texture light layer. Its algorithm and default values follow the Steam client's own front-end code (independently rewritten), and all parameters are tunable. Use this skill whenever the user wants Steam-style or "trading card" hover cards, 3D tilt / parallax hover on cards, covers, thumbnails, product tiles, avatars, achievement badges, collectible or inventory grids, game libraries, NFT or Pokémon-style card galleries, or "make these cards feel like Steam cards". It applies in plain HTML, React, Vue, Svelte, Angular, Electron/Tauri or any WebView UI, even when the user only says "add a hover tilt effect like Steam" and does not mention this skill.
---

# Steam 集换式卡牌悬停交互

一个零依赖的 JS + CSS 小库，把 Steam 客户端「库 → 游戏详情 → 集换式卡牌」的悬停效果搬到任意页面。
默认参数与 Steam 客户端完全一致（逆向自 `steamui/ui.js` 与 `ui.css`），可按实例调参。

## 效果构成（默认值）

| 部分 | 行为 |
|---|---|
| 放大 | 静止 `scale(1/倍数)`，悬停 `scale(1)`；倍数 已拥有 2.5 / 未拥有 1.5；过渡 320ms ease |
| 倾斜 | 鼠标位置归一化为 −1…1 → ×k → sigmoid → 映射到 ±A。k=1、A=45° 时**有效最大 ±20.80°**；无过渡，直接跟手；perspective 500px |
| 亮度 | `brightness = 1 + rotateX/45`，约 0.538（鼠标在底边）～ 1.462（顶边），无过渡 |
| 阴影 | 悬停 `10px 20px 32px 1px #000000ab`，210ms ease-in-out |
| 纸纹光照 | W/E/S 三层纸纹遮罩，不透明度随倾斜变化；内含随倾斜移动的径向高光 |
| 层级 | 悬停 z-index 10；移出后在过渡期内保持 9，缩回中的卡牌不会被邻居盖住 |
| 右缘避让 | 放大后超过窗口右缘 30px 时自动左移 |
| 未拥有 | 灰度（saturate 0.1，悬停 0.3），卡面 30% 不透明，底色 #394149 |

注意：Steam 原版的高光层只有 2px，基本看不见，所以「原味」观感主要来自放大、倾斜、亮度和阴影。
要明显的光泽就设 `glowBase: 10`（见下文参数表）。

## 文件

```
assets/steam-card-hover.js         库本体（UMD，全局名 SteamCardHover）
assets/steam-card-hover.css        样式（必需）
assets/steam-card-hover-masks.css  纸纹遮罩 data URI（可选，约 370KB）
assets/textures/paper_{n,s,e,w}.png 同一组纸纹的 PNG 原图（想用外链图片代替 data URI 时用）
assets/example.html                四种用法示例，可直接打开
references/frameworks.md           React / Vue / Svelte / Angular / Web Component 封装
references/steam-source.md         Steam 源码对照、原始算法、精确数值
```

## 集成步骤

1. **复制资源**：把 `assets/` 里的 3 个库文件复制到目标项目的静态资源目录或组件目录。
   不要用 CDN 或相对 skill 目录的路径引用，因为目标项目必须自带这些文件。
2. **引入**：CSS 在前，JS 在后。
   ```html
   <link rel="stylesheet" href="steam-card-hover.css">
   <link rel="stylesheet" href="steam-card-hover-masks.css"> <!-- 可选 -->
   <script src="steam-card-hover.js"></script>
   ```
   用打包器时：`import SteamCardHover from "./steam-card-hover.js"`（UMD 兼容 CommonJS/ESM 互操作），
   CSS 用 `import "./steam-card-hover.css"`。
3. **选一种用法**（下一节）。
4. **检查布局陷阱**（再下一节），然后在浏览器里实际悬停验证。

## 四种用法

```js
// A. 创建：返回实例，实例.el 是要插入的元素
const card = SteamCardHover.create({ image: "cover.jpg", alt: "Cover" }).mount(listEl);

// B. 原地增强已有 <img> / 元素：保留原宽度与原比例（img 默认 aspect = 图片原始比例）
SteamCardHover.enhance(document.querySelector("img.cover"), { scale: 1.5 });

// C. 声明式：data-* 名称即参数名（kebab-case），然后调用 autoInit()
//    <img src="a.jpg" data-steam-card data-scale="1.6" data-glow-base="10">
SteamCardHover.autoInit();            // 可传 (rootEl, selector)

// D. 任意 HTML 作为卡面
SteamCardHover.create({ content: someElementOrHtmlString, width: 160, aspect: 3 / 4 });
```

实例方法：
- `setOptions(partial)`：实时改参，换 image/content 时会重建卡面。
- `mount(parent, before?)`：插入 DOM，并立即测量尺寸。
- `measure()`：如果你自己把 `card.el` 插入 DOM（比如框架封装里），插入后调用一次，避免第一帧高度为 0。
- `destroy()`：销毁实例。
静态辅助有 `SteamCardHover.DEFAULTS`、`effectiveMaxAngle(opts)` 和 `linkedBrightness(opts)`。

## 参数

| 参数 | 默认 | 说明 |
|---|---|---|
| `image` / `content` / `alt` | — | 卡面：图片 URL，或 HTMLElement / HTML 字符串；alt 在图片加载失败时作为文字显示 |
| `width` | `null` | 静止宽度（数字 px 或 CSS 字符串）；null 时由 CSS 决定，默认 85px |
| `aspect` | `'steam'` | `'steam'`=224:261；`'image'`=跟随图片；或数字（宽/高）。卡牌高度 = 宽 / aspect |
| `fit` | `'cover'` | 图片 object-fit |
| `radius` | `2` | 圆角 px |
| `variant` | `'owned'` | `'unowned'` = Steam 未拥有卡的灰度半透明样式 |
| `scale` | `null` | 悬停放大倍数；null 时已拥有 2.5、未拥有 1.5 |
| `scaleDuration` | `320` | 放大过渡 ms |
| `sigmoidRange` (k) | `1` | 越大越接近线性、倾斜越大；有效最大倾斜 = A·(2σ(k)−1) |
| `angleRange` (A) | `45` | 角度映射上限 |
| `tiltDuration` | `0` | 倾斜/亮度过渡 ms；0 = 直接跟手 |
| `perspective` | `500` | 透视距离 px，越小立体感越强 |
| `brightnessMin/Max` | `null` | null = 跟随倾斜（Steam 逻辑）；设置后在有效倾斜范围内线性映射 |
| `shadow` / `shadowDuration` | Steam 值 / `210` | 悬停阴影与其过渡（也用于高光淡入淡出） |
| `glowBase` | `0.1` | 高光 em 基准 px；Steam 为 0.1（2px），10 时高光明显 |
| `paperTexture` | `true` | 是否使用纸纹遮罩（需引入 masks CSS） |
| `edgeAvoid` / `edgeMargin` | `true` / `30` | 右缘避让 |
| `respectReducedMotion` | `true` | 系统开启「减少动态效果」时禁用倾斜和过渡（非 Steam 行为，建议保留） |
| `interactiveContent` | `false` | 卡面内有按钮/链接时设为 true，见陷阱 4 |
| `onClick` | `null` | `(card, event)`；设置后卡牌可点击，Tab 可聚焦，Enter/空格触发 |
| `onState` | `null` | `(card, state)`；每帧状态（rotateX/Y、brightness、scale…），用于调试 |
| `className` | `""` | 附加到外壳的类 |

**参数取向**：用户要「和 Steam 一样」就别改默认值。在真实产品里，2.5 倍放大通常太大，可参考下面几组：
- 商品/封面网格：`scale: 1.15–1.3, perspective: 800, glowBase: 10`
- 收藏/成就墙：`scale: 1.5, sigmoidRange: 1.5, glowBase: 10`
- 克制的 UI 微交互：`scale: 1.05–1.1, angleRange: 25, tiltDuration: 60`

## 布局陷阱（集成时逐条检查）

卡牌放大后会溢出自身占位，这是这种效果最容易出问题的地方。

1. **祖先 `overflow: hidden/auto` 会把放大的卡牌裁掉**，横向滚动列表、轮播、带圆角的卡片容器都常见这个问题。
   解决办法：给容器留出 padding，或者去掉该祖先的 overflow 限制。
   需要的余量大约是 `宽 × (scale−1)/2`（左右各一份），垂直方向同理。
2. **层叠上下文**：悬停时外壳的 z-index 为 10，只在同一个层叠上下文里有效。
   如果每个卡牌外面还包了一层带 `transform`、`filter`、`opacity<1`、`z-index` 的元素，就要把 z-index 提到那层上：
   `.item:hover { z-index: 10; position: relative; }`
3. **占位尺寸由外壳决定**：外壳宽度来自 `width` 或 CSS，高度由 JS 按 aspect 写入。
   不要给 `.stc-wrapper` 设固定高度；在 flex/grid 里，给外壳宽度或用 `width: '100%'` 让它填满格子。
   外壳带 `flex: none`，需要伸缩时可以覆盖。
4. **卡面里的可交互元素**：默认光照层盖在卡面上方，接收所有鼠标事件（Steam 靠它取坐标），卡面里的按钮因此点不到。
   需要点击时设 `interactiveContent: true`：光照层不再拦截事件，倾斜改用卡牌外框坐标计算，和 Steam 原算法有极小差异。
5. **`content` 模式下**，传入的元素会被放进 `.stc-media`（100%×100%）。让它自身 `width/height: 100%`，不要带外边距。
6. **图片比例**：`aspect: 'steam'` 会居中裁切；想完整显示用 `'image'` 或数字。
   `enhance(img)` 默认保留原图比例，最好在图片 load 后再调用，否则在图片尺寸未知前会先按 Steam 比例占位。
7. **全局 CSS 冲突**：库里的类都以 `stc-` 开头，盒模型也已显式声明。
   如果宿主页面有 `img { max-width:100%; height:auto }` 之类的规则，要确认没有覆盖 `.stc-media` 的 `height:100%`。
   有冲突时提高选择器权重。
8. **触屏**：效果依赖鼠标悬停。触屏上点击会触发一次进入，不需要额外处理；如果不希望触屏上放大，可以用 `@media (hover: none)` 不初始化。

框架封装（组件挂载/卸载时调用 create/destroy、响应式参数用 setOptions）见 `references/frameworks.md`。
只有接入 React、Vue、Svelte、Angular 或 Web Component 时才需要读它。

## 验证

集成后在浏览器里实际验证（有浏览器工具就自己操作）：
- 悬停时卡牌放大到目标倍数并跟随鼠标倾斜：鼠标在上半部时更亮，在下半部时更暗。
- 阴影在 0.2 秒左右出现；移出后卡牌平滑缩回，缩回过程中不被相邻元素盖住。
- 放大后的卡牌没有被任何祖先裁切。最靠右的卡牌在窗口右缘附近会自动左移。
- 控制台没有报错。纸纹遮罩如果没有生效，可以检查 `.stc-shine` 的 computed `mask-image` 是否为 data URL。
- 用 `onState` 打印状态，可以核对倾斜角是否在 ±有效最大值内。

## 许可与素材

整个 skill 采用 MIT 许可。纸纹遮罩是原创的程序生成纹理，不是 Steam 客户端里的原始贴图，可以随产品一起分发。
想换纹理时覆盖 `--stc-bump-s/e/w` 三个 CSS 变量，填入自己的 data URL 或图片 URL。
用外链 PNG 时注意 `mask-image` 按 CORS 模式加载，需要同源或服务器允许跨域。
不加载 masks 时效果完全正常，在默认 `glowBase` 下看不出区别。

算法和数值是对公开客户端行为的复刻，JS/CSS 代码为重新编写。本项目与 Valve 无关，「Steam」是 Valve Corporation 的商标，这里仅用于描述效果来源。
