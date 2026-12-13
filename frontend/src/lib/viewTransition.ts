import { flushSync } from 'react-dom'

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { finished: Promise<void> }
}

/**
 * Jalankan pembaruan DOM di dalam View Transition API jika didukung dan
 * pengguna tidak mengaktifkan prefers-reduced-motion.
 */
export function runViewTransition(update: () => void, onFinished?: () => void) {
  const doc = document as ViewTransitionDocument
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  if (!doc.startViewTransition || reduced) {
    update()
    if (onFinished) requestAnimationFrame(onFinished)
    return
  }

  const transition = doc.startViewTransition(() => {
    flushSync(update)
  })
  if (onFinished) {
    void transition.finished.finally(onFinished)
  }
}

