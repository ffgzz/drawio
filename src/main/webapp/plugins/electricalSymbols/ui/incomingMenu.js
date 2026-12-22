// Keep the popup outside the toolbar's clipped scrolling area.
export function installIncomingMenu(ui, graph, count) {
  const key = "eidIncoming";
  const model = graph.getModel();
  const selection = graph.getSelectionModel();
  const style = document.createElement("style");
  style.textContent = `
    .eidFeedTrigger, .eidFeedList button {
      border:0; background:transparent; color:inherit; font:12px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
      cursor:pointer; display:inline-flex; align-items:center; justify-content:space-between;
      gap:8px; border-radius:5px; padding:0 9px; box-sizing:border-box; white-space:nowrap;
    }
    .eidMarkTools {display:inline-flex;align-items:center;gap:5px;vertical-align:middle;margin:0 6px}
    .eidMarkTools .eidFeedTrigger {
      height:26px;padding:0 8px;gap:5px;justify-content:center;line-height:1;
      border:1px solid #d5dce6;border-radius:6px;background:#fff;color:#344258;font-weight:500;
    }
    .eidMarkTools .eidFeedTrigger svg {flex:none}
    .eidMarkTools .eidFeedTrigger[aria-haspopup]::after {content:"";width:5px;height:5px;margin:0 2px 0 3px;
      border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:translateY(-2px) rotate(45deg)}
    .eidMarkTools .eidFeedTrigger:disabled {opacity:.55;cursor:default}
    .eidMarkTools .eidFeedTrigger:enabled:hover,.eidMarkTools .eidFeedTrigger[aria-expanded=true] {
      background:#f4f8ff;color:#1857b8;border-color:#a9c8f7}
    .eidMarkTools .eidFeedTrigger:focus-visible {outline:2px solid #60a5fa;outline-offset:1px}
    .eidMarkTools .eidFeedTrigger[data-marked=true] {color:#175ac3;background:#eaf3ff;border-color:#aacbfa}
    .eidMarkTools .eidFeedTrigger[data-marked=true]:hover {background:#dcecff;border-color:#78adfa}
    .geDarkMode .eidMarkTools .eidFeedTrigger {background:#252b35;color:#e2e8f0;border-color:#475569}
    .geDarkMode .eidMarkTools .eidFeedTrigger:is([data-marked=true],:enabled:hover,[aria-expanded=true]) {
      background:#203857;color:#bfdbfe;border-color:#4779b9}
    .eidFeedList {position:fixed;z-index:10020;background:#fff;border:1px solid #dce2ea;color:#334155;
      border-radius:9px;padding:4px;width:144px;box-sizing:border-box;box-shadow:0 5px 18px #0f172a20;overflow:auto}
    .eidFeedList button {display:flex;width:100%;height:30px;font-size:13px}
    .eidFeedList button:hover,.eidFeedList button:focus-visible {background:#f1f5f9;outline:none}
    .eidFeedList button[aria-checked=true] {color:#2563eb;background:#eff6ff}
    .eidFeedList button[aria-checked=true]::after {content:"";width:5px;height:9px;border:solid currentColor;border-width:0 1.6px 1.6px 0;transform:translate(-2px,-1px) rotate(45deg)}
    .eidFeedList hr {margin:4px;border:none;border-top:1px solid #94a3b844}
    .geDarkMode .eidFeedList {background:#252b35;color:#e2e8f0;border-color:#475569}
    .geDarkMode .eidFeedList button:hover,.geDarkMode .eidFeedList button:focus-visible {background:#384152}
    .geDarkMode .eidFeedList button[aria-checked=true] {color:#93c5fd;background:#233956}
  `;
  document.head.append(style);
  const tools = document.createElement("span");
  tools.className = "eidMarkTools";
  ui.toolbar.container.append(tools);
  function markLabel(button, path) {
    const ns = "http://www.w3.org/2000/svg";
    const icon = document.createElementNS(ns, "svg");
    icon.setAttribute("viewBox", "0 0 16 16");
    icon.setAttribute("width", "14");
    icon.setAttribute("height", "14");
    icon.setAttribute("aria-hidden", "true");
    const lines = document.createElementNS(ns, "path");
    lines.setAttribute("d", path);
    lines.setAttribute("fill", "none");
    lines.setAttribute("stroke", "currentColor");
    lines.setAttribute("stroke-width", "1.6");
    lines.setAttribute("stroke-linecap", "round");
    lines.setAttribute("stroke-linejoin", "round");
    icon.append(lines);
    const label = document.createElement("span");
    button.append(icon, label);
    return label;
  }
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "eidFeedTrigger";
  trigger.title = "选中一段或多段图形后标记进线";
  trigger.setAttribute("aria-label", "标记为进线");
  trigger.setAttribute("aria-haspopup", "menu");
  const feedLabel = markLabel(trigger, "M2 3v6h9M8 6l3 3-3 3M14 2v12");
  if (count) tools.append(trigger);
  const bus = document.createElement("button");
  bus.type = "button";
  bus.className = "eidFeedTrigger";
  bus.title = "选中一条竖线或竖直窄矩形标记母线，每页一条";
  const busLabel = markLabel(bus, "M4 2v12M6 2v12M6 4h7M6 8h7M6 12h7");
  tools.append(bus);
  const marked = cell => String(graph.getCellStyle(cell).eidBusbar) === "1";
  bus.onclick = () => {
    const cell = graph.getSelectionCell();
    if (!cell || bus.disabled) return;
    const remove = marked(cell);
    model.beginUpdate();
    try {
      const previous = model.getDescendants(model.getRoot()).filter(marked);
      if (previous.length) graph.setCellStyles("eidBusbar", null, previous);
      if (!remove) graph.setCellStyles("eidBusbar", "1", [cell]);
    } finally {
      model.endUpdate();
    }
    graph.container.focus();
  };
  const popup = document.createElement("div");
  popup.className = "eidFeedList";
  popup.setAttribute("role", "menu");
  popup.setAttribute("aria-label", "标记为进线");
  document.body.append(popup);
  const items = [];
  function close() {
    popup.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
  }
  function refresh() {
    close();
    const cells = graph.getSelectionCells();
    const slots = new Set(cells.map(cell => String(graph.getCellStyle(cell)[key] || "")));
    const slot = slots.size === 1 && [...slots][0];
    const cell = cells.length === 1 && cells[0];
    const active = cell && marked(cell);
    const state = cell && graph.view.getState(cell);
    const points = state && state.absolutePoints;
    const vertical = state && state.height > state.width && (model.isEdge(cell)
      ? points?.length >= 2 && points.every(p => p && Math.abs(p.x - points[0].x) < 0.01)
      : model.isVertex(cell) && (state.style.shape || "rectangle") === "rectangle" && !Number(state.style.rotation));
    bus.disabled = !active && (!vertical || !!graph.getCellStyle(cell)[key]);
    bus.setAttribute("aria-pressed", String(!!active));
    bus.dataset.marked = String(!!active);
    busLabel.textContent = active ? "取消母线标记" : "标记为母线";
    trigger.disabled = !cells.length || cells.some(marked);
    trigger.dataset.marked = String(!!slot);
    feedLabel.textContent = slot ? "已标记为进线 " + slot : "标记为进线";
    for (const item of items) {
      if (item.value) item.setAttribute("aria-checked", String(slot === item.value));
    }
  }
  function addItem(label, value) {
    const item = document.createElement("button");
    item.type = "button";
    item.tabIndex = -1;
    item.value = value;
    item.textContent = label;
    item.setAttribute("role", value ? "menuitemradio" : "menuitem");
    item.onclick = () => {
      const cells = graph.getSelectionCells();
      if (cells.length) graph.setCellStyles(key, value || null, cells);
      refresh();
      graph.container.focus();
    };
    items.push(item);
    popup.append(item);
  }
  for (let i = 1; i <= Math.min(count, 2); i++) addItem("进线 " + i, String(i));
  popup.append(document.createElement("hr"));
  addItem("取消进线标记", "");
  trigger.onclick = () => {
    if (!popup.hidden) return close();
    const rect = trigger.getBoundingClientRect();
    popup.hidden = false;
    popup.style.left = Math.max(4, Math.min(rect.right, innerWidth - 4) - popup.offsetWidth) + "px";
    popup.style.top = rect.bottom + 5 + "px";
    popup.style.maxHeight = Math.max(0, innerHeight - rect.bottom - 10) + "px";
    trigger.setAttribute("aria-expanded", "true");
    (popup.querySelector('[aria-checked="true"]') || items[0]).focus();
  };
  popup.onkeydown = event => {
    event.stopPropagation();
    if (event.key === "Escape" || event.key === "Tab") {
      close();
      trigger.focus();
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const next = items.indexOf(document.activeElement) + (event.key === "ArrowDown" ? 1 : -1);
      items[(next + items.length) % items.length].focus();
    }
  };
  const outside = event => {
    if (!popup.contains(event.target) && !trigger.contains(event.target)) close();
  };
  document.addEventListener("pointerdown", outside, true);
  window.addEventListener("blur", close);
  window.addEventListener("resize", close);
  selection.addListener(mxEvent.CHANGE, refresh);
  model.addListener(mxEvent.CHANGE, refresh);
  refresh();
  return () => {
    selection.removeListener(refresh);
    model.removeListener(refresh);
    document.removeEventListener("pointerdown", outside, true);
    window.removeEventListener("blur", close);
    window.removeEventListener("resize", close);
    tools.remove();
    popup.remove();
    style.remove();
  };
}
