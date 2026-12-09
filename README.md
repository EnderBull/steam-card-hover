# Steam Card Hover

**在线体验：https://enderbull.github.io/steam-card-hover/**

![演示：鼠标悬停时卡牌放大、跟随鼠标 3D 倾斜并变亮](docs/demo.gif)

```bash
npx skills add EnderBull/steam-card-hover
```

复刻 Steam 客户端「库 → 游戏详情页 → 集换式卡牌」的鼠标悬停交互：放大、跟随鼠标的 3D 倾斜、随倾斜变化的亮度、柔和投影和纸纹光照。
参数不是目测出来的，而是取自 Steam 客户端的前端代码，默认值与 Steam 完全一致，并且全部可调。

A faithful recreation of the Steam client's trading-card hover effect (scale, sigmoid-mapped 3D tilt, brightness, shadow, paper-texture light), with live tuning sliders and a drop-in skill for AI agents.

## 在线 Demo

- 左侧是 3 张「已拥有」卡牌（悬停时放大 ×2.5）和 3 张「未拥有」卡牌（灰度显示，放大 ×1.5）。
- 右侧面板可以实时调节放大倍数、过渡时长、S 曲线、角度上限、透视距离和亮度范围，曲线图会实时标出当前鼠标位置对应的倾斜角。
- 「卡面图片」可以选本地图片、拖入图片或粘贴链接，用任意图片替换卡面；卡牌比例可选 Steam 224:261 或跟随图片。

本地运行：直接双击 `index.html` 即可，或者在仓库根目录执行：

```bash
python3 -m http.server 8765
```

## 作为 Agent Skill 使用

`skills/steam-card-hover/` 是一个标准的 Agent Skill，包含零依赖的 JS/CSS 库、集成说明、框架封装和布局陷阱清单。
安装后，让 Claude Code 等 agent 制作卡牌墙、封面网格、商品卡、成就墙之类的界面时，它会直接把这个效果集成进你的项目。

```bash
npx skills add EnderBull/steam-card-hover            # 安装到当前项目
npx skills add EnderBull/steam-card-hover -g         # 安装到全局
```

也可以不经过 agent，直接使用库文件（位于 `skills/steam-card-hover/assets/`）：

```html
<link rel="stylesheet" href="steam-card-hover.css">
<link rel="stylesheet" href="steam-card-hover-masks.css"> <!-- 可选：纸纹遮罩 -->
<script src="steam-card-hover.js"></script>
<script>
  // 新建一张卡牌
  SteamCardHover.create({ image: "cover.jpg", scale: 1.5 }).mount(document.querySelector(".grid"));
  // 或者把页面上已有的图片原地变成卡牌
  SteamCardHover.enhance(document.querySelector("img.cover"));
  // 或者用 data 属性声明：<img src="a.jpg" data-steam-card data-scale="1.6">
  SteamCardHover.autoInit();
</script>
```

完整参数、React/Vue/Svelte/Angular 封装和集成注意事项见 [SKILL.md](skills/steam-card-hover/SKILL.md)。
可以直接打开 [example.html](skills/steam-card-hover/assets/example.html) 看四种用法的示例。

## 效果参数（默认 = Steam 原值）

| 部分 | 默认值 |
|---|---|
| 放大 | 静止 `scale(1/倍数)`，悬停 `scale(1)`；已拥有 2.5 / 未拥有 1.5；320ms ease |
| 倾斜 | 鼠标位置归一化为 −1…1 → ×k → sigmoid → 映射到 ±A；k=1、A=45° 时有效最大 **±20.80°**；无过渡，直接跟手；perspective 500px |
| 亮度 | `1 + rotateX/45`，约 0.538（鼠标在底边）～ 1.462（顶边） |
| 阴影 | 悬停 `10px 20px 32px 1px #000000ab`，210ms ease-in-out |
| 纸纹光照 | W/E/S 三层方向遮罩，不透明度随倾斜变化，内含随倾斜移动的径向高光 |
| 层级 | 悬停 z-index 10；移出后在过渡期内保持 9，缩回中的卡牌不会被邻居盖住 |
| 右缘避让 | 放大后超过窗口右缘 30px 时自动左移 |
| 未拥有 | saturate 0.1（悬停 0.3），30% 不透明，底色 #394149 |

**关于高光**：Steam 原版卡牌设置了 `font-size: 0.1px`，而高光层的尺寸是 `20em`，实际只有 2px，基本看不见。
所以 Steam 的观感主要来自放大、倾斜、亮度和阴影。Demo 里的「放大高光层」开关和库里的 `glowBase: 10` 可以让高光明显可见。

## 实现依据

参数取自 [SteamDatabase/SteamTracking](https://github.com/SteamDatabase/SteamTracking) 追踪的 Steam 客户端前端文件（2026-12）：
`ClientExtracted/steamui/ui.js` 中的 `r$n`（悬停计算）、`UK`（卡牌组件），以及 `css/ui.css` 中对应的 CSS Modules 类。
算法、混淆类名映射和精确数值见 [steam-source.md](skills/steam-card-hover/references/steam-source.md)。
本仓库的 JS/CSS 代码都是重新编写的。

## 仓库结构

```
index.html, css/, js/            在线 Demo（GitHub Pages 直接发布仓库根目录）
skills/steam-card-hover/         Agent Skill
  SKILL.md                       给 agent 的集成说明
  assets/                        库文件、纸纹贴图、示例页
  references/                    框架封装、Steam 源码对照
tools/generate-paper-texture.py  纸纹遮罩生成脚本（Python + NumPy + Pillow）
docs/demo.gif                    演示录屏
```

## 许可与声明

[MIT](LICENSE)。纸纹遮罩是用 `tools/generate-paper-texture.py` 程序生成的原创纹理，默认卡面也是程序绘制的原创插画，仓库中不含 Steam 客户端的任何素材。

本项目与 Valve Corporation 无关，也未获其认可。「Steam」是 Valve Corporation 的商标，这里仅用于说明效果的来源。
