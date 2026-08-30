import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.js';
import * as PDFLib from 'pdf-lib';
import JSZip from 'jszip';
import Sortable from 'sortablejs';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url';
import './styles.css';

// Compatibility bridge: existing feature modules continue to use their stable
// browser-global contracts during the gradual V3 migration.
window.pdfjsLib = pdfjsLib;
window.PDFLib = PDFLib;
window.JSZip = JSZip;
window.Sortable = Sortable;
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

// Keep the V3 entry compatible with the Cloudflare Pages/Vite production build.
// The feature application remains dynamically imported so existing tools can
// continue their gradual migration without forcing top-level await into the bundle.
import('../js/app.js').catch(error => {
  console.error('PDF 工作台初始化失敗：', error);
  const panel = document.querySelector('#panel');
  if (panel) {
    panel.innerHTML = '<div class="rounded-xl border border-red-200 bg-red-50 p-5 text-red-700"><b>工作台初始化失敗</b><p class="mt-2 text-sm">核心工具載入失敗，請重新整理頁面。</p><button id="boot-reload" class="mt-3 rounded-lg bg-red-600 px-4 py-2 text-white" type="button">重新整理</button></div>';
    document.querySelector('#boot-reload')?.addEventListener('click', () => location.reload());
  }
});
