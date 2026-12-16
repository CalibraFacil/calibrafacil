import { defineConfig } from 'vitest/config'
import tanstackRouter from '@tanstack/router-plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { lingui } from '@lingui/vite-plugin'
import viteTsConfigPaths from 'vite-tsconfig-paths'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'node:path'
import fs from 'node:fs'

const keyPath = path.resolve(__dirname, './certs/localhost+1-key.pem')
const certPath = path.resolve(__dirname, './certs/localhost+1.pem')
const useHttpsInDev = process.env.VITE_DEV_HTTPS === 'true'
const httpsConfig =
  useHttpsInDev && fs.existsSync(keyPath) && fs.existsSync(certPath)
    ? { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) }
    : undefined

export default defineConfig({
  test: {
    globalSetup: ['./vitest.global-setup.js'],
    setupFiles: ['./vitest.setup.js'],
    testTimeout: 15_000,
  },
  server: {
    host: true,
    port: Number(process.env.WEB_DEV_PORT ?? 5173),
    allowedHosts: (process.env.VITE_DEV_ALLOWED_HOSTS ?? '')
      .split(',')
      .map((host) => host.trim())
      .filter(Boolean),
    https: httpsConfig,
    proxy: {
      '/api': {
        target: process.env.DEV_API_ORIGIN ?? 'http://localhost:3000',
        secure: false,
      },
    },
  },
  optimizeDeps: {
    exclude: ['better-auth'],
  },
  plugins: [
    viteTsConfigPaths({
      projects: ['./tsconfig.json'],
    }),
    tailwindcss(),
    tanstackRouter({
      autoCodeSplitting: true,
      codeSplittingOptions: {
        defaultBehavior: [
          ['loader', 'component'],
          ['errorComponent'],
          ['notFoundComponent'],
        ],
      },
    }),
    viteReact(),
    lingui({
      macroTransform: true,
      configPath: path.resolve(__dirname, '../../lingui.config.ts'),
    }),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: {
        id: '/',
        lang: 'pt-BR',
        name: 'CalibraFácil | Software para Laboratórios de Calibração',
        short_name: 'CalibraFácil',
        description:
          'Gestão de calibração, cálculo de incerteza conforme GUM e emissão automática de certificados para laboratórios alinhados à ISO/IEC 17025.',
        start_url: '/dashboard',
        display: 'standalone',
        theme_color: '#4f46e5',
        background_color: '#ffffff',
        icons: [
          {
            src: 'logo-mark-light.svg',
            type: 'image/svg+xml',
            sizes: 'any',
            purpose: 'any',
          },
          {
            src: 'logo192.png',
            type: 'image/png',
            sizes: '192x192',
          },
          {
            src: 'logo512.png',
            type: 'image/png',
            sizes: '512x512',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,svg,png,woff,woff2}'],
        globIgnores: ['runtime-env.js'],
        navigateFallbackDenylist: [/^\/api\//],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-ui-utils',
              test: /\/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?(?:clsx|tailwind-merge|class-variance-authority)\//,
              priority: 60,
            },
            {
              name: 'vendor-react',
              test: /\/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?(?:react|react-dom|scheduler)\/(?!server|cjs\/react-dom-server)/,
              priority: 50,
            },
            {
              name: 'vendor-tanstack',
              test: /\/@tanstack\/(?!react-table|table-core|react-virtual|virtual-core)/,
              priority: 40,
            },
            {
              name: 'vendor-table',
              test: /\/@tanstack\/(?:react-table|table-core)\//,
              priority: 40,
            },
            { name: 'vendor-motion', test: /\/motion\//, priority: 40 },
            {
              name: 'vendor-math-engine',
              test: /\/@calibra-facil\/math-engine\//,
              priority: 40,
            },
            {
              name: 'vendor-charts',
              test: /\/recharts\/|\/d3-/,
              includeDependenciesRecursively: false,
              priority: 30,
            },
          ],
        },
      },
    },
  },
})
