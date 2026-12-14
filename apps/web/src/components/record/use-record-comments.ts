import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'

import type { RecordComment } from '@calibra-facil/contracts'
import type { RecordCommentType } from '@calibra-facil/shared/record-comments'
import { toast } from '@calibra-facil/ui/toast-facade'

import { recordCommentKeys } from '@/lib/query-keys'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import { calibraApi } from '@/utils/api'

const NO_COMMENTS: ReadonlyArray<RecordComment> = []

export function useRecordComments(
  recordType: RecordCommentType,
  recordId: number,
  onPublished?: () => void,
) {
  const queryClient = useQueryClient()
  const availability = useOperationAvailability('recordComments', 'list')
  const queryKey = recordCommentKeys.list(recordType, recordId)
  const query = useQuery({
    queryKey,
    queryFn: () =>
      calibraApi.recordComments.list({ params: { recordType, recordId } }),
    enabled: availability.available,
  })
  const publish = useMutation({
    mutationFn: (body: string) =>
      calibraApi.recordComments.create({
        params: { recordType, recordId },
        body: { body },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey })
      onPublished?.()
    },
    onError: (error) => {
      toast.error(error.message || t`Não foi possível publicar o comentário.`)
    },
  })
  return {
    available: availability.available,
    unavailableMessage: availability.available ? null : availability.message,
    comments: query.data?.data ?? NO_COMMENTS,
    isLoading: query.isLoading,
    error: query.error,
    pending: publish.isPending,
    publish: async (body: string) => {
      try {
        await publish.mutateAsync(body)
        return true
      } catch {
        return false
      }
    },
  }
}
