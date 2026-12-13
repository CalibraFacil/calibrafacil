import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

import { startTour, type TourStep } from './tour'

/** A tour step as declared: its words are translated when the tour starts. */
type TourStepDefinition = Omit<TourStep, 'title' | 'description'> & {
  title: MessageDescriptor
  description: MessageDescriptor
}

/**
 * A walk through the main areas, offered from the activation checklist and
 * the user menu. Short on purpose: it names where things live and why, and
 * leaves the doing to the checklist.
 */
export const INTERFACE_TOUR: TourStepDefinition[] = [
  {
    title: msg`Conheça o CalibraFácil`,
    description: msg`Um passeio pelas áreas principais em menos de um minuto. Use as setas do teclado para avançar e Esc para sair.`,
  },
  {
    target: 'nav-customers',
    title: msg`Clientes`,
    description: msg`Cada cliente com seus instrumentos, contatos e o acesso ao portal, onde ele acompanha prazos e baixa os certificados.`,
  },
  {
    target: 'nav-methods',
    title: msg`Laboratório`,
    description: msg`Métodos de calibração, padrões de referência e competências do pessoal: a base técnica que a ISO/IEC 17025 pede.`,
  },
  {
    target: 'nav-jobs',
    title: msg`Calibrações`,
    description: msg`Cada calibração passa por preparação, execução, revisão técnica e emissão do certificado assinado.`,
  },
  {
    target: 'nav-serviceOrders',
    title: msg`Ordens de serviço`,
    description: msg`Do pedido do cliente à devolução do instrumento: recebimento, orçamento e entrega.`,
  },
  {
    target: 'nav-quality',
    title: msg`Qualidade`,
    description: msg`Não conformidades, ações corretivas, ensaios de proficiência e cartas de controle.`,
  },
  {
    target: 'search',
    title: msg`Busca`,
    description: msg`Encontre clientes, instrumentos e calibrações de qualquer tela, também pelo atalho Ctrl+K (⌘K no Mac).`,
  },
  {
    target: 'new-calibration',
    title: msg`Nova calibração`,
    description: msg`Abre uma calibração para um instrumento de cliente.`,
    side: 'bottom',
    align: 'end',
  },
  {
    target: 'activation-checklist',
    title: msg`Primeiros passos`,
    description: msg`O que falta para emitir o primeiro certificado. Cada item abre a tela onde ele é resolvido.`,
  },
  {
    target: 'nav-documentation',
    title: msg`Documentação`,
    description: msg`O guia de uso, tela por tela, e os conceitos por trás de cada uma.`,
  },
]

export function startInterfaceTour(): void {
  startTour(
    INTERFACE_TOUR.map((step) => ({
      ...step,
      title: i18n._(step.title),
      description: i18n._(step.description),
    })),
  )
}
