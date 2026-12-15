import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import {
  BadgeCheckIcon,
  BellIcon,
  BlocksIcon,
  Building2Icon,
  FactoryIcon,
  FileBadgeIcon,
  FingerprintPatternIcon,
  GlobeIcon,
  HashIcon,
  KeyRoundIcon,
  LanguagesIcon,
  MailIcon,
  MonitorSmartphoneIcon,
  NetworkIcon,
  OctagonAlertIcon,
  PaletteIcon,
  PenLineIcon,
  PercentIcon,
  PlugIcon,
  ReceiptTextIcon,
  ScaleIcon,
  SendIcon,
  ShieldCheckIcon,
  ArchiveIcon,
  LockKeyholeIcon,
  UserRoundSearchIcon,
  ThermometerIcon,
  UserIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react'

import type { CountryModule } from '@calibra-facil/shared/country'

import type { SettingsNavRouteId } from '@/app/router/route-registry'

export type SettingsKeyword = MessageDescriptor | string

type SettingSavePolicy = 'autosave' | 'save' | 'confirm' | 'action'

type SettingDefinition = {
  anchor: string
  label: MessageDescriptor
  keywords?: ReadonlyArray<SettingsKeyword>
  save: SettingSavePolicy
  regulated?: boolean
}

export type SettingsPageDefinition = {
  icon: LucideIcon
  description: MessageDescriptor
  keywords: ReadonlyArray<SettingsKeyword>
  settings: ReadonlyArray<SettingDefinition>
  withoutModule?: { module: CountryModule; description: MessageDescriptor }
}

export const SETTINGS_PAGES: Record<
  SettingsNavRouteId,
  SettingsPageDefinition
> = {
  '/dashboard/settings/profile': {
    icon: UserIcon,
    description: msg`Seu nome e sua foto`,
    keywords: [msg`nome`, msg`foto`, 'avatar', 'email', msg`conta`],
    settings: [
      {
        anchor: 'foto',
        label: msg`Foto do perfil`,
        keywords: ['avatar', msg`imagem`],
        save: 'autosave',
      },
      {
        anchor: 'identificacao',
        label: msg`Nome`,
        keywords: [msg`identificação`, 'email'],
        save: 'save',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/notifications': {
    icon: BellIcon,
    description: msg`O que avisa você, no app e por email`,
    keywords: [msg`avisos`, msg`alertas`, msg`sino`, 'email', msg`eventos`],
    settings: [
      {
        anchor: 'global-email',
        label: msg`Receber notificações por email`,
        keywords: ['email', msg`canal`],
        save: 'autosave',
      },
      {
        anchor: 'self-notifications',
        label: msg`Notificar minhas próprias ações`,
        keywords: [msg`próprias ações`],
        save: 'autosave',
      },
      {
        anchor: 'por-evento',
        label: msg`Notificações por evento`,
        keywords: [msg`sino`, 'email'],
        save: 'autosave',
      },
    ],
  },
  '/dashboard/settings/appearance': {
    icon: PaletteIcon,
    description: msg`Tema e idioma da interface`,
    keywords: [msg`tema`, msg`modo escuro`, msg`modo claro`, msg`cores`],
    settings: [
      {
        anchor: 'tema',
        label: msg`Tema da interface`,
        keywords: [msg`escuro`, msg`claro`, msg`sistema`],
        save: 'autosave',
      },
      {
        anchor: 'idioma',
        label: msg`Idioma da interface`,
        keywords: [
          msg`língua`,
          'english',
          'español',
          'français',
          msg`português`,
        ],
        save: 'autosave',
      },
    ],
  },
  '/dashboard/settings/security': {
    icon: MonitorSmartphoneIcon,
    description: msg`Onde sua conta está aberta`,
    keywords: [
      msg`sessões`,
      msg`dispositivos`,
      msg`encerrar sessão`,
      msg`acessos`,
    ],
    settings: [
      {
        anchor: 'sessoes',
        label: msg`Sessões ativas`,
        keywords: [msg`dispositivos`, msg`navegador`],
        save: 'action',
      },
    ],
  },
  '/dashboard/settings/authentication': {
    icon: KeyRoundIcon,
    description: msg`Como se entra, SSO corporativo e API keys`,
    keywords: [
      'login',
      msg`entrar`,
      msg`código`,
      'sso',
      'oidc',
      'api',
      msg`chaves`,
    ],
    settings: [
      {
        anchor: 'metodos-de-acesso',
        label: msg`Métodos de acesso`,
        keywords: [msg`email e código`, 'passkeys', 'login'],
        save: 'action',
      },
      {
        anchor: 'sso',
        label: msg`SSO corporativo`,
        keywords: ['oidc', msg`login corporativo`, msg`provedor`],
        save: 'confirm',
        regulated: true,
      },
      {
        anchor: 'api-keys',
        label: msg`API keys`,
        keywords: [msg`chaves`, msg`integração`, msg`api pública`],
        save: 'confirm',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/passkeys': {
    icon: FingerprintPatternIcon,
    description: msg`Entrar com biometria ou o gerenciador de senhas`,
    keywords: [
      msg`biometria`,
      msg`chave de acesso`,
      'webauthn',
      msg`sem senha`,
    ],
    settings: [],
  },
  '/dashboard/settings/organization': {
    icon: Building2Icon,
    description: msg`Identidade, acreditação, endereço e moeda`,
    keywords: [
      msg`laboratório`,
      msg`razão social`,
      'cnpj',
      msg`logotipo`,
      msg`endereço`,
      msg`contato`,
      msg`fuso horário`,
    ],
    settings: [
      {
        anchor: 'identificacao',
        label: msg`Identificação do laboratório`,
        keywords: [msg`nome`, msg`razão social`, msg`nome fantasia`],
        save: 'save',
        regulated: true,
      },
      {
        anchor: 'logotipo',
        label: msg`Logotipo`,
        keywords: ['logo', msg`marca`, msg`imagem`],
        save: 'save',
        regulated: true,
      },
      {
        anchor: 'papel',
        label: msg({ message: 'Papel', context: 'paper size' }),
        keywords: ['A4', 'Letter', msg`carta`, msg`tamanho da folha`],
        save: 'save',
      },
      {
        anchor: 'pais-e-regiao',
        label: msg`País e região`,
        keywords: [
          msg`país`,
          'country',
          msg`papel`,
          'A4',
          'Letter',
          msg`fuso horário`,
        ],
        save: 'save',
        regulated: true,
      },
      {
        anchor: 'dados-fiscais',
        label: msg`Identidade legal`,
        keywords: [
          'cnpj',
          msg`identificadores`,
          msg`dados fiscais`,
          'siren',
          'vat',
          msg`inscrição estadual`,
          msg`municipal`,
        ],
        save: 'save',
        regulated: true,
      },
      {
        anchor: 'acreditacao',
        label: msg`Acreditações e símbolos`,
        keywords: [
          'cgcre',
          'ukas',
          'cofrac',
          'ema',
          'dakks',
          'iso 17025',
          msg`número da acreditação`,
          msg`selo`,
          msg`símbolo`,
          'global aci',
          'ilac',
          msg`organismo acreditador`,
        ],
        save: 'save',
        regulated: true,
      },
      {
        anchor: 'autorizacao-de-reparo',
        label: msg`Autorização de reparo`,
        keywords: [msg`inmetro`, msg`portaria`],
        save: 'save',
        regulated: true,
      },
      {
        anchor: 'endereco',
        label: msg`Endereço do laboratório`,
        keywords: ['cep', msg`cidade`, msg`rua`],
        save: 'save',
        regulated: true,
      },
      {
        anchor: 'contato',
        label: msg`Contato do laboratório`,
        keywords: [msg`telefone`, 'email', msg`site`],
        save: 'save',
        regulated: true,
      },
      {
        anchor: 'responsavel-tecnico',
        label: msg`Responsável técnico`,
        keywords: [msg`signatário`, 'crea', msg`registro`],
        save: 'save',
        regulated: true,
      },
      {
        anchor: 'moeda',
        label: msg`Moeda do laboratório`,
        keywords: [
          msg`moeda`,
          msg`dinheiro`,
          msg`preço`,
          'brl',
          'usd',
          'cad',
          'eur',
        ],
        save: 'confirm',
        regulated: true,
      },
      {
        anchor: 'fuso-horario',
        label: msg`Fuso horário do laboratório`,
        keywords: [msg`horário`, 'timezone', 'UTC', msg`data`],
        save: 'save',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/modules': {
    icon: BlocksIcon,
    description: msg`Recursos que dependem do país do laboratório`,
    keywords: [
      msg`módulos`,
      msg`país`,
      'nfse',
      'icp-brasil',
      'inmetro',
      'conta azul',
      'omie',
    ],
    settings: [
      {
        anchor: 'modulos',
        label: msg`Módulos por país`,
        keywords: [msg`ativar`, msg`desativar`],
        save: 'autosave',
      },
    ],
  },
  '/dashboard/settings/units': {
    icon: NetworkIcon,
    description: msg`Unidades operacionais e quem responde por cada uma`,
    keywords: [msg`filiais`, msg`governança`, msg`permissões`],
    settings: [
      {
        anchor: 'unidades',
        label: msg`Unidades`,
        keywords: [msg`filial`, msg`renomear unidade`, msg`nova unidade`],
        save: 'action',
      },
      {
        anchor: 'governanca',
        label: msg`Governança por unidade`,
        keywords: [msg`papel`, msg`gestor da unidade`, msg`atribuições`],
        save: 'save',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/members': {
    icon: UsersIcon,
    description: msg`Quem acessa o laboratório e com qual papel`,
    keywords: [
      msg`usuários`,
      msg`convites`,
      msg`equipe`,
      msg`funções`,
      msg`administradores`,
    ],
    settings: [
      {
        anchor: 'membros',
        label: msg`Papéis dos membros`,
        keywords: [msg`administrador`, msg`técnico`, msg`permissões`],
        save: 'confirm',
        regulated: true,
      },
      {
        anchor: 'convites',
        label: msg`Convites`,
        keywords: [msg`convidar`, 'email'],
        save: 'action',
      },
    ],
  },
  '/dashboard/settings/environment': {
    icon: ThermometerIcon,
    description: msg`Limites de temperatura, umidade e pressão`,
    keywords: [
      msg`condições ambientais`,
      msg`temperatura`,
      msg`umidade`,
      msg`pressão`,
      msg`limites`,
    ],
    settings: [
      {
        anchor: 'limites-padrao',
        label: msg`Limites ambientais padrão`,
        keywords: [msg`temperatura`, msg`umidade`, msg`pressão`],
        save: 'save',
        regulated: true,
      },
      {
        anchor: 'excecoes',
        label: msg`Limites ambientais por tipo de instrumento`,
        keywords: [msg`exceção`, msg`temperatura`, msg`umidade`, msg`pressão`],
        save: 'confirm',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/accredited-scope': {
    icon: BadgeCheckIcon,
    description: msg`Linhas de CMC que decidem o símbolo de acreditação`,
    keywords: ['cmc', msg`acreditação`, 'cgcre', msg`escopo`],
    settings: [
      {
        anchor: 'o-que-decide',
        label: msg`O que decide o símbolo`,
        keywords: [
          msg`fora do escopo`,
          msg`dentro do escopo`,
          msg`sem acreditação`,
        ],
        save: 'action',
      },
      {
        anchor: 'linhas-de-escopo',
        label: msg`Linhas de escopo`,
        keywords: ['cmc', msg`faixa`, msg`incerteza`],
        save: 'confirm',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/instrument-catalog': {
    icon: FactoryIcon,
    description: msg`O catálogo de marcas e modelos das portarias do Inmetro`,
    keywords: [
      msg`fabricantes`,
      msg`marcas`,
      msg`modelos`,
      msg`portaria`,
      'inmetro',
      msg`aprovação de modelo`,
      msg`catálogo`,
    ],
    settings: [
      {
        anchor: 'leitura-semanal',
        label: msg`Leitura semanal do Inmetro`,
        keywords: [msg`sincronização`, 'pam'],
        save: 'action',
      },
      {
        anchor: 'conferencia',
        label: msg`Modelos para conferir`,
        keywords: [msg`aceitar`, msg`recusar`, msg`conferência`],
        save: 'action',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/legal-metrology': {
    icon: ScaleIcon,
    description: msg`Autorizações, periodicidade legal e aprovação de modelo`,
    keywords: [
      msg`autorização`,
      msg`permissionária`,
      msg`verificação`,
      msg`selos`,
      msg`periodicidade`,
      msg`aprovação de modelo`,
      'NTEP',
      'Instandsetzer',
      'RSA',
    ],
    settings: [
      {
        anchor: 'autorizacoes',
        label: msg`Autorizações`,
        keywords: [msg`número`, msg`validade`, msg`reparar`, msg`selar`],
        save: 'action',
        regulated: true,
      },
      {
        anchor: 'periodicidade',
        label: msg`Periodicidade legal`,
        keywords: [msg`vencimento`, msg`intervalo`],
        save: 'action',
      },
      {
        anchor: 'aprovacao-de-modelo',
        label: msg`Aprovação de modelo`,
        keywords: [msg`certificado`, msg`consulta`],
        save: 'action',
      },
    ],
  },
  '/dashboard/settings/privacy': {
    icon: LockKeyholeIcon,
    description: msg`Responsável pela privacidade, aviso e acordo de tratamento`,
    keywords: [
      msg`privacidade`,
      msg`dados pessoais`,
      msg`encarregado`,
      'DPO',
      'LGPD',
      'GDPR',
      msg`aviso de privacidade`,
      msg`suboperadores`,
    ],
    settings: [
      {
        anchor: 'responsavel',
        label: msg`Responsável pela privacidade`,
        keywords: [msg`encarregado`, msg`contato`],
        save: 'save',
        regulated: true,
      },
      {
        anchor: 'aviso',
        label: msg`Aviso de privacidade`,
        keywords: ['aviso de privacidad', msg`portal`],
        save: 'save',
        regulated: true,
      },
      {
        anchor: 'documentos',
        label: msg`Acordo de tratamento e suboperadores`,
        keywords: ['DPA', msg`modelo`],
        save: 'action',
      },
    ],
  },
  '/dashboard/settings/retention': {
    icon: ArchiveIcon,
    description: msg`Prazos de guarda por tipo de registro e retenções legais`,
    keywords: [
      msg`retenção`,
      msg`prazo de guarda`,
      msg`anonimizar`,
      msg`apagar`,
      msg`retenção legal`,
    ],
    settings: [
      {
        anchor: 'prazos',
        label: msg`Prazos por tipo de registro`,
        keywords: [msg`anos`, msg`mínimo legal`],
        save: 'action',
        regulated: true,
      },
      {
        anchor: 'relatorio',
        label: msg`Relatório de retenção`,
        keywords: [msg`vencidos`],
        save: 'action',
      },
      {
        anchor: 'retencoes-legais',
        label: msg`Retenções legais`,
        keywords: [msg`processo`, msg`auditoria`],
        save: 'action',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/privacy-requests': {
    icon: UserRoundSearchIcon,
    description: msg`Acesso, portabilidade e eliminação de dados pessoais`,
    keywords: [
      msg`titular`,
      msg`eliminação`,
      msg`exportar dados`,
      msg`direito de acesso`,
      'ARCO',
    ],
    settings: [
      {
        anchor: 'pedidos',
        label: msg`Pedidos`,
        keywords: [msg`prazo`],
        save: 'action',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/certificate-numbering': {
    icon: HashIcon,
    description: msg`Formato e sequência do número do certificado`,
    keywords: [
      msg`numeração de certificados`,
      msg`número`,
      msg`sequência`,
      msg`formato`,
      msg`prefixo`,
    ],
    settings: [
      {
        anchor: 'formato',
        label: msg`Formato do número`,
        keywords: [msg`prefixo`, msg`ano`, msg`padrão`],
        save: 'save',
        regulated: true,
      },
      {
        anchor: 'sequencia',
        label: msg`Próximo número`,
        keywords: [msg`sequência`, msg`contador`, msg`reiniciar`],
        save: 'save',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/certificate-language': {
    icon: LanguagesIcon,
    description: msg`O idioma em que os certificados saem`,
    keywords: [
      msg`idioma do certificado`,
      msg`língua`,
      'english',
      'français',
      'español',
      msg`tradução`,
    ],
    settings: [
      {
        anchor: 'idioma-padrao',
        label: msg`Idioma padrão`,
        keywords: [msg`clientes`, msg`aprovação`],
        save: 'save',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/signature': {
    icon: PenLineIcon,
    description: msg`A imagem da sua assinatura nos certificados`,
    keywords: [
      msg`assinatura manuscrita`,
      msg`imagem da assinatura`,
      msg`rubrica`,
    ],
    settings: [
      {
        anchor: 'imagem',
        label: msg`Imagem da assinatura`,
        keywords: [msg`rubrica`, msg`signatário`],
        save: 'confirm',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/certificates': {
    icon: FileBadgeIcon,
    description: msg`Certificados ICP-Brasil e política de assinatura`,
    withoutModule: {
      module: 'icpBrasil',
      description: msg`Certificados de assinatura e política de assinatura`,
    },
    keywords: [
      msg`certificado icp`,
      'icp-brasil',
      'a1',
      'p12',
      msg`certificado digital`,
      'pades',
    ],
    settings: [
      {
        anchor: 'carteira',
        label: msg`Carteira de certificados ICP`,
        keywords: ['a1', 'p12', msg`validade`, msg`certificado padrão`],
        save: 'confirm',
        regulated: true,
      },
      {
        anchor: 'politica-de-assinatura',
        label: msg`Política de assinatura`,
        keywords: [
          msg`assinatura opcional`,
          msg`emissão sem assinatura`,
          'pades',
        ],
        save: 'confirm',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/certificate-release': {
    icon: ShieldCheckIcon,
    description: msg`Quando o cliente vê o certificado`,
    keywords: [
      msg`liberação ao cliente`,
      msg`aprovação`,
      msg`portal`,
      msg`política`,
      msg`cliente`,
    ],
    settings: [
      {
        anchor: 'politica-padrao',
        label: msg`Política padrão de liberação`,
        keywords: [msg`aprovação`, msg`cliente`, msg`portal`],
        save: 'confirm',
        regulated: true,
      },
      {
        anchor: 'excecoes',
        label: msg`Exceções de liberação por cliente`,
        keywords: [msg`cliente`, msg`política`],
        save: 'confirm',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/automatic-send': {
    icon: SendIcon,
    description: msg`Quando uma OS pronta segue sozinha ao financeiro`,
    keywords: [msg`envio automático`, 'email', msg`regra`, msg`exceções`],
    settings: [
      {
        anchor: 'regra-padrao',
        label: msg`Regra padrão de envio automático`,
        keywords: ['email', msg`certificado`],
        save: 'confirm',
        regulated: true,
      },
      {
        anchor: 'excecoes',
        label: msg`Exceções de envio automático`,
        keywords: [msg`cliente`, msg`regra`],
        save: 'confirm',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/portal-domain': {
    icon: GlobeIcon,
    description: msg`O endereço e a marca do portal do cliente`,
    keywords: [
      msg`domínio`,
      'dns',
      msg`marca`,
      msg`branding`,
      msg`portal do cliente`,
    ],
    settings: [],
  },
  '/dashboard/settings/email-domain': {
    icon: MailIcon,
    description: msg`O remetente dos emails aos clientes`,
    keywords: [msg`remetente`, 'spf', 'dkim', 'dmarc', 'dns'],
    settings: [
      {
        anchor: 'remetente',
        label: msg`Remetente dos e-mails`,
        keywords: [msg`nome do remetente`, msg`resposta`],
        save: 'save',
      },
    ],
  },
  '/dashboard/settings/nfse': {
    icon: ReceiptTextIcon,
    description: msg`Os dados fiscais para emitir a NFS-e do laboratório`,
    keywords: [
      msg`nota fiscal de serviço`,
      msg`nota fiscal`,
      'nfse',
      'dps',
      'iss',
      msg`códigos fiscais`,
      msg`simples nacional`,
    ],
    settings: [
      {
        anchor: 'identificacao-fiscal',
        label: msg`Identificação fiscal`,
        keywords: ['cnpj', msg`inscrição municipal`],
        save: 'save',
        regulated: true,
      },
      {
        anchor: 'regime-tributario',
        label: msg`Regime tributário`,
        keywords: [msg`simples nacional`, 'mei'],
        save: 'save',
        regulated: true,
      },
      {
        anchor: 'certificado-digital',
        label: msg`Certificado digital`,
        keywords: ['a1', 'pfx', 'icp-brasil'],
        save: 'action',
        regulated: true,
      },
      {
        anchor: 'emissao',
        label: msg`Emissão`,
        keywords: [msg`série`, msg`homologação`, msg`produção`],
        save: 'save',
        regulated: true,
      },
      {
        anchor: 'codigos-fiscais',
        label: msg`Códigos fiscais dos serviços`,
        keywords: ['nbs', 'iss', msg`serviços`],
        save: 'action',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/taxes': {
    icon: PercentIcon,
    description: msg`Registros fiscais e menções legais dos documentos de cobrança`,
    keywords: [
      msg`imposto`,
      'vat',
      'iva',
      'gst',
      'hst',
      'qst',
      'pst',
      'sales tax',
      msg`autoliquidação`,
      msg`isenção`,
    ],
    settings: [
      {
        anchor: 'registros',
        label: msg`Registros fiscais`,
        keywords: [msg`alíquota`, msg`estado`, msg`província`],
        save: 'action',
        regulated: true,
      },
      {
        anchor: 'mencoes',
        label: msg`Menções legais`,
        keywords: [msg`autoliquidação`, msg`multa por atraso`],
        save: 'save',
        regulated: true,
      },
    ],
  },
  '/dashboard/settings/integrations': {
    icon: PlugIcon,
    description: msg`Conta Azul, Omie e outros sistemas`,
    withoutModule: {
      module: 'brazilianErp',
      description: msg`Conectores HTTP com o ERP do laboratório`,
    },
    keywords: [
      'conta azul',
      'omie',
      'erp',
      msg`conector`,
      'webhook',
      msg`financeiro`,
      msg`divergências`,
      'drift',
      msg`sincronização`,
    ],
    settings: [],
  },
  '/dashboard/settings/danger': {
    icon: OctagonAlertIcon,
    description: msg`Sair de todos os dispositivos e excluir o laboratório`,
    keywords: [
      msg`excluir laboratório`,
      msg`apagar`,
      msg`remover`,
      msg`revogar`,
    ],
    settings: [],
  },
}

export function settingsPageDescription(
  definition: SettingsPageDefinition,
  hiddenModules: ReadonlyArray<CountryModule>,
): MessageDescriptor {
  return definition.withoutModule &&
    hiddenModules.includes(definition.withoutModule.module)
    ? definition.withoutModule.description
    : definition.description
}
