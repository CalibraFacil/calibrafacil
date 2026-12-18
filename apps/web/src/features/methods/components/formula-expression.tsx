import { t } from '@lingui/core/macro'
import { Fragment, type ReactNode } from 'react'

import { cn } from '@calibra-facil/ui/utils'
import {
  expressionParts,
  expressionSymbols,
  textParts,
  type MethodVariable,
  type MethodVariableGlossary,
} from '@/features/methods/variable-glossary'

const SUBSCRIPT = /^([^_]+)_(.+)$/

function SymbolText({ symbol }: { symbol: string }): ReactNode {
  const call = /^([^(]+)\((.*)\)$/.exec(symbol)
  if (call?.[1] !== undefined && call[2] !== undefined) {
    return (
      <>
        <SymbolText symbol={call[1]} />(
        {call[2].split(',').map((argument, index) => (
          <Fragment key={`${argument}-${index}`}>
            {index > 0 ? ', ' : null}
            <SymbolText symbol={argument} />
          </Fragment>
        ))}
        )
      </>
    )
  }
  const parts = SUBSCRIPT.exec(symbol)
  if (!parts?.[1] || !parts[2]) return <i>{symbol}</i>
  return (
    <>
      <i>{parts[1]}</i>
      <sub>{parts[2].replaceAll('_', ',')}</sub>
    </>
  )
}

function VariableToken({ variable }: { variable: MethodVariable }) {
  if (variable.symbol) {
    return (
      <span title={variable.label} className="font-serif text-[0.95em]">
        <SymbolText symbol={variable.symbol} />
      </span>
    )
  }
  return (
    <span className="rounded-sm bg-background px-1 py-px font-sans text-foreground ring-1 ring-border">
      {variable.label}
    </span>
  )
}

export function FormulaExpression({
  expression,
  glossary,
  className,
  legend = true,
}: {
  expression: string
  glossary: MethodVariableGlossary
  className?: string
  legend?: boolean
}) {
  const symbols = legend ? expressionSymbols(expression, glossary) : []
  return (
    <div className={cn('mt-1.5 min-w-0', className)}>
      <code className="block max-w-full overflow-x-auto rounded-md border bg-muted/48 px-2.5 py-2 font-mono text-xs leading-loose">
        {expressionParts(expression, glossary).map((part, index) =>
          part.kind === 'text' ? (
            <Fragment key={`text-${index}`}>{part.text}</Fragment>
          ) : (
            <VariableToken key={`var-${index}`} variable={part.variable} />
          ),
        )}
      </code>
      {symbols.length > 0 ? (
        <dl
          aria-label={t`Símbolos da fórmula`}
          className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-muted-foreground text-xs"
        >
          {symbols.map((variable) => (
            <div key={variable.symbol} className="flex gap-1">
              <dt className="font-serif">
                <SymbolText symbol={variable.symbol ?? ''} />
              </dt>
              <dd>{variable.label}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  )
}

export function GlossaryText({
  text,
  glossary,
}: {
  text: string
  glossary: MethodVariableGlossary
}) {
  return (
    <>
      {textParts(text, glossary).map((part, index) =>
        part.kind === 'text' ? (
          <Fragment key={`text-${index}`}>{part.text}</Fragment>
        ) : part.variable.symbol ? (
          <span
            key={`var-${index}`}
            title={part.variable.label}
            className="font-serif"
          >
            <SymbolText symbol={part.variable.symbol} />
          </span>
        ) : (
          <span key={`var-${index}`} className="font-medium">
            {part.variable.label}
          </span>
        ),
      )}
    </>
  )
}

export function MethodVariableSymbol({
  variable,
}: {
  variable: MethodVariable | undefined
}) {
  return variable?.symbol ? <SymbolText symbol={variable.symbol} /> : null
}
