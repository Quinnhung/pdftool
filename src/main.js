import './styles.css';
import { loadAgain, loadFailed } from './start-over.js';

// The first time it goes wrong, the program is loaded again without asking. If that does not help, it says so.
function firstTime() {
  try {
    const before = sessionStorage.getItem('qpdf-again');
    sessionStorage.setItem('qpdf-again', '1');
    return !before && !import.meta.env.DEV;
  } catch { return false; }
}

// Keep the initial entry lightweight: the PDF engines load after the home screen, or when a file is opened.
// Storing the site on this computer is up to js/update.js, once the program runs.
import('../js/app.js').then(() => {
  try { sessionStorage.removeItem('qpdf-again'); } catch { /* not allowed here */ }
}, error => {
  console.error('PDF 工作台初始化失敗：', error);
  (firstTime() ? loadAgain : loadFailed)(document.querySelector('#app'));
});
