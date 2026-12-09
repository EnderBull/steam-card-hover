// 卡图加载失败时的回退图：运行时生成的纯色 224×261 PNG
window.STEAM_CARD_PLACEHOLDER = (function () {
  const c = document.createElement("canvas");
  c.width = 224; c.height = 261;
  const g = c.getContext("2d");
  g.fillStyle = "#4a525c";
  g.fillRect(0, 0, c.width, c.height);
  return c.toDataURL("image/png");
})();
