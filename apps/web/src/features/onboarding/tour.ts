import { t } from '@lingui/core/macro'
import type { IconNode } from 'lucide-react'
import {
  driver,
  type Config,
  type DriveStep,
  type Driver,
  type Alignment,
  type PopoverDOM,
  type Side,
} from 'driver.js'
// oxlint-disable-next-line import/no-unassigned-import
import './tour.css'

export type TourStep = {
  target?: string
  title: string
  description: string
  side?: Side
  align?: Alignment
}

const SVG_NS = 'http://www.w3.org/2000/svg'

const X_ICON: IconNode = [
  ['path', { d: 'M18 6 6 18' }],
  ['path', { d: 'm6 6 12 12' }],
]

function iconElement(icon: IconNode): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', '16')
  svg.setAttribute('height', '16')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '2')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  for (const [tag, attributes] of icon) {
    const node = document.createElementNS(SVG_NS, tag)
    for (const [name, value] of Object.entries(attributes)) {
      node.setAttribute(name, value)
    }
    svg.append(node)
  }
  return svg
}

function renderCloseIcon(popover: PopoverDOM) {
  popover.closeButton.replaceChildren(iconElement(X_ICON))
}

function baseConfig(): Config {
  const current = '{{current}}'
  const total = '{{total}}'
  return {
    animate: true,
    smoothScroll: true,
    overlayOpacity: 0.45,
    stagePadding: 6,
    stageRadius: 10,
    popoverOffset: 12,
    popoverClass: 'calibra-tour',
    showProgress: true,
    progressText: t`${current} de ${total}`,
    nextBtnText: t`Próximo`,
    prevBtnText: t`Anterior`,
    doneBtnText: t`Concluir`,
    closeBtnLabel: t`Fechar`,
    onPopoverRender: renderCloseIcon,
  }
}

export function tourSelector(target: string): string {
  return `[data-tour="${target}"]`
}

export function findOnScreen(
  selector: string,
  isRendered: (element: Element) => boolean = (element) =>
    element.getClientRects().length > 0,
): Element | null {
  for (const element of document.querySelectorAll(selector)) {
    if (isRendered(element)) return element
  }
  return null
}

export function stepsOnScreen(
  steps: TourStep[],
  locate: (selector: string) => Element | string | null = (selector) =>
    findOnScreen(selector),
): DriveStep[] {
  return steps.flatMap((step) => {
    const popover = {
      title: step.title,
      description: step.description,
      ...(step.side ? { side: step.side } : {}),
      ...(step.align ? { align: step.align } : {}),
    }
    if (!step.target) return [{ popover }]

    const element = locate(tourSelector(step.target))
    return element ? [{ element, popover }] : []
  })
}

let active: Driver | undefined

function replaceActive(next: Driver) {
  active?.destroy()
  active = next
}

export function startTour(steps: TourStep[]): void {
  const [first, ...rest] = stepsOnScreen(steps)
  if (!first) return

  replaceActive(
    driver({
      ...baseConfig(),
      steps: [
        {
          ...first,
          popover: { ...first.popover, showButtons: ['next', 'close'] },
        },
        ...rest,
      ],
    }),
  )
  active?.drive()
}

export function pointAt(
  step: Required<Pick<TourStep, 'target' | 'title' | 'description'>>,
): () => void {
  const pointer = driver({
    ...baseConfig(),
    showProgress: false,
    overlayOpacity: 0.3,
    waitForElement: 3000,
    onHighlighted: (element) => {
      element?.addEventListener('click', () => pointer.destroy(), {
        once: true,
      })
    },
  })
  replaceActive(pointer)
  pointer.highlight({
    element: tourSelector(step.target),
    popover: {
      title: step.title,
      description: step.description,
      showButtons: ['close'],
      side: 'bottom',
      align: 'end',
    },
  })

  return () => {
    pointer.destroy()
    if (active === pointer) active = undefined
  }
}
