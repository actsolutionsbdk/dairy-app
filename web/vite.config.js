import fs from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import legacy from '@vitejs/plugin-legacy';

// `vite build --mode android` makes the version that goes inside the APK. It is translated for the
// old browsers in low-cost phones (Chrome/WebView 60 and up). The website build is not affected.
const androidEntry = {
  name: 'android-entry',
  transformIndexHtml: { order: 'pre', handler: (html) => html.replace('/src/main.jsx', '/src/main-android.jsx') },
  generateBundle() { // shown when the phone's WebView is too old
    this.emitFile({ type: 'asset', fileName: 'update-webview.html', source: fs.readFileSync('android-extra/update-webview.html') });
  },
};

// Before Chrome 66 the space between grid boxes was called grid-gap.
const oldGridGap = {
  postcssPlugin: 'old-grid-gap',
  Declaration(d) { if (d.prop === 'gap' && d.prev()?.prop !== 'grid-gap') d.cloneBefore({ prop: 'grid-gap' }); },
};

export default defineConfig(({ mode }) => {
  const android = mode === 'android';
  return {
    plugins: [
      react(),
      ...(android ? [androidEntry, legacy({ targets: ['chrome >= 60'], renderModernChunks: false })] : []),
    ],
    css: android ? { postcss: { plugins: [oldGridGap] } } : {},
    base: './',
    server: { proxy: { '/api': 'http://localhost:8080' } },
  };
});
