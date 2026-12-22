import { readdirSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import {
  buildExecutableJobDetail,
  buildSimpleMethodSnapshot,
  buildStandardsList,
  fixturePublicId,
} from '@calibra-facil/contracts/fixtures'
import { loadMathEngine } from '@calibra-facil/math-engine'
import {
  compileMethodDraft,
  type MethodDraft,
} from '@calibra-facil/method-definition'
import { TEMPLATE_REGISTRY, massBalance } from '@calibra-facil/method-templates'

import {
  labOrganization,
  mockDashboardOrganizations,
  mockLabSession,
  mockNotifications,
  routeJson,
} from './helpers'
import { PREVIEW_API_URL } from './preview-api-url'
import { withApiOrigin } from '@calibra-facil/config/content-security-policy'

const JOB_PUBLIC_ID = fixturePublicId(7)
const PREVIEW_DIR = new URL('../node_modules/.cache/e2e-dist/', import.meta.url)

const PRODUCTION_CSP = (
  readFileSync(new URL('../public/_headers', import.meta.url), 'utf8')
    .split('\n')
    .find((line) => line.trim().startsWith('Content-Security-Policy:')) ?? ''
).replace(/^\s*Content-Security-Policy:\s*/, '')

function deployedPolicy(appOrigin: string): string {
  return withApiOrigin(PRODUCTION_CSP, PREVIEW_API_URL, appOrigin)
}

const engine = await loadMathEngine()

function compiledOf(draft: MethodDraft) {
  const compiled = compileMethodDraft(draft, { engine })
  if (!compiled.ok) throw new Error('the template does not compile')
  return compiled.method
}

type DataField = {
  key: string
  label: string
  type: 'number' | 'table'
  columns?: Array<{ key: string; label: string; type: 'number' | 'text' }>
}

function fieldsOfDraft(draft: MethodDraft): DataField[] {
  return draft.inputs.flatMap((input): DataField[] => {
    if (input.kind === 'table') {
      return [
        {
          key: input.key,
          label: input.label,
          type: 'table',
          columns: input.columns.map((column) => ({
            key: column.key,
            label: column.label,
            type: column.type,
          })),
        },
      ]
    }
    return input.kind === 'scalar'
      ? [{ key: input.key, label: input.label, type: 'number' }]
      : []
  })
}

function storedValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(storedValue)
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, cell]) => [key, storedValue(cell)]),
    )
  }
  return String(value)
}

function storedInputs(inputs: unknown): Record<string, unknown> {
  if (typeof inputs !== 'object' || inputs === null) return {}
  return Object.fromEntries(
    Object.entries(inputs).map(([key, value]) => [key, storedValue(value)]),
  )
}

const NOMINALS = ['1', '2', '5', '10', '20', '50', '100', '200']

function massBalanceData(): Record<string, unknown> {
  return {
    pontos_indicacao: NOMINALS.map((nominal, index) => ({
      carga_nominal: nominal,
      valor_padrao: nominal,
      composicao: `peso ${nominal} g`,
      divisao: '0.001',
      incerteza_padrao_pesos: '0.0001',
      efeito_empuxo: '0.00001',
      deriva_pesos: '0.00005',
      antes_leitura_1: `${nominal}.00${index % 3}`,
      antes_leitura_2: `${nominal}.001`,
      antes_leitura_3: `${nominal}.002`,
      apos_leitura_1: `${nominal}.000`,
      apos_leitura_2: `${nominal}.001`,
      apos_leitura_3: `${nominal}.000`,
    })),
    repetibilidade: [
      {
        condicao: 'meia carga',
        leitura_1: '100.001',
        leitura_2: '100.002',
        leitura_3: '100.000',
        leitura_4: '100.001',
        leitura_5: '100.003',
        apos_leitura_1: '100.000',
        apos_leitura_2: '100.001',
        apos_leitura_3: '100.000',
        apos_leitura_4: '100.001',
        apos_leitura_5: '100.000',
      },
    ],
    excentricidade: ['A', 'B', 'C', 'D', 'E'].map((posicao, index) => ({
      posicao,
      antes: `100.00${index}`,
      apos: `100.00${index % 2}`,
    })),
    divisao_zero: '0.001',
    carga_excentricidade: '100',
  }
}

