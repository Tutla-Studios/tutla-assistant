export const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

/** Remembers when something may happen again. Forgets what is over once it holds more than `max` keys. */
export class Cooldowns {
  private readonly until = new Map<string, number>()

  constructor(private readonly max = 5000) {}

  /** Milliseconds left. 0 when it may happen now. */
  left(key: string): number {
    return Math.max(0, (this.until.get(key) ?? 0) - Date.now())
  }

  start(key: string, ms: number): void {
    const now = Date.now()
    this.until.set(key, now + ms)
    if (this.until.size > this.max) for (const [k, until] of this.until) if (until <= now) this.until.delete(k)
  }
}
