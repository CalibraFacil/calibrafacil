import { isRecordPublicId } from '@calibra-facil/shared/route-identifiers'

export type RecordRefLoader = (ref: string) => Promise<{ publicId: string }>

export async function publicIdForLegacyRef(
  ref: string,
  load: RecordRefLoader,
): Promise<string | null> {
  if (isRecordPublicId(ref)) return null
  try {
    const { publicId } = await load(ref)
    return isRecordPublicId(publicId) && publicId !== ref ? publicId : null
  } catch {
    return null
  }
}
