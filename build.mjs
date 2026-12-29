import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'fs';
const out = await build({ entryPoints: ['src/App.jsx'], bundle: true, minify: true, write: false, jsx: 'automatic', format: 'iife',
  nodePaths: (process.env.NODE_PATH || '').split(':').filter(Boolean), define: { 'process.env.NODE_ENV': '"production"' } });
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = readFileSync('src/style.css', 'utf8');
writeFileSync('index.html', `<!DOCTYPE html>\n<html lang="hi-Latn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TDM Inventory</title><style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>\n`);
