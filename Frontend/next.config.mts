import { join } from 'node:path';
import type { NextConfig } from 'next';

const project = join(import.meta.dirname, '..');

const config: NextConfig = {
  // The backend lives next door, so both the bundler and Vercel's file tracing start one folder up.
  turbopack: { root: project },
  outputFileTracingRoot: project,
  transpilePackages: ['@make-a-wish/backend'],
  // Native and WebAssembly parts stay as ordinary files.
  serverExternalPackages: ['@resvg/resvg-js', 'harfbuzzjs', '@electric-sql/pglite', 'pg', 'nodemailer'],
  outputFileTracingIncludes: {
    '/api/**': ['../Backend/assets/fonts/*.ttf', '../Backend/node_modules/harfbuzzjs/dist/harfbuzz.wasm'],
  },
  outputFileTracingExcludes: {
    // Nothing private belongs on the hosted site. (Leave PGlite in: without it a link in the bundle breaks.)
    '/**': ['../**/.env*', '../.fly/**', '../.tools/**', '../**/.data/**', '../**/.npm-cache/**'],
  },
  // Used by scripts/hosted-check.ts to prove the traced files are enough on their own.
  output: process.env.MAW_STANDALONE ? 'standalone' : undefined,
  distDir: process.env.MAW_STANDALONE ? '.next/hosted' : '.next',
  poweredByHeader: false,
  devIndicators: false,
};
export default config;
