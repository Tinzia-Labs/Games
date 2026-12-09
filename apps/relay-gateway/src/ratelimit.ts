/** Token-bucket rate limiting, per key (an IP, a connection). */

export class TokenBucket {
  private tokens: number
  private last: number

  constructor(
    private readonly ratePerSec: number,
    private readonly burst: number,
    now: number,
  ) {
    this.tokens = burst
    this.last = now
  }

  take(now: number, cost = 1): boolean {
    const elapsed = Math.max(0, now - this.last) / 1000
    this.last = now
    this.tokens = Math.min(this.burst, this.tokens + elapsed * this.ratePerSec)
    if (this.tokens < cost) return false
    this.tokens -= cost
    return true
  }
}

/** A bounded map of buckets keyed by e.g. client IP; idle buckets are swept. */
export class KeyedLimiter {
  private buckets = new Map<string, { b: TokenBucket; seen: number }>()

  constructor(
    private readonly ratePerSec: number,
    private readonly burst: number,
    private readonly maxKeys = 50_000,
  ) {}

  take(key: string, now: number, cost = 1): boolean {
    let e = this.buckets.get(key)
    if (!e) {
      if (this.buckets.size >= this.maxKeys) this.sweep(now, 0)
      e = { b: new TokenBucket(this.ratePerSec, this.burst, now), seen: now }
      this.buckets.set(key, e)
    }
    e.seen = now
    return e.b.take(now, cost)
  }

  /** Forget buckets idle for longer than it takes to refill completely. */
  sweep(now: number, idleMs = (this.burst / this.ratePerSec) * 1000 + 60_000): void {
    for (const [k, e] of this.buckets) if (now - e.seen > idleMs) this.buckets.delete(k)
  }
}
