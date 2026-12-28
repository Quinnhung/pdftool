import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import { writeSiteFiles } from './scripts/site-files.mjs';

// The version is written in one place: package.json. See doc/HANDOVER.md for what else changes with it.
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));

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

// The service worker stores the whole site, so it needs the list of files of the finished build.
function storedSite() {
  let config;
  return {
    name: 'stored-site',
    apply: 'build',
    configResolved(resolved) { config = resolved; },
    closeBundle: {
      order: 'post',
      handler() { writeSiteFiles(path.resolve(config.root, config.build.outDir), JSON.parse(config.define.__APP_VERSION__)); }
    }
  };
}

// Not "assets" as before V4.10.3: browsers may still have wrong copies of files at those addresses.
const ASSETS = 'assets/v2';

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(`V${version}`) },
  plugins: [pdfjsAssets(), storedSite()],
  build: {
    target: 'es2020',
    assetsDir: ASSETS,
    sourcemap: false,
    manifest: true,
    assetsInlineLimit: 4096,
    rollupOptions: {
      input: { main: path.resolve('index.html'), guide: path.resolve('guide/index.html'), testPlan: path.resolve('test-plan.html') },
      output: {
        // The host may hold back what is not a usual type of file, and .mjs (the worker of pdf.js) is not one.
        assetFileNames: ({ names }) => `${ASSETS}/[name]-[hash]${names.some(name => name.endsWith('.mjs')) ? '.js' : '[extname]'}`,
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
