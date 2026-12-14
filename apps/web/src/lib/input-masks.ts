import type {
  MaskitoMaskExpression,
  MaskitoOptions,
  MaskitoPostprocessor,
} from '@maskito/core'

const digit = /\d/
const optionalDigit = /\d?/
const alnum = /[0-9a-zA-Z]/
const cnpjMaskPattern: MaskitoMaskExpression = [
  alnum,
  alnum,
  '.',
  alnum,
  alnum,
  alnum,
  '.',
  alnum,
  alnum,
  alnum,
  '/',
  alnum,
  alnum,
  alnum,
  alnum,
  '-',
  digit,
  digit,
]
const cpfMaskPattern: MaskitoMaskExpression = [
  digit,
  digit,
  digit,
  '.',
  digit,
  digit,
  digit,
  '.',
  digit,
  digit,
  digit,
  '-',
  digit,
  digit,
]

const upperCase: MaskitoPostprocessor = ({ value, selection }) => ({
  value: value.toUpperCase(),
  selection,
})

export const cepMask: MaskitoOptions = {
  mask: [digit, digit, digit, digit, digit, '-', digit, digit, digit],
}

export const cnpjMask: MaskitoOptions = {
  mask: cnpjMaskPattern,
  postprocessors: [upperCase],
}

export const cpfCnpjMask: MaskitoOptions = {
  mask: ({ value }) => {
    const raw = value.replace(/[^0-9a-zA-Z]/g, '')
    return /[a-zA-Z]/.test(raw) || raw.length > 11
      ? cnpjMaskPattern
      : cpfMaskPattern
  },
  postprocessors: [upperCase],
}

export const brazilPhoneMask: MaskitoOptions = {
  mask: ({ value }) =>
    value.replace(/\D/g, '').length > 10
      ? [
          '(',
          digit,
          digit,
          ')',
          ' ',
          digit,
          digit,
          digit,
          digit,
          digit,
          '-',
          digit,
          digit,
          digit,
          digit,
        ]
      : [
          '(',
          digit,
          digit,
          ')',
          ' ',
          digit,
          digit,
          digit,
          digit,
          '-',
          digit,
          digit,
          digit,
          digit,
          optionalDigit,
        ],
}
