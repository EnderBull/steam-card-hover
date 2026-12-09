# 框架封装

库本身是命令式的：创建实例 → 把 `instance.el` 放进 DOM → 参数变化时 `setOptions` → 卸载时 `destroy()`。
各框架只需把这四步接到组件生命周期上。CSS 在应用入口全局引入一次即可。

要点（所有框架通用）：
- 实例只创建一次，参数变化用 `setOptions`。每次渲染都重建会导致悬停状态和过渡丢失。
- 自己把 `card.el` 插入 DOM 后调用一次 `card.measure()`（或直接用 `card.mount(host)`），避免首帧高度为 0。
- 卸载时调用 `destroy()`，它会断开 ResizeObserver 并移除 window 上的 mousemove 监听。
- `onClick` / `onState` 用 ref 或最新闭包传入，避免拿到过期状态。
- SSR（Next.js / Nuxt / SvelteKit）：库在模块顶层只读取 `window.matchMedia`，并且做了判空，所以导入是安全的；
  但创建实例必须放在客户端生命周期里（如 useEffect、onMounted），不能在服务端执行。

## React

```jsx
import { useEffect, useRef } from "react";
import SteamCardHover from "./steam-card-hover.js";
import "./steam-card-hover.css";
import "./steam-card-hover-masks.css"; // 可选

export function SteamCard({ onClick, ...options }) {
  const hostRef = useRef(null);
  const cardRef = useRef(null);
  const clickRef = useRef(onClick);
  clickRef.current = onClick;

  // 挂载一次
  useEffect(() => {
    const card = SteamCardHover.create({
      ...options,
      onClick: onClick ? (c, e) => clickRef.current?.(c, e) : null,
    });
    hostRef.current.appendChild(card.el);
    card.measure();
    cardRef.current = card;
    return () => card.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 参数变化 → setOptions（options 用值比较，避免每次渲染都触发）
  const key = JSON.stringify(options);
  useEffect(() => {
    cardRef.current?.setOptions(options);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // display: contents 让外壳直接参与父级的 flex/grid 布局
  return <div ref={hostRef} style={{ display: "contents" }} />;
}

// 使用
<div style={{ display: "flex", gap: 8 }}>
  {items.map((it) => <SteamCard key={it.id} image={it.cover} alt={it.name} scale={1.5} />)}
</div>
```

`content` 传 React 节点时，先用 `createPortal` 渲染到一个容器 div，再把这个 div 作为 `content` 传入：

```jsx
const [box] = useState(() => document.createElement("div"));
// options.content = box; 然后在 JSX 里：
{createPortal(<MyTile />, box)}
```

## Vue 3

```vue
<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from "vue";
import SteamCardHover from "./steam-card-hover.js";
import "./steam-card-hover.css";

const props = defineProps({ options: { type: Object, default: () => ({}) } });
const host = ref(null);
let card;

onMounted(() => {
  card = SteamCardHover.create(props.options);
  host.value.appendChild(card.el);
  card.measure();
});
watch(() => props.options, (o) => card?.setOptions(o), { deep: true });
onBeforeUnmount(() => card?.destroy());
</script>

<template><div ref="host" style="display: contents" /></template>
```

## Svelte

```svelte
<script>
  import { onMount } from "svelte";
  import SteamCardHover from "./steam-card-hover.js";
  export let options = {};
  let host, card;
  onMount(() => {
    card = SteamCardHover.create(options);
    host.appendChild(card.el);
    card.measure();
    return () => card.destroy();
  });
  $: card && card.setOptions(options);
</script>

<div bind:this={host} style="display: contents"></div>
```

也可以写成 action：`use:steamCard={opts}`，在 action 里对节点调用 `SteamCardHover.enhance(node, opts)`，并在 update/destroy 里分别调用 setOptions/destroy。

## Angular

```ts
@Component({ selector: "steam-card", template: "", styles: [":host{display:contents}"] })
export class SteamCardComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() options: any = {};
  private card?: any;
  constructor(private host: ElementRef<HTMLElement>, private zone: NgZone) {}
  ngAfterViewInit() {
    // 在 Angular zone 外运行，避免每次 mousemove 都触发变更检测
    this.zone.runOutsideAngular(() => {
      this.card = SteamCardHover.create(this.options);
      this.host.nativeElement.appendChild(this.card.el);
      this.card.measure();
    });
  }
  ngOnChanges() { this.card?.setOptions(this.options); }
  ngOnDestroy() { this.card?.destroy(); }
}
```

## Web Component（框架无关）

```js
class SteamCardElement extends HTMLElement {
  static observedAttributes = ["src", "scale", "variant", "width", "aspect", "glow-base"];
  connectedCallback() {
    this.style.display = "contents";
    this.card = SteamCardHover.create(this.#opts());
    this.appendChild(this.card.el);
    this.card.measure();
  }
  attributeChangedCallback() { this.card?.setOptions(this.#opts()); }
  disconnectedCallback() { this.card?.destroy(); this.card = null; }
  #opts() {
    const n = (k) => (this.hasAttribute(k) ? Number(this.getAttribute(k)) : undefined);
    const o = { image: this.getAttribute("src"), alt: this.getAttribute("alt") || "" };
    if (this.hasAttribute("scale")) o.scale = n("scale");
    if (this.hasAttribute("width")) o.width = n("width");
    if (this.hasAttribute("glow-base")) o.glowBase = n("glow-base");
    if (this.hasAttribute("variant")) o.variant = this.getAttribute("variant");
    if (this.hasAttribute("aspect")) {
      const a = this.getAttribute("aspect");
      o.aspect = isNaN(a) ? a : Number(a);
    }
    return o;
  }
}
customElements.define("steam-card", SteamCardElement);
// <steam-card src="a.jpg" scale="1.5"></steam-card>
```

样式不要放进 Shadow DOM：卡牌渲染在 light DOM 里，全局 CSS 才能作用到它。

## 桌面壳（Electron / Tauri / WebView2 / CEF）

和网页用法相同。Steam 客户端本身就运行在 CEF（Chromium）里，所以 Chromium 内核的渲染结果与 Steam 最接近。
在 WebKit（macOS Tauri / Safari）中，`mask-image` 已加上标准写法和 `-webkit-` 前缀，效果一致。
