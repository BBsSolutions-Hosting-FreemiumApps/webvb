import type { BillingGateway } from '../types'
import type { MockRuntime } from './runtime'

export function createMockBilling(rt: MockRuntime): BillingGateway {
  return {
    // TODO: [Agent Instruction] Billing. Create a hosted checkout session on the server (Stripe Checkout,
    // Mollie, or similar), redirect the browser to it, and unlock Pro only after the provider's webhook
    // confirms payment. The client must never decide that a payment succeeded.
    async createCheckout() {
      await rt.wait(900)
      return { status: 'succeeded', subscriptionId: 'sub_prototype' }
    },
  }
}
