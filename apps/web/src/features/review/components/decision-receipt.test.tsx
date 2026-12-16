// @vitest-environment jsdom
import type { ComponentProps } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Link = { data: string | undefined; isError: boolean }
const queries: { detail: { data: unknown }; link: Link } = vi.hoisted(() => ({
  detail: { data: undefined },
  link: { data: undefined, isError: false },
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, ...props }: ComponentProps<'a'> & { to: string }) => (
    <a href={to} {...props} />
  ),
}))
vi.mock('@/features/jobs/queries', () => ({
  useJobDetailData: () => queries.detail,
  useJobCertificateDownloadUrlData: ({ enabled }: { enabled: boolean }) =>
    enabled ? queries.link : { data: undefined, isError: false },
}))
vi.mock('@/features/jobs/components/certificate-preview', () => ({
  CertificatePreview: ({ job }: { job: { jobId: string } }) => (
    <div data-testid="certificate-preview">{job.jobId}</div>
  ),
}))

const { DecisionReceipt } = await import('./decision-receipt')

const decision = {
  code: 'CAL-0001',
  publicId: 'job-public',
  outcome: 'approved' as const,
  status: 'GENERATING_PDF' as const,
  next: 'CAL-0002',
}

beforeEach(() => {
  queries.detail = { data: undefined }
  queries.link = { data: undefined, isError: false }
})
afterEach(cleanup)

describe('DecisionReceipt', () => {
  it('while the PDF renders: says nobody has to wait, shows no certificate', () => {
    queries.detail = {
      data: {
        id: 1,
        jobId: 'CAL-0001',
        status: 'GENERATING_PDF',
        certificateUrl: null,
      },
    }
    render(<DecisionReceipt decision={decision} onDismiss={() => {}} />)
    expect(
      screen.getByText(/Você pode seguir para a próxima ou sair/),
    ).toBeTruthy()
    expect(screen.queryByTestId('certificate-preview')).toBeNull()
    expect(screen.queryByText('Baixar PDF')).toBeNull()
  })

  it('once the server says APPROVED with a signed PDF: thumbnail and "Baixar PDF"', () => {
    queries.detail = {
      data: {
        id: 1,
        jobId: 'CAL-0001',
        status: 'APPROVED',
        certificateUrl: 'org/cal-0001.pdf',
        certificateSigned: true,
      },
    }
    queries.link = { data: 'https://files.test/cal-0001.pdf', isError: false }
    render(<DecisionReceipt decision={decision} onDismiss={() => {}} />)
    expect(
      screen.getByText('Certificado pronto: emitido e assinado.'),
    ).toBeTruthy()
    expect(screen.getByTestId('certificate-preview').textContent).toBe(
      'CAL-0001',
    )
    expect(
      screen.getByText('Baixar PDF').closest('a')?.getAttribute('href'),
    ).toBe('https://files.test/cal-0001.pdf')
  })

  it('never claims a signature the PDF does not carry', () => {
    queries.detail = {
      data: {
        id: 1,
        jobId: 'CAL-0001',
        status: 'APPROVED',
        certificateUrl: 'org/cal-0001.pdf',
        certificateSigned: false,
      },
    }
    queries.link = { data: 'https://files.test/cal-0001.pdf', isError: false }
    render(<DecisionReceipt decision={decision} onDismiss={() => {}} />)
    expect(
      screen.getByText('Certificado pronto: emitido sem assinatura digital.'),
    ).toBeTruthy()
    expect(screen.queryByText(/assinado/)).toBeNull()
  })

  it('a PDF link that fails leaves the preview out instead of a broken thumbnail', () => {
    queries.detail = {
      data: {
        id: 1,
        jobId: 'CAL-0001',
        status: 'APPROVED',
        certificateUrl: 'org/cal-0001.pdf',
        certificateSigned: true,
      },
    }
    queries.link = { data: undefined, isError: true }
    render(<DecisionReceipt decision={decision} onDismiss={() => {}} />)
    expect(
      screen.getByText('Certificado pronto: emitido e assinado.'),
    ).toBeTruthy()
    expect(screen.queryByTestId('certificate-preview')).toBeNull()
    expect(screen.queryByText('Baixar PDF')).toBeNull()
  })
})
