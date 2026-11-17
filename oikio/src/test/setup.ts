import '@testing-library/jest-dom/vitest'

// jsdom has no layout engine. Stub the few browser APIs the app calls so tests exercise behaviour, not the environment.
Element.prototype.scrollTo = (() => {}) as typeof Element.prototype.scrollTo
Element.prototype.scrollIntoView = () => {}
window.scrollTo = (() => {}) as typeof window.scrollTo

// Everything counts as "in view", so scroll-triggered animations settle immediately.
class InstantIntersectionObserver implements IntersectionObserver {
  readonly root = null
  readonly rootMargin = ''
  readonly thresholds: readonly number[] = []
  constructor(private callback: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.callback([{ isIntersecting: true, intersectionRatio: 1, target } as IntersectionObserverEntry], this)
  }
  unobserve() {}
  disconnect() {}
  takeRecords(): IntersectionObserverEntry[] {
    return []
  }
}
globalThis.IntersectionObserver = InstantIntersectionObserver
