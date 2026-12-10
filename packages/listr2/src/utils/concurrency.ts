// adapted from https://github.com/fabiospampinato/promise-concurrency-limiter
// with MIT license, since it is again ESM only
// a sequential list stops on the first failing case, while a concurrent list can drain its queue
interface QueueEntry {
  run: () => void
  cancel: () => void
}

export class Concurrency {
  private concurrency: number
  private count: number
  private queue: Set<QueueEntry>
  /**
   * Keep scheduling the queued tasks after one of them fails.
   *
   * A sequential list still stops on the first failure, since its queued tasks
   * have not started yet. A concurrent list drains its queue so the tasks that
   * are already competing for the same work are not silently lost.
   */
  private drain: boolean

  constructor(options: { concurrency: number; drain?: boolean }) {
    this.concurrency = options.concurrency
    this.count = 0
    this.queue = new Set()
    this.drain = options.drain ?? false
  }

  public add<T>(fn: () => Promise<T>): Promise<T> {
    if (this.count < this.concurrency) {
      return this.run(fn)
    }

    return new Promise<T>((resolve, reject) => {
      const entry: QueueEntry = {
        run: (): void => {
          this.queue.delete(entry)
          this.run(fn).then(resolve, reject)
        },
        cancel: (): void => {
          this.queue.delete(entry)
          // the task never started, so there is no value to return and no error to surface
          resolve(undefined as T)
        }
      }

      this.queue.add(entry)
    })
  }

  private flush(): void {
    for (const entry of this.queue) {
      if (this.count >= this.concurrency) {
        break
      }

      entry.run()
    }
  }

  private run<T>(fn: () => Promise<T>): Promise<T> {
    this.count++

    const promise = fn()

    const cleanup = (): void => {
      this.count--

      this.flush()
    }

    if (this.drain) {
      promise.then(cleanup, cleanup)
    } else {
      promise.then(cleanup, () => {
        this.cancelQueued()
        cleanup()
      })
    }

    return promise
  }

  private cancelQueued(): void {
    for (const entry of [...this.queue]) {
      entry.cancel()
    }
  }
}
