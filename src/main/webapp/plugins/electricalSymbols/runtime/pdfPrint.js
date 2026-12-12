import { frameDomainApi } from "../domain/frame.js";
import { PX_PER_MM } from "../domain/frameA4Geometry.js";
import { withAllFramesExpanded } from "./viewportVirtualization.js";

const CSS_PIXELS_PER_MM = 96 / 25.4;

function getPrintFrames(graph) {
  const groups = new Map();
  for (const frame of frameDomainApi.getAllDrawingFrames()) {
    const geometry = graph.getModel().getGeometry(frame);
    if (!graph.isCellVisible(frame) || !(geometry?.width > 0 && geometry.height > 0)) {
      continue;
    }

    const groupId = frameDomainApi.getFrameGroupId(frame);
    if (!groups.has(groupId)) {
      groups.set(groupId, []);
    }
    groups.get(groupId).push(frame);
  }

  return Array.from(groups.values()).flatMap((frames) => frames.sort((a, b) =>
    frameDomainApi.getFramePageNumber(a) - frameDomainApi.getFramePageNumber(b)));
}

function renderFrames(ui, graph, frames, targetWindow = null) {
  const scale = CSS_PIXELS_PER_MM / PX_PER_MM;
  const preview = PrintDialog.createPrintPreview(graph, scale, null, 0, 0, 0, true);
  preview.title = ui.getBaseFilename(true);
  preview.pageSelector = false;
  preview.addPageCss = false;
  preview.defaultCss += "@media print {body > div + div {break-before: page;}}";
  preview.getPageClassCss = (pageClass, format) => {
    const width = format.width / CSS_PIXELS_PER_MM;
    const height = format.height / CSS_PIXELS_PER_MM;
    return `@page ${pageClass} {margin: 0; size: ${width}mm ${height}mm;}
      .${pageClass} {page: ${pageClass}; width: ${width}mm; height: ${height}mm; overflow: hidden;}
      @media print {.${pageClass} {height: calc(${height}mm - 1px);}}`;
  };

  const view = graph.getView();
  const cssTransforms = graph.useCssTransforms;
  const originalBounds = graph.getGraphBounds;
  const { scale: viewScale, translate } = view;
  if (cssTransforms) {
    // Match the native print action's view coordinates for CSS-transformed canvases.
    graph.useCssTransforms = false;
    view.scale = 1;
    view.translate = new mxPoint(0, 0);
  }

  try {
    frames.forEach((frame, index) => {
      const { x, y, width, height } = graph.getModel().getGeometry(frame);
      const origin = frameDomainApi.getAbsoluteOrigin(frame);
      const format = new mxRectangle(0, 0, width * scale, height * scale);
      const anchor = "eid-pdf-sheet-" + (index + 1);

      // Limit the native Draw.io printer to this sheet on the continuous canvas.
      // It renders the same cells, including any wires that cross the sheet edge.
      graph.getGraphBounds = () => new mxRectangle(
        (x + origin.x + view.translate.x) * view.scale,
        (y + origin.y + view.translate.y) * view.scale,
        width * view.scale,
        height * view.scale,
      );

      if (index === 0) {
        preview.open(null, targetWindow, true, true, anchor, format);
      } else {
        preview.appendGraph(graph, scale, 0, 0, true, true, anchor, format);
      }

      if (preview.wnd == null || !preview.wnd.document.getElementById(anchor)) {
        throw new Error("无法打开完整的打印预览，请允许弹出窗口后重试。");
      }
    });
    return preview;
  } catch (error) {
    if (targetWindow == null) preview.wnd?.close();
    throw error;
  } finally {
    graph.getGraphBounds = originalBounds;
    graph.useCssTransforms = cssTransforms;
    view.scale = viewScale;
    view.translate = translate;
  }
}

export function prepareEidPdfPages(ui, graph) {
  const frames = getPrintFrames(graph);
  // The native print renderer writes into a private document without opening a tab.
  const iframe = document.createElement("iframe");
  iframe.style.display = "none";
  document.body.appendChild(iframe);
  try {
    return withAllFramesExpanded(() => {
      const target = iframe.contentWindow;
      const doc = target.document;
      doc.open();
      doc.write("<!doctype html><html><head></head><body></body></html>");
      doc.close();

      if (frames.length > 0) {
        renderFrames(ui, graph, frames, target);
        return frames.map((frame, index) => {
          const { width, height } = graph.getModel().getGeometry(frame);
          const svg = doc.getElementById("eid-pdf-sheet-" + (index + 1))?.querySelector("svg");
          if (!svg) throw new Error("无法渲染第 " + (index + 1) + " 个图框。");
          return { width_mm: width / PX_PER_MM, height_mm: height / PX_PER_MM, svg: svg.outerHTML };
        });
      }

      if (!graph.getChildCells(graph.getDefaultParent()).length) {
        throw new Error("当前画布没有可导出的图纸内容。");
      }
      const format = graph.pageFormat.clone();
      format.width *= graph.pageScale;
      format.height *= graph.pageScale;
      const preview = PrintDialog.createPrintPreview(graph, 1, format, 0, 0, 0, true);
      preview.pageSelector = false;
      preview.open(null, target, true, true);
      return Array.from(doc.body.children, (page) => {
        const svg = page.querySelector("svg");
        if (!svg) throw new Error("无法渲染图纸页面。");
        return { width_mm: format.width / CSS_PIXELS_PER_MM,
          height_mm: format.height / CSS_PIXELS_PER_MM, svg: svg.outerHTML };
      });
    });
  } finally {
    iframe.remove();
  }
}

export function openEidPdfPrint(ui, graph) {
  const frames = getPrintFrames(graph);
  if (frames.length === 0) {
    ui.actions.get("print").funct();
    return;
  }

  // The button inside Draw.io provides the user gesture needed to open the print window.
  ui.confirm(`将 ${frames.length} 个图框合为一个 PDF。请在打印窗口选择「另存为 PDF」。`, () => {
    try {
      withAllFramesExpanded(() => {
        const preview = renderFrames(ui, graph, frames);
        preview.closeDocument();
        Graph.rewritePageLinks(preview.wnd.document, true);
        PrintDialog.printPreview(preview);
      });
    } catch (error) {
      ui.handleError(error);
    }
  }, null, mxResources.get("print"));
}
