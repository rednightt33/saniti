/* EXEC-TERMINAL-ALERTS A8 (plain JS: node types are not in the page tsconfig): the production bundle (dist/, `npm run
   build`) reads only edge-bff's alert routes and the Terminal's logos, and carries no bucket address. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('../dist/assets/', import.meta.url);
describe.skipIf(!existsSync(dir))('the production bundle', () => {
  it('reads the alert routes and the logos only', () => {
    for (const f of readdirSync(dir).filter(n => n.endsWith('.js'))) {
      const js = readFileSync(new URL(f, dir), 'utf8');
      expect(js).not.toMatch(/storageapi\.dev|X-Amz-/);
      expect(js).toContain('/api/v1/alerts');
      expect(js).toContain('/api/terminal/v1/logo/');
    }
  });
});
