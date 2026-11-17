import type { Services } from '../types'
import { createRuntime } from './runtime'
import { createMockLlm } from './mockLlm'
import { createMockHosting } from './mockHosting'
import { createMockEmail } from './mockEmail'
import { createMockBilling } from './mockBilling'

export interface MockOptions {
  /** 1 = browser pacing, 0 = instant (tests). */
  speed?: number
}

export function createMockServices({ speed = 1 }: MockOptions = {}): Services {
  const rt = createRuntime(speed)
  return {
    llm: createMockLlm(rt),
    hosting: createMockHosting(rt),
    email: createMockEmail(rt),
    billing: createMockBilling(rt),
  }
}
