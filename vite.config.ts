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

const SEO_BLOCK_RE = /<!-- SEO:START -->[\s\S]*?<!-- SEO:END -->/;

function injectSeoBlock(html: string, route: RouteSeo): string {
  const replacement = `<!-- SEO:START -->\n${renderSeoHead(route)}\n    <!-- SEO:END -->`;
  if (!SEO_BLOCK_RE.test(html)) {
    throw new Error(
      'Missing <!-- SEO:START --> ... <!-- SEO:END --> block in index.html',
    );
  }
  const result = html.replace(SEO_BLOCK_RE, replacement);
  if (
    !result.includes('<div id="root"></div>') ||
    !/<script[^>]+type="module"[^>]*>/i.test(result)
  ) {
    throw new Error(
      `SEO injection corrupted critical HTML markers for route "${route.path}"`,
    );
  }
  return result;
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
  build: {
    target: 'es2020',
    minify: true,
    cssMinify: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
              priority: 30,
            },
            {
              name: 'jspdf',
              test: /[\\/]node_modules[\\/](jspdf|html2canvas|dompurify|fflate|canvg)[\\/]/,
              priority: 25,
            },
            {
              name: 'qrcode',
              test: /[\\/]node_modules[\\/]qrcode[\\/]/,
              priority: 25,
            },
            {
              name: 'cambodia-gazetteer',
              test: /[\\/]node_modules[\\/]@sothikhorn[\\/]cambodia-gazetteer[\\/]/,
              priority: 25,
            },
            {
              name: 'lucide',
              test: /[\\/]node_modules[\\/]lucide-react[\\/]/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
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
