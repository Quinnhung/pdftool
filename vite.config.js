import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

// pdf.js 6 loads these at run time: wasm image decoders (JPEG 2000 / JBIG2 in scanned PDFs),
// colour profiles, CJK CMaps and the standard fonts. They are served from ./pdfjs/<dir>/.
// QuickJS (PDF form scripting) is not used and is left out.
const PDFJS_ROOT = path.resolve('node_modules/pdfjs-dist');
const PDFJS_ASSETS = ['cmaps', 'standard_fonts', 'wasm', 'iccs'];
const skip = name => /^quickjs/.test(name);

function pdfjsAssets() {
  return {
    name: 'pdfjs-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const match = /^\/pdfjs\/([a-z_]+)\/([^/?#]+)/.exec(req.url || '');
        if (!match || !PDFJS_ASSETS.includes(match[1]) || skip(match[2])) return next();
        const file = path.join(PDFJS_ROOT, match[1], path.basename(decodeURIComponent(match[2])));
        if (!fs.existsSync(file)) return next();
        if (file.endsWith('.wasm')) res.setHeader('Content-Type', 'application/wasm');
        else if (file.endsWith('.js')) res.setHeader('Content-Type', 'text/javascript');
        fs.createReadStream(file).pipe(res);
      });
    },
    generateBundle() {
      for (const dir of PDFJS_ASSETS) {
        for (const name of fs.readdirSync(path.join(PDFJS_ROOT, dir))) {
          if (skip(name)) continue;
          this.emitFile({ type: 'asset', fileName: `pdfjs/${dir}/${name}`, source: fs.readFileSync(path.join(PDFJS_ROOT, dir, name)) });
        }
      }
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [pdfjsAssets()],
  build: {
    target: 'es2020',
    sourcemap: false,
    manifest: true,
    assetsInlineLimit: 4096,
    rollupOptions: {
      input: { main: path.resolve('index.html'), testPlan: path.resolve('test-plan.html') },
      output: {
        manualChunks: {
          'pdf-engine': ['pdfjs-dist', 'pdf-lib'],
          'utility-vendor': ['jszip', 'sortablejs']
        }
      }
    }
  },
  server: {
    port: 5173,
    strictPort: true
  }
});
