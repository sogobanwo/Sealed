// Bundles the web app with esbuild into apps/web/dist. `--serve` runs a dev server with live rebuilds.
import { build, context } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const dist = join(here, 'dist');
const serve = process.argv.includes('--serve');
const watch = process.argv.includes('--watch');
const require = createRequire(import.meta.url);

function resolveDep(name) {
  // Normal installs resolve from node_modules; SEALED_NODE_PATH lets offline sandboxes point elsewhere.
  try { return dirname(require.resolve(`${name}/package.json`)); }
  catch { return join(process.env.SEALED_NODE_PATH ?? '', name); }
}

const options = {
  entryPoints: [join(here, 'src/main.tsx')],
  bundle: true,
  outfile: join(dist, 'app.js'),
  format: 'esm',
  target: ['es2022', 'chrome100', 'safari15'],
  jsx: 'automatic',
  minify: !serve,
  sourcemap: serve ? 'inline' : 'linked',
  define: { 'process.env.NODE_ENV': JSON.stringify(serve ? 'development' : 'production') },
  alias: {
    '@sealed/core': join(root, 'packages/core/src/index.ts'),
    '@sealed/chain': join(root, 'packages/chain/src/index.ts'),
    '@sealed/qr': join(root, 'packages/qr/src/index.ts'),
    react: resolveDep('react'),
    'react-dom': resolveDep('react-dom'),
  },
  logLevel: 'info',
};

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(join(here, 'public'), dist, { recursive: true });
writeFileSync(join(dist, 'index.html'), readFileSync(join(here, 'index.html'), 'utf8'));

if (watch) {
  const ctx = await context({ ...options, minify: false, sourcemap: 'inline' });
  await ctx.watch();
  console.log('  Sealed web: watching for changes…');
} else if (serve) {
  const ctx = await context(options);
  await ctx.watch();
  const port = Number(process.env.PORT ?? 5173);
  const { host } = await ctx.serve({ servedir: dist, port });
  console.log(`\n  Sealed web (dev) → http://${host === '0.0.0.0' ? 'localhost' : host}:${port}\n`);
} else {
  await build(options);
}
