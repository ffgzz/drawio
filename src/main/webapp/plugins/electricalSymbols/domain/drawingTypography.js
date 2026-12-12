/** EID drawing typography, shared by every drawing and template. */
export var EID_DRAWING_FONT_FAMILY = "Arial";

// CAD measures the capital height, whereas Draw.io sizes the font's em box.
export var EID_CAP_HEIGHT_RATIO = 0.716;
export var EID_PX_PER_MM = 4;
export var EID_TEXT_HEIGHT_MM = 2.5;
export var EID_LINE_WIDTH_MM = 0.25;

export var EID_TEXT_SIZE_PX =
  Math.round((EID_TEXT_HEIGHT_MM / EID_CAP_HEIGHT_RATIO) * EID_PX_PER_MM * 100) / 100;
export var EID_LINE_WIDTH_PX = EID_LINE_WIDTH_MM * EID_PX_PER_MM;

export function labelTypography(label) {
  const family = typeof label?.fontFamily === "string" ? label.fontFamily.trim() : "";
  const height = label?.textHeightMm;
  const color = typeof label?.fontColor === "string" ? label.fontColor.trim().toUpperCase() : "";
  return {
    ...(/^[a-zA-Z][a-zA-Z ,]{0,99}$/.test(family) ? { fontFamily: family } : {}),
    ...(typeof height === "number" && Number.isFinite(height) && height > 0 ? { textHeightMm: height } : {}),
    ...(/^#[0-9A-F]{6}$/.test(color) ? { fontColor: color } : {}),
  };
}

export function labelTypographyStyle(label) {
  const { fontFamily, textHeightMm, fontColor } = labelTypography(label);
  const size = textHeightMm === undefined ? EID_TEXT_SIZE_PX : textHeightMm * EID_PX_PER_MM / EID_CAP_HEIGHT_RATIO;
  return "fontFamily=" + (fontFamily || EID_DRAWING_FONT_FAMILY) + ";fontStyle=0;fontSize=" + size + ";" +
    (fontFamily ? "eidLabelFont=" + fontFamily.split(",")[0] + ";" : "") +
    (textHeightMm === undefined ? "" : "eidLabelHeightMm=" + textHeightMm + ";") +
    (fontColor ? "fontColor=" + fontColor + ";eidLabelColor=1;" : "");
}
