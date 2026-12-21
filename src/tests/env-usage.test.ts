import { expect, it } from 'vitest';

const sources = import.meta.glob(['../**/*.{ts,vue,astro}', '!../**/*.test.ts'], {
  query: '?raw', import: 'default', eager: true,
}) as Record<string, string>;

// Astro copies import.meta.env values into the build, and using the whole object copies
// all of them. Secrets must be read from process.env.
it('reads only public values from import.meta.env', () => {
  const unsafe = Object.entries(sources).flatMap(([file, code]) =>
    [...code.matchAll(/import\.meta\.env(?!\.(?:PUBLIC_\w+|DEV|PROD)\b).{0,20}/g)].map((m) => `${file}: ${m[0]}`)
  );
  expect(Object.keys(sources).length).toBeGreaterThan(20);
  expect(unsafe).toEqual([]);
});
