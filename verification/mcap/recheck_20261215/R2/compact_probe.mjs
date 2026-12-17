const dir = process.argv[2];
const { compact, xfmt, nf, rpB } = await import(dir + '/src/format.ts');
const vals = [999.4e6, 999.5e6, 999.6e6, 999.95e6, 999.999e6, 9.994e9, 9.995e9, 9.996e9, 99.94e9, 99.95e9, 99.996e9, 99.999e9, 999.4e9, 999.5e9, 999.6e9, 999.99e9, 9.994e12, 9.995e12, 9.996e12, 99.95e12, 99.996e12, 199.9999999e12, 999.5e12, 999.6e12, 1e12, 1e9, 1e6, 9999, 10000, 9999.6, 99.996, 99.5, 0.999, 5e8, 1.005e12, 1.004999e12,-999.6e9,-9.996e12, 12345e9, 0, 0.0005e12];
for (const v of vals) console.log(String(v).padEnd(16), 'compact', compact(v).padEnd(10), 'xfmt', xfmt(v).padEnd(12), 'rpB', rpB(v));
