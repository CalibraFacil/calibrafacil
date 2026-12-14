import type {
  CompetenceListItem,
  CompetencesMatrixResponse,
  TrainingRecordListItem,
  TrainingType as ContractTrainingType,
} from '@calibra-facil/contracts'
import type { CompetenceStatus } from '@calibra-facil/schemas/machines'

export type { CompetenceStatus }

export type CompetenceRow = CompetenceListItem
export type CompetencesMatrixData = CompetencesMatrixResponse
export type TrainingType = ContractTrainingType
export type AssignableTrainingRecord = TrainingRecordListItem

export type CompetencesListQueryInput = {
  organizationId: string
  page: number
  limit: number
  statusFilter: CompetenceStatus | ''
}
