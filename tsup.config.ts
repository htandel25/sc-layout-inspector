import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  // Don't bundle these — use the host app's versions.
  external: ['react', 'react-dom', '@sitecore-content-sdk/nextjs'],
  // Preserve the client-component directive in the build output.
  banner: { js: '"use client";' },
});
