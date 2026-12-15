export const markKeys = {
  all: ['marks'] as const,
  overview: ['marks', 'overview'] as const,
  lots: (markType: string) => ['marks', 'lots', markType] as const,
  lot: (publicId: string) => ['marks', 'lot', publicId] as const,
  job: (kind: string, id: number) => ['marks', 'job', kind, id] as const,
  accountability: (status: string) =>
    ['marks', 'accountability', status] as const,
  accountabilityItem: (publicId: string) =>
    ['marks', 'accountability-item', publicId] as const,
  notices: (status: string) => ['marks', 'notices', status] as const,
  technicians: ['marks', 'technicians'] as const,
  deliveryWarnings: (serviceOrderId: number) =>
    ['marks', 'delivery-warnings', serviceOrderId] as const,
}
