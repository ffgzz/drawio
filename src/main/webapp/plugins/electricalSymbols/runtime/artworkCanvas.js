import { installIncomingMenu } from "../ui/incomingMenu.js";

// Temporarily show the artwork in the existing editor, retaining the original
// model objects so the drawing's undo stack can still refer to those objects.
export function createArtworkCanvas(ctx) {
  const { graph, ui } = ctx;
  const model = graph.getModel();
  const view = graph.getView();
  const undo = ui.editor.undoManager;
  let drawing;
  let removeIncomingMenu;

  function setIncomingSlots(count) {
    removeIncomingMenu?.();
    removeIncomingMenu = Number.isInteger(count) && count >= 0 && ui.toolbar?.container
      ? installIncomingMenu(ui, graph, count)
      : undefined;
  }

  function close() {
    if (!drawing) return;
    setIncomingSlots();
    const saved = drawing;
    graph.stopEditing(true);
    graph.clearSelection();
    view.setCurrentRoot(null);
    graph.setDefaultParent(saved.parent);
    model.setRoot(saved.root);
    view.setCurrentRoot(saved.viewRoot);
    view.scaleAndTranslate(saved.scale, saved.translation.x, saved.translation.y);
    graph.setSelectionCells(saved.selection);
    graph.container.scrollLeft = saved.scrollLeft;
    graph.container.scrollTop = saved.scrollTop;
    ui.editor.setModified(saved.modified);
    undo.history = saved.history;
    undo.indexOfNextAdd = saved.undoIndex;
    undo.fireEvent(new mxEventObject(mxEvent.CLEAR));
    drawing = undefined;
    ctx.shipHostState.artworkEditing = false;
  }

  function open(xml) {
    if (drawing) throw new Error("图元已在画布中打开");
    const doc = mxUtils.parseXml(String(xml || ""));
    if (doc.documentElement?.nodeName !== "mxGraphModel") {
      throw new Error("可编辑图元数据无效");
    }
    const artworkModel = new mxGraphModel();
    new mxCodec(doc).decode(doc.documentElement, artworkModel);
    if (!artworkModel.getChildCount(artworkModel.getRoot())) {
      throw new Error("可编辑图元没有图层");
    }

    graph.stopEditing(false);
    drawing = {
      root: model.getRoot(),
      parent: graph.defaultParent,
      viewRoot: view.currentRoot,
      scale: view.scale,
      translation: view.translate.clone(),
      selection: graph.getSelectionCells(),
      scrollLeft: graph.container.scrollLeft,
      scrollTop: graph.container.scrollTop,
      modified: ui.editor.modified,
      history: undo.history,
      undoIndex: undo.indexOfNextAdd,
    };
    ctx.shipHostState.artworkEditing = true;
    undo.clear();
    try {
      graph.clearSelection();
      view.setCurrentRoot(null);
      graph.setDefaultParent(null);
      model.setRoot(artworkModel.getRoot());
      view.setScale(1);
      ui.resetScrollbars();
      undo.clear();
    } catch (error) {
      close();
      throw error;
    }
  }

  return { open, close, setIncomingSlots };
}
