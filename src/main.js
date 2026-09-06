import './styles.css';

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(error => {
    console.warn('PWA Service Worker 註冊失敗：', error);
  });
}

// V3.0.1: keep the initial entry lightweight. Heavy PDF dependencies are
// loaded only when a PDF file/tool actually needs them.
import('../js/app.js').catch(error => {
  console.error('PDF 工作台初始化失敗：', error);
  const panel = document.querySelector('#panel');
  if (panel) {
    panel.innerHTML = '<div class="rounded-xl border border-red-200 bg-red-50 p-5 text-red-700"><b>工作台初始化失敗</b><p class="mt-2 text-sm">核心工具載入失敗，請重新整理頁面。</p><button id="boot-reload" class="mt-3 rounded-lg bg-red-600 px-4 py-2 text-white" type="button">重新整理</button></div>';
    document.querySelector('#boot-reload')?.addEventListener('click', () => location.reload());
  }
});

if (document.readyState === 'loading') {
  window.addEventListener('load', registerServiceWorker, { once: true });
} else {
  registerServiceWorker();
}
