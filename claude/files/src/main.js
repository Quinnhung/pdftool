import './styles.css';
import { startOver } from './start-over.js';

// Keep the initial entry lightweight: the PDF engines load after the home screen, or when a file is opened.
// Storing the site on this computer is up to js/update.js, once the program runs.
import('../js/app.js').catch(error => {
  console.error('PDF 工作台初始化失敗：', error);
  const app = document.querySelector('#app');
  if (app) {
    app.innerHTML = '<div class="boot-error" role="alert"><b>工作台載入失敗</b><p>可能是網路中斷，或存在這台裝置上的程式不完整。請確認有網路，再重新載入。</p><button id="boot-reload" class="btn btn-primary" type="button">重新載入</button></div>';
    document.querySelector('#boot-reload')?.addEventListener('click', startOver);
  }
});
