// Export coordinates and line breaks from Draw.io's view rather than inferring
// them from the model styles. The extra attributes belong only to the CAD copy.
export function addCadCanvasLayout(graph, xml) {
  const view = graph.getView();
  const drawMatrix = view.getDrawPane().getScreenCTM();
  if (!drawMatrix) return;

  const toView = drawMatrix.inverse();
  const point = (x, y) => [
    round(x / view.scale - view.translate.x),
    round(y / view.scale - view.translate.y),
  ];
  const canvas = document.createElement("canvas").getContext("2d");
  for (const node of xml.getElementsByTagName("mxCell")) {
    const cell = graph.getModel().getCell(node.getAttribute("id") || node.parentNode.getAttribute("id"));
    const state = view.getState(cell);
    if (!state) continue;

    if (state.absolutePoints?.length >= 2 && state.absolutePoints.every(Boolean)) {
      node.setAttribute("eidCadPolyline", JSON.stringify(state.absolutePoints.map(({ x, y }) => point(x, y))));
    }
    if (!canvas || !state.text?.node) continue;

    const foreign = state.text.node.querySelector("foreignObject");
    if (!foreign) {
      const runs = svgTextRuns(state, toView, view.scale, point);
      if (runs.length) node.setAttribute("eidCadTextRuns", JSON.stringify(runs));
      continue;
    }
    const screen = foreign?.getScreenCTM();
    if (!screen) continue;

    const toLocal = screen.inverse();
    const toGraph = toView.multiply(screen);
    const walker = document.createTreeWalker(foreign, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const lines = [];
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      const style = getComputedStyle(text.parentElement);
      if (!text.data.trim() || style.visibility !== "visible") continue;

      canvas.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const font = canvas.measureText("H");
      const fontHeight = font.fontBoundingBoxAscent + font.fontBoundingBoxDescent;
      if (!(fontHeight > 0)) continue;

      let offset = 0;
      let line = null;
      for (const character of text.data) {
        range.setStart(text, offset);
        offset += character.length;
        range.setEnd(text, offset);
        const rect = range.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;

        const center = new DOMPoint(rect.x + rect.width / 2, rect.y + rect.height / 2).matrixTransform(toLocal);
        const width = Math.abs(screen.a) >= Math.abs(screen.b)
          ? (rect.width - Math.abs(screen.c) * fontHeight) / Math.abs(screen.a)
          : (rect.height - Math.abs(screen.d) * fontHeight) / Math.abs(screen.b);
        const y = center.y + (font.fontBoundingBoxAscent - font.fontBoundingBoxDescent) / 2;
        if (!line || Math.abs(line.y - y) > 0.5) {
          line = { value: "", left: center.x - width / 2, right: center.x + width / 2, y };
          lines.push(line);
        }
        line.value += character;
        line.right = center.x + width / 2;
        line.font = style.fontFamily;
        line.bold = Number(style.fontWeight) >= 600;
        line.italic = style.fontStyle !== "normal";
        line.color = state.style.fontColor || "#000000";
        line.capHeight = capHeight(style, toGraph, view.scale);
      }
    }
    const runs = lines.filter((line) => line.value.trim() && line.right > line.left && line.capHeight > 0)
      .map(({ left, right, y, capHeight, ...run }) => {
        const start = new DOMPoint(left, y).matrixTransform(toGraph);
        const end = new DOMPoint(right, y).matrixTransform(toGraph);
        return { ...run, start: point(start.x, start.y), end: point(end.x, end.y), height: round(capHeight) };
      });
    if (runs.length) node.setAttribute("eidCadTextRuns", JSON.stringify(runs));
  }
}

// Draw.io uses SVG text for CAD-template labels, including the cabinet
// headings and the rotated incoming annotations. SVG provides the baseline
// directly, after alignment and rotation have been applied.
function svgTextRuns(state, toView, viewScale, point) {
  const runs = [];
  const elements = state.text.node.localName === "text"
    ? [state.text.node]
    : state.text.node.querySelectorAll("text");
  for (const text of elements) {
    const value = text.textContent;
    const screen = text.getScreenCTM();
    const length = text.getNumberOfChars();
    if (!value.trim() || !screen || !length) continue;

    const style = getComputedStyle(text);
    if (style.visibility !== "visible") continue;
    const toGraph = toView.multiply(screen);
    const start = text.getStartPositionOfChar(0).matrixTransform(toGraph);
    const end = text.getEndPositionOfChar(length - 1).matrixTransform(toGraph);
    const height = capHeight(style, toGraph, viewScale);
    if (height <= 0 || Math.hypot(end.x - start.x, end.y - start.y) <= 0.01) continue;

    runs.push({
      value,
      start: point(start.x, start.y),
      end: point(end.x, end.y),
      height: round(height),
      font: style.fontFamily,
      bold: Number(style.fontWeight) >= 600,
      italic: style.fontStyle !== "normal",
      color: state.style.fontColor || "#000000",
    });
  }
  return runs;
}

function capHeight(style, matrix, scale) {
  // Arial's cap height is 0.716 em. Measuring a 14px glyph with Canvas yields
  // an integer pixel that changes with zoom and makes CAD labels jump in size.
  return parseFloat(style.fontSize) * 0.716 * Math.hypot(matrix.c, matrix.d) / scale;
}

function round(value) {
  return Math.round(value * 1000) / 1000;
}
