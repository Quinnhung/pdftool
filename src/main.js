import './styles.css';

// V3.0.1: keep the initial entry lightweight. Heavy PDF dependencies are
// loaded only when the existing application actually needs them.
const enginePromise = import('./pdf-engine.js').then(({ loadPdfEngine }) => loadPdfEngine());
const utilityPromise = import('./utility-vendor.js');

window.pdfEngineReady = () => enginePromise;
window.pdfUtilitiesReady = () => utilityPromise;

import('../js/app.js').catch(error => {
  console.error('PDF 工作台初始化失敗：', error);
  const panel = document.querySelector('#panel');
  if (panel) {
    panel.innerHTML = '<div class="rounded-xl border border-red-200 bg-red-50 p-5 text-red-700"><b>工作台初始化失敗</b><p class="mt-2 text-sm">核心工具載入失敗，請重新整理頁面。</p><button id="boot-reload" class="mt-3 rounded-lg bg-red-600 px-4 py-2 text-white" type="button">重新整理</button></div>';
    document.querySelector('#boot-reload')?.addEventListener('click', () => location.reload());
  }
});
