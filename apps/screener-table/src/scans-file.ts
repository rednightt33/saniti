/* Pattern Scan's newest scans on the disk, beside the table (patterns.ts), so a restart has them. */
import fs from 'node:fs';
import path from 'node:path';
import type { Scans } from './patterns.ts';

const fileOf = (dir: string) => path.join(dir, 'patterns.json');
export function loadScans(dir: string): Scans { try { return JSON.parse(fs.readFileSync(fileOf(dir), 'utf8')) } catch { return {} } }
export function saveScans(dir: string, s: Scans): void { const f = fileOf(dir); fs.writeFileSync(`${f}.tmp`, JSON.stringify(s)); fs.renameSync(`${f}.tmp`, f) }
