/**
 * 电气图元纯规则子模块。
 * 负责 root/body/label 的样式和值元数据拼装，不直接操作 graph/model。
 */
import { labelTypographyStyle } from "./drawingTypography.js";
import { getApp } from "../core/appRuntime.js";
import { specDomainApi } from "./spec.js";
import { trim } from "../utils/base.js";

function buildSymbolCoreDeps() {
  var app = getApp();

  return {
    toStyleImageUri: specDomainApi.toStyleImageUri,
    ROOT_TYPE: app.ctx.constants.ROOT_TYPE,
    trim,
    serializePortLayout: specDomainApi.serializePortLayout,
    normalizeLabels: specDomainApi.normalizeLabels,
  };
}

function getSymbolCoreDeps() {
  return buildSymbolCoreDeps();
}

function makeRootStyle() {
  return (
    "fillColor=none;strokeColor=none;html=1;whiteSpace=wrap;" +
    "connectable=1;container=1;collapsible=0;foldable=0;recursiveResize=1;rotatable=0;resizable=1;"
  );
}

function makeBodyStyle(spec) {
  var deps = getSymbolCoreDeps();
  return (
    "shape=image;image=" +
    deps.toStyleImageUri(spec) +
    ";imageAspect=0;aspect=fixed;html=1;strokeColor=none;fillColor=none;" +
    "part=1;connectable=0;editable=0;movable=0;resizable=0;rotatable=0;" +
    "cloneable=0;deletable=0;pointerEvents=0;"
  );
}

function makeLabelStyle(label) {
  var spacing = label.pointAnchored || label.align == "left" ? 0 : 2;
  var topAligned = label.verticalAlign === "top";
  return (
    "text;part=1;html=1;whiteSpace=" + (label.pointAnchored || topAligned ? "nowrap" : "wrap") + ";overflow=visible;" +
    "strokeColor=none;strokeWidth=0;fillColor=none;" +
    "align=" +
    label.align +
    ";verticalAlign=" + (topAligned ? "top" : label.verticalAlign === "bottom" ? "bottom" : "middle") + ";spacing=" +
    spacing +
    ";" + labelTypographyStyle(label) +
    (label.rotation ? "rotation=" + label.rotation + ";" : "") +
    "rotatable=0;connectable=0;"
  );
}

function applyValueMetadata(node, spec, layout) {
  var deps = getSymbolCoreDeps();
  node.setAttribute("pluginType", deps.ROOT_TYPE);
  node.setAttribute("symbolId", spec.symbolId);
  node.setAttribute("instanceId", deps.trim(spec.instanceId));
  node.setAttribute("title", spec.title);
  node.setAttribute("label", "");
  node.setAttribute("deviceName", spec.device.name);
  node.setAttribute("deviceCode", spec.device.code);
  node.setAttribute("devicePower", spec.device.power);
  node.setAttribute("mode", spec.device.mode);
  node.setAttribute("variantField", deps.trim(spec.variantField || "mode"));
  node.setAttribute("paramsJson", JSON.stringify(spec.device.params || {}));
  node.setAttribute("portsJson", deps.serializePortLayout(layout));
  node.setAttribute("portLayout", deps.serializePortLayout(layout));
  node.setAttribute("labelsJson", JSON.stringify(deps.normalizeLabels(spec.labels)));
  node.setAttribute("schemaJson", JSON.stringify(spec.schema || {}));
  node.setAttribute("dataJson", JSON.stringify(spec.data || {}));
  node.setAttribute("symbolPayload", JSON.stringify(spec));
  return node;
}

export var symbolCoreApi = {
  applyValueMetadata,
  makeBodyStyle,
  makeLabelStyle,
  makeRootStyle,
};
