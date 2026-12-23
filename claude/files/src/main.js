import './styles.css';

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(error => {
    console.warn('PWA Service Worker 註冊失敗：', error);
  });
}

// Keep the initial entry lightweight: the PDF engines load only when a file is opened.
import('../js/app.js').catch(error => {
  console.error('PDF 工作台初始化失敗：', error);
  const app = document.querySelector('#app');
  if (app) {
    app.innerHTML = '<div class="boot-error" role="alert"><b>工作台載入失敗</b><p>可能是網路中斷或網站剛更新。請重新整理頁面再試一次。</p><button id="boot-reload" class="btn btn-primary" type="button">重新整理</button></div>';
    document.querySelector('#boot-reload')?.addEventListener('click', () => location.reload());
  }
});

if (document.readyState === 'loading') {
  window.addEventListener('load', registerServiceWorker, { once: true });
} else {
  registerServiceWorker();
}
