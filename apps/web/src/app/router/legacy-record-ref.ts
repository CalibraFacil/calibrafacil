import { redirect } from '@tanstack/react-router'
import { isRecordPublicId } from '@calibra-facil/shared/route-identifiers'

export type RecordRefLoader = (ref: string) => Promise<{ publicId: string }>

type RouteLocation = {
  pathname: string
  searchStr: string
  hash: string
}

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

function decodedSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

export function pathWithRecordRef(
  pathname: string,
  ref: string,
  publicId: string,
): string | null {
  const segments = pathname.split('/')
  const index = segments.findIndex(
    (segment) => segment === ref || decodedSegment(segment) === ref,
  )
  if (index < 0) return null
  segments[index] = publicId
  return segments.join('/')
}

export async function redirectLegacyRecordRef({
  ref,
  load,
  location,
}: {
  ref: string
  load: RecordRefLoader
  location: RouteLocation
}): Promise<void> {
  const publicId = await publicIdForLegacyRef(ref, load)
  if (!publicId) return
  const pathname = pathWithRecordRef(location.pathname, ref, publicId)
  if (!pathname) return
  throw redirect({
    href: `${pathname}${location.searchStr}${location.hash ? `#${location.hash}` : ''}`,
    replace: true,
  })
}
