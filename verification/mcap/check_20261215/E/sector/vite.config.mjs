import { mergeConfig } from '/home/user/saniti/apps/edge-bff/sector/node_modules/vite/dist/node/index.js';
import base from '/home/user/saniti/apps/edge-bff/sector/vite.config.ts';
const here = '/home/user/saniti/verification/mcap/check_20261215/E/sector';
export default env => mergeConfig(base({ ...env, mode: 'fixture' }), {
  root: '/home/user/saniti/apps/edge-bff/sector',
  resolve: { alias: [{ find: /^\/tests\/fixture\/main\.ts$/, replacement: `${here}/main.ts` }] },
  build: { outDir: `${here}/dist`, emptyOutDir: true },
  server: { fs: { strict: false } },
});
