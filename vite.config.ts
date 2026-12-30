import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

const RAW_MIME: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.vcf': 'text/vcard; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

function staticSitePlugin(): Plugin {
  const htmlFiles = ['index.html', 'en/index.html', 'lt/index.html'];
  const staticFiles = ['CNAME', 'sw.js', 'manifest.json'];
  const staticDirs = ['assets'];

  return {
    name: 'dp-link-static-site',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
          return next();
        }
        const cleanPath = req.url.split('?')[0];
        if (
          cleanPath === '/sw.js' ||
          cleanPath === '/manifest.json' ||
          cleanPath.startsWith('/assets/')
        ) {
          const fullPath = path.resolve(__dirname, `.${cleanPath}`);
          if (
            fullPath.startsWith(__dirname + path.sep) &&
            fs.existsSync(fullPath) &&
            fs.statSync(fullPath).isFile()
          ) {
            const ext = path.extname(fullPath).toLowerCase();
            if (RAW_MIME[ext]) {
              res.setHeader('Content-Type', RAW_MIME[ext]);
            }
            if (cleanPath.endsWith('.vcf')) {
              res.setHeader('Content-Disposition', 'inline; filename="Dominik_Suskevic.vcf"');
            }
            res.statusCode = 200;
            fs.createReadStream(fullPath).pipe(res);
            return;
          }
        }
        next();
      });
    },
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist');
      fs.rmSync(path.resolve(outDir, 'assets'), { recursive: true, force: true });

      for (const file of [...htmlFiles, ...staticFiles]) {
        const src = path.resolve(__dirname, file);
        const dest = path.resolve(outDir, file);
        if (fs.existsSync(src)) {
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.copyFileSync(src, dest);
        }
      }
      for (const dir of staticDirs) {
        const src = path.resolve(__dirname, dir);
        const dest = path.resolve(outDir, dir);
        if (fs.existsSync(src)) {
          fs.cpSync(src, dest, { recursive: true });
        }
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [staticSitePlugin()],
    build: {
      emptyOutDir: true,
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          en: path.resolve(__dirname, 'en/index.html'),
          lt: path.resolve(__dirname, 'lt/index.html'),
        },
        external: ['/assets/styles.css', '/assets/main.js'],
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
