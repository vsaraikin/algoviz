// GitHub Pages serves files, not routes. Give every algorithm its own index.html,
// so a shared link opens with status 200, and keep 404.html for anything else.
import { copyFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const features = 'src/features';
const slugs = readdirSync(features, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .flatMap((d) => {
    try {
      const text = readFileSync(join(features, d.name, 'entries.ts'), 'utf8');
      return [...text.matchAll(/slug:\s*'([a-z0-9-]+)'/g)].map((m) => m[1]);
    } catch {
      return [];
    }
  });

for (const slug of slugs) {
  mkdirSync(join('dist/algorithm', slug), { recursive: true });
  copyFileSync('dist/index.html', join('dist/algorithm', slug, 'index.html'));
}
copyFileSync('dist/index.html', 'dist/404.html');
console.log(`pages: ${slugs.length} routes`);
