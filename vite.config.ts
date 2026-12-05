import fs from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import {
  ROUTE_SEO,
  renderRobotsTxt,
  renderSeoHead,
  type RouteSeo,
} from './src/utils/seoConfig.ts';

const SEO_BLOCK_RE = /<title>[\s\S]*?<\/script>/;

function injectSeoBlock(html: string, route: RouteSeo): string {
  const replacement = renderSeoHead(route);
  if (!SEO_BLOCK_RE.test(html)) {
    throw new Error(
      'Missing SEO metadata block in index.html',
    );
  }
  return html.replace(SEO_BLOCK_RE, replacement);
}

function kovaSeoPlugin(): Plugin {
  let outDir = 'dist';

  return {
    name: 'kova-static-seo',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    transformIndexHtml(html) {
      return injectSeoBlock(html, ROUTE_SEO[0]);
    },
    closeBundle() {
      const indexHtmlPath = path.join(outDir, 'index.html');
      if (!fs.existsSync(indexHtmlPath)) return;

      const baseHtml = fs.readFileSync(indexHtmlPath, 'utf8');

      for (const route of ROUTE_SEO) {
        if (route.path === '/') continue;
        const routeDir = path.join(outDir, route.path.replace(/^\/+/, ''));
        fs.mkdirSync(routeDir, { recursive: true });
        fs.writeFileSync(
          path.join(routeDir, 'index.html'),
          injectSeoBlock(baseHtml, route),
          'utf8',
        );
      }

      fs.writeFileSync(
        path.join(outDir, 'robots.txt'),
        renderRobotsTxt(),
        'utf8',
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), kovaSeoPlugin()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      '/sitemap.xml': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
});
