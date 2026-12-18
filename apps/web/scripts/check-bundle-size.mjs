import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

import {
  evaluateInitialGraph,
  readBundleMetricsFromDist,
} from './bundle-metrics.mjs'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(scriptDir, '..')
const distDir = path.join(appDir, 'dist')

const jsBudget = Number(process.env.WEB_BUNDLE_BUDGET_JS ?? 197_000)
const cssBudget = Number(process.env.WEB_BUNDLE_BUDGET_CSS ?? 307_000)
const jsChunkBudget = Number(process.env.WEB_BUNDLE_BUDGET_JS_CHUNK ?? 850_000)
const appChunkBudget = Number(
  process.env.WEB_BUNDLE_BUDGET_APP_CHUNK ?? 180_000,
)
const failAppChunkBudget = process.env.WEB_BUNDLE_FAIL_APP_CHUNKS === 'true'
const initialJsBudget = Number(
  process.env.WEB_BUNDLE_BUDGET_INITIAL_JS ?? 700_000,
)
const initialJsGzipBudget = Number(
  process.env.WEB_BUNDLE_BUDGET_INITIAL_JS_GZIP ?? 212_000,
)
const forbiddenInitialChunks = ['vendor-charts', 'vendor-table']
const forbiddenInitialModules = [
  { name: 'react-dom/server', marker: 'renderToReadableStream' },
  { name: '@tanstack/table-core', marker: 'debugHeaders' },
  { name: 'zod', marker: '$ZodObject' },
  { name: 'motion layout projection', marker: 'layoutRoot' },
  { name: 'math engine module loader', marker: 'calibra_math_engine' },
  {
    name: 'method-definition evaluation',
    marker: 'ROW_FORMULA_TABLE_INPUT_MISSING',
  },
]

function fail(message) {
  console.error(`\n[bundle-budget] ${message}`)
  process.exit(1)
}

function toKb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KiB`
}

let metrics
try {
  metrics = readBundleMetricsFromDist(distDir)
} catch (error) {
  fail(
    `${error instanceof Error ? error.message : 'Could not read bundle metrics.'} Run \`pnpm --filter @calibra-facil/web build\` first.`,
  )
}

const { jsBytes, cssBytes, jsChunks, appChunks } = metrics

const initialGraph = evaluateInitialGraph(metrics, {
  jsBudget: initialJsBudget,
  jsGzipBudget: initialJsGzipBudget,
  forbiddenChunks: forbiddenInitialChunks,
  forbiddenModules: forbiddenInitialModules,
})

const checks = [
  { name: 'entry-js', bytes: jsBytes, budget: jsBudget },
  { name: 'entry-css', bytes: cssBytes, budget: cssBudget },
  ...initialGraph.checks,
]
const chunkFailures = jsChunks
  .filter((chunk) => chunk.bytes > jsChunkBudget)
  .map((chunk) => ({
    name: `chunk:${chunk.name}`,
    bytes: chunk.bytes,
    budget: jsChunkBudget,
  }))
const appChunkFailures = appChunks
  .filter((chunk) => chunk.bytes > appChunkBudget)
  .map((chunk) => ({
    name: `app-chunk:${chunk.name}`,
    bytes: chunk.bytes,
    budget: appChunkBudget,
  }))

const forbiddenFailures = initialGraph.forbidden.map((name) => ({
  name: `initial-graph-includes:${name}`,
}))
const forbiddenModuleFailures = initialGraph.forbiddenModules.map((hit) => ({
  name: `initial-graph-module:${hit.module}`,
  file: hit.file,
}))

const failures = [
  ...checks.filter((check) => check.bytes > check.budget),
  ...forbiddenFailures,
  ...forbiddenModuleFailures,
  ...chunkFailures,
  ...(failAppChunkBudget ? appChunkFailures : []),
]

for (const check of checks) {
  const status = check.bytes > check.budget ? 'FAIL' : 'OK'
  console.log(
    `[bundle-budget] ${status} ${check.name}: ${toKb(check.bytes)} (budget ${toKb(check.budget)})`,
  )
}

for (const check of chunkFailures) {
  console.log(
    `[bundle-budget] FAIL ${check.name}: ${toKb(check.bytes)} (budget ${toKb(check.budget)})`,
  )
}

for (const check of appChunkFailures) {
  console.log(
    `[bundle-budget] ${failAppChunkBudget ? 'FAIL' : 'WARN'} ${check.name}: ${toKb(check.bytes)} (budget ${toKb(check.budget)})`,
  )
}

for (const failure of forbiddenFailures) {
  console.log(
    `[bundle-budget] FAIL ${failure.name}: loaded by index.html on every page`,
  )
}

for (const failure of forbiddenModuleFailures) {
  console.log(
    `[bundle-budget] FAIL ${failure.name}: found in ${failure.file}, which index.html loads on every page`,
  )
}

console.log(
  `[bundle-budget] initial-graph: ${metrics.initialJs.files.length} JS files, ${toKb(metrics.initialJs.bytes)} raw / ${toKb(metrics.initialJs.gzipBytes)} gzip`,
)
console.log(
  `[bundle-budget] largest-initial-js: ${metrics.initialJs.files
    .slice(0, 5)
    .map((file) => `${file.name}=${toKb(file.bytes)}`)
    .join(', ')}`,
)

console.log(
  `[bundle-budget] largest-js-chunks: ${jsChunks
    .slice(0, 5)
    .map((chunk) => `${chunk.name}=${toKb(chunk.bytes)}`)
    .join(', ')}`,
)
console.log(
  `[bundle-budget] largest-app-route-chunks: ${appChunks
    .slice(0, 10)
    .map((chunk) => `${chunk.name}=${toKb(chunk.bytes)}`)
    .join(', ')}`,
)

if (failures.length > 0) {
  fail(
    `Bundle budget exceeded for ${failures.map((failure) => failure.name).join(', ')}.`,
  )
}
