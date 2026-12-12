import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// styles.css tells Tailwind to skip the @calibra-facil/ui components the lab
// app does not render yet (`@source not ...`), which keeps their utilities out
// of the render-blocking CSS. The failure mode is silent: import one of them
// later and it renders unstyled. This guard turns that into a failing test
// (the portal has the same one in apps/portal/src/lib).

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..')

const componentsDir = join(
  srcDir,
  '..',
  '..',
  '..',
  'packages',
  'ui',
  'src',
  'components',
)

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx)$/.test(entry) ? [path] : []
  })
}

/** Component and helper names excluded by `@source not` lines. */
function excludedUiSources(): string[] {
  const css = readFileSync(join(srcDir, 'styles.css'), 'utf8')
  const names: string[] = []
  for (const match of css.matchAll(
    /@source not ["'][^"']*packages\/ui\/src\/components\/([^"']+)["']/g,
  )) {
    const target = match[1] ?? ''
    const group = /^\{([^}]+)\}\.tsx$/.exec(target)
    if (group?.[1]) {
      names.push(...group[1].split(',').map((name) => name.trim()))
      continue
    }
    const single = /^([a-z-]+)\.tsx?$/.exec(target)
    if (single?.[1]) names.push(single[1])
  }
  return names
}

function importedUiComponents(): Map<string, string> {
  const imported = new Map<string, string>()
  for (const file of sourceFiles(srcDir)) {
    if (file.endsWith('.test.ts') || file.endsWith('.test.tsx')) continue
    const text = readFileSync(file, 'utf8')
    for (const match of text.matchAll(
      /["']@calibra-facil\/ui\/([a-z-]+)["']/g,
    )) {
      const name = match[1]
      if (name) imported.set(name, file)
    }
  }
  return imported
}

/** The component plus every sibling file it imports, transitively. */
function withDependencies(name: string, seen = new Set<string>()): Set<string> {
  if (seen.has(name)) return seen
  seen.add(name)
  const file = [`${name}.tsx`, `${name}.ts`]
    .map((candidate) => join(componentsDir, candidate))
    .find((candidate) => existsSync(candidate))
  // `utils`, `status-tone`, ... live outside components/.
  if (!file) return seen
  const text = readFileSync(file, 'utf8')
  for (const match of text.matchAll(/from ["']\.\/([a-z-]+)["']/g)) {
    if (match[1]) withDependencies(match[1], seen)
  }
  return seen
}

describe('web Tailwind sources for @calibra-facil/ui', () => {
  it('excludes some components and finds the exclusion list', () => {
    const excluded = excludedUiSources()
    expect(excluded.length).toBeGreaterThan(0)
    // Every name parsed out of the list is a real package file, so the parser
    // read the list (and a renamed component cannot hide in it).
    const missing = excluded.filter(
      (name) =>
        !existsSync(join(componentsDir, `${name}.tsx`)) &&
        !existsSync(join(componentsDir, `${name}.ts`)),
    )
    expect(missing).toEqual([])
  })

  it('never excludes a package component the lab app imports', () => {
    const excluded = new Set(excludedUiSources())
    const unstyled = [...importedUiComponents()].flatMap(([name, file]) =>
      [...withDependencies(name)]
        .filter((dependency) => excluded.has(dependency))
        .map((dependency) => `${dependency} (needed by ${file})`),
    )
    expect(unstyled).toEqual([])
  })
})
