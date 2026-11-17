import type { StageEvent } from '../../types/sandbox'

/** A sleep that rejects as soon as the signal aborts. */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    function onAbort() {
      clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export interface MockRuntime {
  wait(ms: number, signal?: AbortSignal): Promise<void>
  narrate(
    ctx: { signal?: AbortSignal; progress: (e: StageEvent) => void },
    steps: { stage: StageEvent['stage']; message: string; ms: number }[],
  ): Promise<void>
}

/**
 * Mock latency. `speed` scales every delay (1 = the pacing you see in the browser,
 * 0 = instant, used by tests). A real backend has no equivalent: its latency is real.
 */
export function createRuntime(speed = 1): MockRuntime {
  const wait = (ms: number, signal?: AbortSignal) => (speed === 0 ? Promise.resolve() : sleep(ms * speed, signal))
  return {
    wait,
    async narrate(ctx, steps) {
      for (const step of steps) {
        ctx.progress({ stage: step.stage, message: step.message })
        await wait(step.ms, ctx.signal)
      }
    },
  }
}
