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

await import('../js/app.js');
