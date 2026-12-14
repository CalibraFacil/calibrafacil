import { useRef } from 'react'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'

export function useDebouncedCallback<T>(
  callback: (value: T) => void,
  delay: number,
) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const cancel = () => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
  }

  useMountEffect(() => cancel)

  return {
    call: (value: T) => {
      cancel()
      timer.current = setTimeout(() => {
        timer.current = null
        callback(value)
      }, delay)
    },
    flush: (value: T) => {
      cancel()
      callback(value)
    },
    cancel,
  }
}
