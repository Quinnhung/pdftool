let zipPromise;
let sortablePromise;

export function loadJSZip() {
  return (zipPromise ??= import('jszip').then((module) => {
    const JSZip = module.default ?? module;
    window.JSZip = JSZip;
    return JSZip;
  }));
}

export function loadSortable() {
  return (sortablePromise ??= import('sortablejs').then((module) => {
    const Sortable = module.default ?? module;
    window.Sortable = Sortable;
    return Sortable;
  }));
}