async function openExecution(
  page: Page,
  job: ReturnType<typeof buildExecutableJobDetail>,
) {
  const lab = labOrganization({
    id: 'lab-1',
    name: 'Laboratório Central',
    slug: 'lab-central',
  })
  await mockLabSession(page)
  await mockDashboardOrganizations(page, {
    organizations: [lab],
    activeOrganization: lab,
  })
  await mockNotifications(page)
  await routeJson(page, `**/api/jobs/${JOB_PUBLIC_ID}`, { body: job })
  await routeJson(page, '**/api/standards?*', { body: buildStandardsList([]) })
  await page.route(
    (url) => url.pathname.startsWith('/dashboard'),
    async (route) => {
      const response = await route.fetch()
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          'content-security-policy': deployedPolicy(
            new URL(route.request().url()).origin,
          ),
        },
      })
    },
  )
  const violations: string[] = []
  page.on('console', (message) => {
    if (/Content Security Policy|wasm-unsafe-eval/i.test(message.text())) {
      violations.push(message.text())
    }
  })
  const documentResponse = await page.goto(
    `/dashboard/jobs/${JOB_PUBLIC_ID}/execute`,
  )
  return { documentResponse, violations }
}

test.describe('the execution screen on the 1.0 engine, under the production CSP', () => {
  test('computes a weighing point from typed readings, exactly', async ({
    page,
  }) => {
    const template = TEMPLATE_REGISTRY['weighing-instrument']
    const [scenario] = template.previewScenarios
    const rows = scenario?.inputs.pontos_pesagem
    const row = Array.isArray(rows) ? rows[0] : undefined
    if (!row || typeof row !== 'object') throw new Error('no scenario row')
    const typedLater = new Set(['indicacao'])
    const stored = Object.fromEntries(
      Object.entries(row)
        .filter(([key]) => !typedLater.has(key))
        .map(([key, value]) => [key, String(value)]),
    )
    const job = buildExecutableJobDetail({
      methodSnapshot: {
        ...buildSimpleMethodSnapshot(),
        methodName: template.defaultName,
        compiledMethod: compiledOf(template.buildDraft()),
        dataFields: template.productDefinition.dataFields,
        formulas: template.productDefinition.formulas,
        measurementModels: template.productDefinition.measurementModels,
      },
      data: { ...storedInputs(scenario?.inputs), pontos_pesagem: [stored] },
    })

    const { documentResponse, violations } = await openExecution(page, job)
    expect(documentResponse?.headers()['content-security-policy']).toContain(
      "'wasm-unsafe-eval'",
    )

    const indication = page.getByRole('textbox', {
      name: /^Indicação no ensaio de erro/,
    })
    await expect(indication).toBeVisible()
    await indication.click()
    await indication.fill('100,0006')
    await indication.press('Tab')

    await page.getByRole('button', { name: /^Resultados/ }).click()
    const error = page
      .locator('div')
      .filter({ hasText: /^Erro de indicação \(E\)/ })
      .first()
    await expect(error).toContainText('0,0007')
    const expanded = page
      .locator('div')
      .filter({ hasText: /^Erro de indicação \(E\) · incerteza expandida/ })
      .first()
    await expect(expanded).toContainText('0,0018')
    const factor = page
      .locator('div')
      .filter({ hasText: /^Erro de indicação \(E\) · fator de abrangência/ })
      .first()
    await expect(factor).toContainText('2,000163')

    await indication.click()
    await indication.fill('100.000')
    await expect(indication).toHaveAttribute('aria-invalid', 'true')

    expect(violations).toEqual([])
    const blocked = await page.evaluate(
      () =>
        new Promise<string>((resolve) => {
          document.addEventListener(
            'securitypolicyviolation',
            (event) => resolve(event.effectiveDirective),
            { once: true },
          )
          const script = document.createElement('script')
          script.textContent = 'globalThis.engineE2eInline = 1'
          document.head.append(script)
          setTimeout(() => resolve('not enforced'), 2000)
        }),
    )
    expect(blocked).toBe('script-src-elem')
  })

  test('a measurement model shows its result, U, k and ν_eff while the point is typed', async ({
    page,
  }) => {
    const template = TEMPLATE_REGISTRY['humidity-magnus']
    const [scenario] = template.previewScenarios
    const { pontos_umidade: rows, ...scalars } = scenario?.inputs ?? {}
    const row = Array.isArray(rows) ? rows[0] : undefined
    if (!row || typeof row !== 'object') throw new Error('no scenario row')
    const stored = Object.fromEntries(
      Object.entries(row)
        .filter(([key]) => key !== 'leitura_ur')
        .map(([key, value]) => [key, String(value)]),
    )
    const job = buildExecutableJobDetail({
      methodSnapshot: {
        ...buildSimpleMethodSnapshot(),
        methodName: template.defaultName,
        compiledMethod: compiledOf(template.buildDraft()),
        dataFields: template.productDefinition.dataFields,
        formulas: template.productDefinition.formulas,
        measurementModels: template.productDefinition.measurementModels,
      },
      data: {
        ...Object.fromEntries(
          Object.entries(scalars).map(([key, value]) => [key, String(value)]),
        ),
        pontos_umidade: [stored],
      },
    })

    const { violations } = await openExecution(page, job)
    const reading = page.getByRole('textbox', {
      name: /^Umidade relativa média indicada/,
    })
    await expect(reading).toBeVisible()
    await reading.click()
    await reading.fill('79,9')
    await reading.press('Tab')

    await expect(
      page.getByText('Aguardando as leituras deste ponto.'),
    ).toHaveCount(0)
    await expect(page.getByText('ν_eff = ∞').first()).toBeVisible()

    await page.getByRole('button', { name: /^Resultados/ }).click()
    const value = page
      .locator('div')
      .filter({ hasText: /^Erro de indicação de UR \(E\)-?\d/ })
      .first()
    await expect(value).toContainText('0,616198')
    const expanded = page
      .locator('div')
      .filter({
        hasText: /^Erro de indicação de UR \(E\) · incerteza expandida/,
      })
      .first()
    await expect(expanded).toContainText('1,67891')
    const factor = page
      .locator('div')
      .filter({
        hasText: /^Erro de indicação de UR \(E\) · fator de abrangência/,
      })
      .first()
    await expect(factor).toContainText('2,00')
    expect(violations).toEqual([])
  })

  test('mass balance at 8 points: typing stays responsive, evaluation measured in Chromium', async ({
    page,
  }) => {
    const draft = massBalance.buildDraft({ methodId: 6, version: 1 })
    const compiled = compiledOf(draft)
    const dataFields = fieldsOfDraft(draft)
    const data = massBalanceData()
    const job = buildExecutableJobDetail({
      methodSnapshot: {
        ...buildSimpleMethodSnapshot(),
        methodName: 'Balança (equilíbrio de massa)',
        compiledMethod: compiled,
        dataFields,
        formulas: [],
      },
      data,
    })

    const { violations } = await openExecution(page, job)
    const firstReading = dataFields
      .find((field) => field.key === 'pontos_indicacao')
      ?.columns?.find((column) => column.key === 'antes_leitura_1')
    if (!firstReading) throw new Error('no reading column')
    const cell = page
      .getByRole('textbox', { name: new RegExp(`^${firstReading.label}`) })
      .first()
    await expect(cell).toBeVisible()

    await page.evaluate(() => {
      const events: number[] = []
      const longTasks: number[] = []
      Reflect.set(globalThis, 'engineE2eEvents', events)
      Reflect.set(globalThis, 'engineE2eLongTasks', longTasks)
      const eventTiming = { type: 'event', durationThreshold: 16 }
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) events.push(entry.duration)
      }).observe(eventTiming)
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) longTasks.push(entry.duration)
      }).observe({ type: 'longtask' })
    })
    await cell.click()
    await cell.press('End')
    await page.keyboard.type('1234', { delay: 120 })
    await page.waitForTimeout(800)
    const responsiveness = await page.evaluate(() => ({
      events: Reflect.get(globalThis, 'engineE2eEvents'),
      longTasks: Reflect.get(globalThis, 'engineE2eLongTasks'),
    }))

    const chunk = readdirSync(new URL('assets/', PREVIEW_DIR)).find((name) =>
      /^method-evaluator-.*\.js$/.test(name),
    )
    if (!chunk) throw new Error('no evaluator chunk in the preview build')
    const sources = {
      data,
      dataFields,
      assetSpecifications: null,
      standards: [],
      calibrationPhases: { blocks: {} },
    }
    const timing = await page.evaluate(
      async ({ chunkUrl, method, input }) => {
        const module: unknown = await import(chunkUrl)
        const load = Reflect.get(Object(module), 'loadMethodEvaluator')
        const evaluator = await load()
        const times: number[] = []
        let calls: string[] = []
        let ok = false
        for (let index = 0; index < 40; index += 1) {
          const start = performance.now()
          const execution = evaluator.execute(method, input)
          times.push(performance.now() - start)
          calls = execution.calls.map((call: { op: string }) => call.op)
          ok = execution.ok
        }
        times.sort((a, b) => a - b)
        return {
          median: times[20],
          p90: times[36],
          max: times[39],
          calls,
          ok,
        }
      },
      { chunkUrl: `/assets/${chunk}`, method: compiled, input: sources },
    )

    test.info().annotations.push(
      {
        type: 'chromium-evaluation-ms',
        description: JSON.stringify(timing),
      },
      {
        type: 'keystroke-responsiveness-ms',
        description: JSON.stringify(responsiveness),
      },
    )
    console.log('chromium evaluation (ms):', JSON.stringify(timing))
    console.log(
      'keystroke responsiveness (ms):',
      JSON.stringify(responsiveness),
    )
    expect(timing.ok).toBe(true)
    expect(timing.calls.filter((op) => op === 'model.evaluate')).toHaveLength(
      2 * NOMINALS.length,
    )
    expect(timing.calls.filter((op) => op !== 'model.evaluate')).toEqual([
      'formula.evaluateSteps',
    ])
    expect(violations).toEqual([])
  })
})
