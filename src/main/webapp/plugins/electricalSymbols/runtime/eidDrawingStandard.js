/**
 * E&iD drawing presentation standard.
 *
 * Display measurements in millimetres and use a 2.5 mm minor grid when
 * opening an EID diagram. Page dimensions and cell geometry retain their
 * native Draw.io coordinates.
 *
 * 这里是编辑器里字体字号的唯一出口：每次模型变动都会把有文字的单元改写成
 * 下面这套值，所以要跟客户图纸对齐就得改这里。
 */
import {
  EID_DRAWING_FONT_FAMILY,
  EID_LINE_WIDTH_PX,
  EID_TEXT_HEIGHT_MM,
  EID_TEXT_SIZE_PX,
} from "../domain/drawingTypography.js";

function getVisibleLabel(graph, cell) {
  var value = graph.convertValueToString(cell);

  if (value == null) {
    return "";
  }

  return String(value)
    .replace(/<br\s*\/?\s*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:nbsp|#160);/gi, " ")
    .trim();
}

function isZeroOpacity(value) {
  var opacity = parseFloat(value);

  return !isNaN(opacity) && opacity <= 0;
}

function rawStyleValue(style, key) {
  var match = String(style || "").match(
    new RegExp("(?:^|;)" + key + "=([^;]*)", "i"),
  );

  return match != null ? String(match[1]).trim() : null;
}

function explicitStyleValue(style, key) {
  var value = rawStyleValue(style, key);

  return value != null ? value.toLowerCase() : null;
}

function hasStyleToken(style, token) {
  return new RegExp("(?:^|;)" + token + "(?:;|$)", "i").test(
    String(style || ""),
  );
}

function hasVisibleStroke(style, computedStyle) {
  var explicitStrokeColor = explicitStyleValue(style, "strokeColor");
  var explicitStrokeWidth = parseFloat(explicitStyleValue(style, "strokeWidth"));
  var explicitOpacity = explicitStyleValue(style, "opacity");
  var explicitStrokeOpacity = explicitStyleValue(style, "strokeOpacity");
  var strokeColor = String(
    mxUtils.getValue(computedStyle, mxConstants.STYLE_STROKECOLOR, ""),
  ).toLowerCase();
  var shape = String(
    mxUtils.getValue(computedStyle, mxConstants.STYLE_SHAPE, ""),
  ).toLowerCase();

  if (
    hasStyleToken(style, "text") ||
    shape === "text" ||
    explicitStrokeColor === "none" ||
    explicitStrokeColor === "transparent" ||
    (!isNaN(explicitStrokeWidth) && explicitStrokeWidth <= 0) ||
    isZeroOpacity(explicitOpacity) ||
    isZeroOpacity(explicitStrokeOpacity) ||
    strokeColor === "none" ||
    strokeColor === "transparent"
  ) {
    return false;
  }

  return !(
    isZeroOpacity(mxUtils.getValue(computedStyle, mxConstants.STYLE_OPACITY, 100)) ||
    isZeroOpacity(
      mxUtils.getValue(computedStyle, mxConstants.STYLE_STROKE_OPACITY, 100),
    )
  );
}

function isVisibleSvgPaint(value) {
  var paint = String(value || "").trim().toLowerCase();

  return paint.length > 0 && paint !== "none" && paint !== "transparent";
}

function isWhiteSvgPaint(value) {
  var paint = String(value || "").trim().toLowerCase();

  return paint === "white" || paint === "#fff" || paint === "#ffffff";
}

var FRAME_CAPTION_HEIGHT_MM = 1.5;
var FRAME_CAPTIONS = new Set(["drawing name", "drawing number", "revision", "page/pages"]);

function isFrameCaption(element) {
  var text = element.closest("text");
  return text != null && FRAME_CAPTIONS.has(
    text.textContent.trim().toLowerCase().replace(/\s+/g, " ").replace(/\s*\/\s*/g, "/"),
  );
}

function standardizeEmbeddedSvgStyle(style, cell, fontSize, strokeWidth) {
  var image = rawStyleValue(style, mxConstants.STYLE_IMAGE);

  if (
    image == null ||
    image.toLowerCase().indexOf("data:image/svg+xml,") !== 0 ||
    cell.geometry == null ||
    !(Number(cell.geometry.width) > 0)
  ) {
    return style;
  }

  var comma = image.indexOf(",");
  var svg;

  try {
    svg = decodeURIComponent(image.substring(comma + 1));
  } catch (_error) {
    return style;
  }

  var documentNode = new DOMParser().parseFromString(svg, "image/svg+xml");

  if (documentNode.querySelector("parsererror") != null) {
    return style;
  }

  var svgRoot = documentNode.documentElement;
  var keepsCadStyle = svgRoot.getAttribute("data-eid-cad-symbol") === "secondary-load";
  var viewBoxParts = String(svgRoot.getAttribute("viewBox") || "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);

  if (viewBoxParts.length !== 4 || !(viewBoxParts[2] > 0)) {
    return style;
  }

  var modelScale = Number(cell.geometry.width) / viewBoxParts[2];

  if (!(modelScale > 0)) {
    return style;
  }

  var svgStrokeWidth = strokeWidth / modelScale;
  var svgFontSize = fontSize / modelScale;
  var isFrame = cell.value?.getAttribute?.("pluginType") === "drawingFrame";
  var keepsFrameColors = isFrame && svgRoot.getAttribute("data-eid-preserve-colors") === "1";
  var elements = svgRoot.querySelectorAll("*");
  var i;

  for (i = 0; i < elements.length; i += 1) {
    var element = elements[i];
    var inlineStyle = element.style;
    var stroke = element.getAttribute("stroke");
    var inlineStroke =
      inlineStyle != null ? inlineStyle.getPropertyValue("stroke") : "";
    var hasStroke = isVisibleSvgPaint(stroke) || isVisibleSvgPaint(inlineStroke);

    if (keepsCadStyle && hasStroke) {
      // A full screen pixel crowds the closely spaced outlines at normal zoom.
      // CAD export reads data-cad-lineweight independently of this display width.
      element.setAttribute("stroke-width", "0.65");
      element.setAttribute("vector-effect", "non-scaling-stroke");
      if (inlineStyle?.getPropertyValue("stroke-width")) {
        inlineStyle.setProperty("stroke-width", "0.65");
      }
    }

    if (hasStroke && !keepsFrameColors) {
      if (isVisibleSvgPaint(stroke)) {
        element.setAttribute("stroke", "#000000");
      }

      if (isVisibleSvgPaint(inlineStroke)) {
        inlineStyle.setProperty("stroke", "#000000");
      }
    }

    if (
      !keepsCadStyle &&
      (hasStroke ||
        (element.hasAttribute("stroke-width") &&
          String(stroke || "").toLowerCase() !== "none"))
    ) {
      element.setAttribute("stroke-width", String(svgStrokeWidth));

      if (
        inlineStyle != null &&
        inlineStyle.getPropertyValue("stroke-width").length > 0
      ) {
        inlineStyle.setProperty("stroke-width", String(svgStrokeWidth));
      }
    }

    var tagName = String(element.localName || element.tagName || "").toLowerCase();
    var fill = element.getAttribute("fill");
    var inlineFill =
      inlineStyle != null ? inlineStyle.getPropertyValue("fill") : "";

    if (tagName === "text" || tagName === "tspan" || tagName === "textpath") {
      if (keepsCadStyle) continue;
      var caption = isFrame && isFrameCaption(element);
      var textSize = caption ? svgFontSize * FRAME_CAPTION_HEIGHT_MM / EID_TEXT_HEIGHT_MM : svgFontSize;
      if (caption && element.getAttribute("lengthAdjust") === "spacingAndGlyphs") {
        // Clear the width constraint stored by the previous frame style rule.
        element.removeAttribute("textLength");
        element.removeAttribute("lengthAdjust");
      }
      if (!keepsFrameColors) element.setAttribute("fill", "#000000");
      element.setAttribute("font-family", EID_DRAWING_FONT_FAMILY);
      element.setAttribute("font-size", String(textSize));
      element.setAttribute("font-style", "normal");
      element.setAttribute("font-weight", "normal");
      if (inlineStyle != null && element.hasAttribute("style")) {
        if (!keepsFrameColors) inlineStyle.setProperty("fill", "#000000");
        inlineStyle.setProperty("font-family", EID_DRAWING_FONT_FAMILY);
        inlineStyle.setProperty("font-size", textSize + "px");
        inlineStyle.setProperty("font-style", "normal");
        inlineStyle.setProperty("font-weight", "normal");
      }
    } else if (!keepsFrameColors) {
      if (isVisibleSvgPaint(fill) && !isWhiteSvgPaint(fill)) {
        element.setAttribute("fill", "#000000");
      }

      if (isVisibleSvgPaint(inlineFill) && !isWhiteSvgPaint(inlineFill)) {
        inlineStyle.setProperty("fill", "#000000");
      }
    }
  }

  var standardizedSvg = new XMLSerializer().serializeToString(svgRoot);
  var prefix = image.substring(0, comma + 1);

  return mxUtils.setStyle(
    style,
    mxConstants.STYLE_IMAGE,
    prefix + encodeURIComponent(standardizedSvg),
  );
}

function standardizeStyle(graph, model, cell, fontSize, strokeWidth) {
  if (cell == null || (!model.isVertex(cell) && !model.isEdge(cell))) {
    return null;
  }

  var style = model.getStyle(cell) || "";
  style = standardizeEmbeddedSvgStyle(
    style,
    cell,
    fontSize,
    strokeWidth,
  );
  var computedStyle = graph.getCellStyle(cell) || {};

  if (explicitStyleValue(style, "eidTemplateAnchor") === "1") {
    // CAD-aligned text uses the box attachment point, including when rotated.
    // Cancel the renderer's extra inset for current and previously saved cells.
    style = mxUtils.setStyle(style, mxConstants.STYLE_SPACING_TOP, String(-mxText.prototype.baseSpacingTop));
    style = mxUtils.setStyle(style, mxConstants.STYLE_SPACING_BOTTOM, String(-mxText.prototype.baseSpacingBottom));
  }

  var kind = cell.value?.getAttribute?.("esKind");
  var scheduleText = /-schedule-(?:header-\d+|\d+-\d+(?:-tag)?)$/.test(cell.id);
  if (String(computedStyle.html) === "1" &&
      computedStyle.verticalAlign === "top" &&
      (kind === "label" || kind === "frameTemplateLabel" || scheduleText)) {
    // At the standard Arial size the HTML line box starts 3 px above
    // the visible cap height. Schedule symbol tags center the whole line box.
    var authoredSize = explicitStyleValue(style, "eidLabelHeightMm") && Number(computedStyle.fontSize);
    var htmlCapInset = scheduleText && cell.id.endsWith("-tag") ? 0 : 3 * (authoredSize || fontSize) / fontSize;
    style = mxUtils.setStyle(style, mxConstants.STYLE_SPACING_TOP,
      String(-mxText.prototype.baseSpacingTop - htmlCapInset));
  }

  // Only touch stroke colour and width. Dash patterns, arrows, routing and all
  // fill-related properties remain exactly as authored by the drawing logic.
  if (hasVisibleStroke(style, computedStyle)) {
    style = mxUtils.setStyle(style, mxConstants.STYLE_STROKECOLOR, "#000000");
    style = mxUtils.setStyle(
      style,
      mxConstants.STYLE_STROKEWIDTH,
      String(strokeWidth),
    );
  }

  var label = getVisibleLabel(graph, cell);

  if (label.length > 0) {
    if (!explicitStyleValue(style, "eidLabelFont")) {
      style = mxUtils.setStyle(style, mxConstants.STYLE_FONTFAMILY, EID_DRAWING_FONT_FAMILY);
    }
    if (!explicitStyleValue(style, "eidLabelHeightMm")) {
      style = mxUtils.setStyle(style, mxConstants.STYLE_FONTSIZE, String(fontSize));
    }
    style = mxUtils.setStyle(style, mxConstants.STYLE_FONTSTYLE, "0");
    if (explicitStyleValue(style, "eidLabelColor") !== "1") {
      style = mxUtils.setStyle(style, mxConstants.STYLE_FONTCOLOR, "#000000");
    }
  }

  // The cabinet busbar is authored as a narrow filled rectangle rather than
  // a stroked line. Treat that one E&iD colour as linework, without touching
  // ordinary white/coloured component fills.
  if (explicitStyleValue(style, "fillColor") === "#00b7c3") {
    style = mxUtils.setStyle(style, mxConstants.STYLE_FILLCOLOR, "#000000");
  }

  return style;
}

function standardizeModel(graph, fontSize, strokeWidth) {
  var model = graph.getModel();
  var changed = false;
  var key;

  for (key in model.cells) {
    if (!Object.prototype.hasOwnProperty.call(model.cells, key)) {
      continue;
    }

    var cell = model.cells[key];
    var currentStyle = model.getStyle(cell) || "";
    var nextStyle = standardizeStyle(
      graph,
      model,
      cell,
      fontSize,
      strokeWidth,
    );

    if (nextStyle != null && nextStyle !== currentStyle) {
      // This standardizer is deliberately style-only. Direct assignment avoids
      // nesting a second model edit inside an mxEvent.CHANGE notification.
      cell.style = nextStyle;
      changed = true;
    }
  }

  if (changed) {
    graph.refresh();
  }
}

function standardizeDefaultStyles(graph, fontSize, strokeWidth) {
  var defaultVertex = graph.getStylesheet().getDefaultVertexStyle();
  var defaultEdge = graph.getStylesheet().getDefaultEdgeStyle();
  var defaults = [defaultVertex, defaultEdge];
  var i;

  for (i = 0; i < defaults.length; i += 1) {
    defaults[i][mxConstants.STYLE_STROKECOLOR] = "#000000";
    defaults[i][mxConstants.STYLE_STROKEWIDTH] = strokeWidth;
    defaults[i][mxConstants.STYLE_FONTCOLOR] = "#000000";
    defaults[i][mxConstants.STYLE_FONTFAMILY] = EID_DRAWING_FONT_FAMILY;
    defaults[i][mxConstants.STYLE_FONTSIZE] = fontSize;
    defaults[i][mxConstants.STYLE_FONTSTYLE] = 0;
  }
}

function switchSpareTail(graph, source, from) {
  var model = graph.getModel();
  for (var link of model.getOutgoingEdges(source)) {
    var target = model.getTerminal(link, false);
    if (target?.value !== "Spare" || model.getParent(source) !== model.getParent(target) ||
        !graph.isCellVisible(link) || !graph.isCellVisible(target) ||
        model.getGeometry(link)?.points?.length) {
      continue;
    }
    var to = model.getGeometry(target);
    var style = graph.getCellStyle(link);
    if (to == null || Number(style.noEdgeStyle) !== 1 ||
        Number(style.exitX) !== 1 || Math.abs(Number(style.exitY) - 1 / 6) >= 0.00001 ||
        Number(style.entryY) !== 0.5 ||
        Number(style.exitDx || 0) || Number(style.exitDy || 0) ||
        Number(style.entryDx || 0) || Number(style.entryDy || 0)) {
      continue;
    }
    var length = to.x + to.width * Number(style.entryX) - (from.x + from.width);
    if (length > 0 && Math.abs(to.y + to.height / 2 - (from.y + from.height / 6)) < 0.001) {
      return { link, length };
    }
  }
  return null;
}

function cabinetSwitchArtwork(graph, link) {
  var model = graph.getModel();
  var source = model.getTerminal(link, true);
  var target = model.getTerminal(link, false);
  if (target?.value?.getAttribute?.("symbolId") !== "sym-mrvuw8u9-pmm5" ||
      source == null || model.getParent(source) !== model.getParent(target) ||
      model.getGeometry(link)?.points?.length || !graph.isCellVisible(link) ||
      !graph.isCellVisible(source) || !graph.isCellVisible(target)) {
    return null;
  }

  var body = model.getChildren(target).find(
    (cell) => cell.value?.getAttribute?.("esKind") === "body",
  );
  var bodyGeometry = body && model.getGeometry(body);
  var from = model.getGeometry(source);
  var to = model.getGeometry(target);
  var style = graph.getCellStyle(link);
  if (bodyGeometry == null || from == null || to == null ||
      bodyGeometry.x !== 0 || bodyGeometry.y !== 0 ||
      bodyGeometry.offset?.x || bodyGeometry.offset?.y ||
      bodyGeometry.width !== to.width || bodyGeometry.height !== to.height ||
      Number(style.entryX) !== 0 || style.exitPerimeter !== 0 && style.exitPerimeter !== "0" ||
      Number(style.exitDx || 0) || Number(style.exitDy || 0) ||
      Number(style.entryDx || 0) || Number(style.entryDy || 0)) {
    return null;
  }

  var dx = to.x - (from.x + from.width * Number(style.exitX));
  var dy = to.y + to.height / 6 - (from.y + from.height * Number(style.exitY));
  if (!(dx > 0) || !(Math.abs(dy) < 0.001) || to.width <= 0 ||
      !(Math.abs(Number(style.entryY) - 1 / 6) < 0.00001)) {
    return null;
  }

  var prefix = "data:image/svg+xml,";
  var image = rawStyleValue(model.getStyle(body), mxConstants.STYLE_IMAGE);
  if (!image?.startsWith(prefix)) return null;
  var svg;
  try {
    svg = decodeURIComponent(image.slice(prefix.length));
  } catch (_error) {
    return null;
  }
  // The calibrated switch artwork has a 120 × 48 view box and its first
  // horizontal stroke runs from the input port to the cross at x=40.
  if (!svg.includes('viewBox="0 0 120 48"') || !svg.includes('d="M0 8 H40 ')) {
    return null;
  }
  var tail = svg.includes(' M72 8 H120"') ? switchSpareTail(graph, target, to) : null;
  var extension = dx * 120 / to.width;
  var outlet = (tail?.length || 0) * 120 / to.width;
  var width = 120 + extension + outlet;
  var extended = svg
    .replace('width="120"', 'width="' + width + '"')
    .replace('viewBox="0 0 120 48"', 'viewBox="' + -extension + ' 0 ' + width + ' 48"')
    .replace('d="M0 8 H40 ', 'd="M' + -extension + ' 8 H40 ')
    .replace(' M72 8 H120"', ' M72 8 H' + (120 + outlet) + '"');
  return { body, lead: dx, tail, image: prefix + encodeURIComponent(extended) };
}

function alignCabinetSwitchLinks(graph) {
  var renderer = graph.cellRenderer;
  var model = graph.getModel();
  var initializeShape = renderer.initializeShape;
  renderer.initializeShape = function (state) {
    var cell = state.cell;
    var kind = cell.value?.getAttribute?.("esKind");
    var shape = state.shape;
    if (kind === "cabinetSwitchLink") {
      shape.getSvgScreenOffset = function () { return 0; };
      shape.minSvgStrokeWidth = 0.01;
      var paintEdge = shape.paintEdgeShape;
      shape.paintEdgeShape = function (canvas, points) {
        // For the calibrated straight connection the switch image paints the
        // whole conductor in one stroke. The model edge remains connected for
        // editing, routing, snapshots and CAD export.
        if (!cabinetSwitchArtwork(graph, cell)) {
          paintEdge.call(this, canvas, points);
        }
      };
    } else if (model.isEdge(cell) && model.getTerminal(cell, false)?.value === "Spare") {
      shape.getSvgScreenOffset = function () { return 0; };
      shape.minSvgStrokeWidth = 0.01;
      var paintTail = shape.paintEdgeShape;
      shape.paintEdgeShape = function (canvas, points) {
        var source = model.getTerminal(cell, true);
        var link = source && model.getIncomingEdges(source).find(
          (edge) => edge.value?.getAttribute?.("esKind") === "cabinetSwitchLink",
        );
        if (!link || cabinetSwitchArtwork(graph, link)?.tail?.link !== cell) {
          paintTail.call(this, canvas, points);
        }
      };
    } else if (kind === "body" &&
               model.getParent(cell)?.value?.getAttribute?.("symbolId") === "sym-mrvuw8u9-pmm5") {
      var paintBody = shape.paintVertexShape;
      shape.paintVertexShape = function (canvas, x, y, width, height) {
        var terminal = model.getParent(cell);
        var link = model.getEdges(terminal, true, false).find(
          (edge) => edge.value?.getAttribute?.("esKind") === "cabinetSwitchLink",
        );
        var artwork = link && cabinetSwitchArtwork(graph, link);
        if (artwork?.body === cell) {
          canvas.image(x - artwork.lead, y, width + artwork.lead + (artwork.tail?.length || 0), height,
            artwork.image, false, false, false);
        } else {
          paintBody.call(this, canvas, x, y, width, height);
        }
      };
    }
    initializeShape.call(this, state);
  };
}

export function installEidDrawingStandard(ctx) {
  if (String(urlParams.eidStandard || "") !== "1") {
    return false;
  }

  var graph = ctx.graph;
  var model = ctx.model;
  var applying = false;
  var fontSize = EID_TEXT_SIZE_PX;
  var strokeWidth = EID_LINE_WIDTH_PX;

  var gridSize = 2.5 * mxConstants.PIXELS_PER_MM;
  function applyCanvasDefaults() {
    Editor.pageSizeUnit = mxConstants.MILLIMETERS;
    graph.view.setUnit(mxConstants.MILLIMETERS);
    if (graph.getGridSize() !== gridSize) {
      graph.setGridSize(gridSize);
    }
  }

  applyCanvasDefaults();
  // XML loads and page view-state changes can restore a saved grid spacing.
  ctx.ui.editor.addListener("resetGraphView", applyCanvasDefaults);
  graph.addListener("viewStateChanged", applyCanvasDefaults);

  alignCabinetSwitchLinks(graph);
  standardizeDefaultStyles(graph, fontSize, strokeWidth);

  model.addListener(mxEvent.CHANGE, function () {
    if (applying || ctx.shipHostState?.artworkEditing) {
      return;
    }

    applying = true;
    try {
      standardizeModel(graph, fontSize, strokeWidth);
    } finally {
      applying = false;
    }
  });

  standardizeModel(graph, fontSize, strokeWidth);
  return true;
}
