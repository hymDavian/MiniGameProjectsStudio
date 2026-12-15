/** 轻量 DOM 辅助：骨架与各皮肤卡片构建共用。 */
export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/** 生产者图标节点：有立绘引用时交给加载器，否则用 emoji；slotClass 为各世界槽位样式类。 */
export function iconNode(skin, producer, art, fallback, slotClass = "p-icon") {
  const icon = el("div", slotClass, fallback);
  const frame = skin.producerFrame ? skin.producerFrame(producer) : "";
  if (frame) icon.style.borderColor = frame;
  if (art) skin.mountProducerArt?.(icon, art, fallback);
  return icon;
}
