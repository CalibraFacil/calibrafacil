import { RefObject, useState } from 'react'

function useLazyRef<T>(fn: () => T) {
  const [ref] = useState<RefObject<T>>(() => {
    let value: T
    let initialized = false

    return {
      get current() {
        if (!initialized) {
          value = fn()
          initialized = true
        }

        return value
      },
    }
  })

  return ref
}

export { useLazyRef }
