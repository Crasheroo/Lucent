import { useEffect, useRef, useState } from 'react'

export function useCountUp(target, duration = 700) {
  const [value, setValue] = useState(0)
  const rafRef = useRef(null)

  useEffect(() => {
    if (!target) return
    let startTime = null
    const to = target

    const tick = (timestamp) => {
      if (!startTime) startTime = timestamp
      const elapsed = timestamp - startTime
      const progress = Math.min(elapsed / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3) // easeOutCubic
      setValue(to * eased)
      if (progress < 1) rafRef.current = requestAnimationFrame(tick)
      else setValue(to)
    }

    rafRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafRef.current)
  }, []) // only on mount

  return target === 0 ? 0 : value
}
