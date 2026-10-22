/**
 * 当前资源缓存支持的资源类别。
 */
export type AssetCacheResourceKind = 'model' | 'texture' | 'environment'

type AssetDisposer<TValue> = (value: TValue) => void

interface AssetCacheEntry<TValue> {
  kind: AssetCacheResourceKind
  url: string
  refCount: number
  promise: Promise<TValue>
  disposer?: AssetDisposer<TValue>
  value?: TValue
}

interface AssetFailureEntry {
  kind: AssetCacheResourceKind
  url: string
  failureCount: number
  lastFailedAt: number
}

/**
 * 资源缓存状态快照。
 * 当前先服务纹理层，并为模型层预留统一 acquire/release 入口。
 */
export interface AssetCacheState {
  totalEntryCount: number
  textureEntryCount: number
  modelEntryCount: number
  environmentEntryCount: number
  pendingEntryCount: number
  failedEntryCount: number
  failedTextureEntryCount: number
  failedModelEntryCount: number
  failedEnvironmentEntryCount: number
}

/**
 * 提供最小 URL 资源缓存、引用计数与失败记录能力。
 */
export class AssetCacheManager {
  private readonly entries = new Map<string, AssetCacheEntry<any>>()
  private readonly failures = new Map<string, AssetFailureEntry>()

  public async acquire<TValue>(
    kind: AssetCacheResourceKind,
    url: string,
    loader: () => Promise<TValue>,
    disposer?: AssetDisposer<TValue>
  ): Promise<TValue> {
    const cacheKey = this.toCacheKey(kind, url)
    const existingEntry = this.entries.get(cacheKey) as AssetCacheEntry<TValue> | undefined

    if (existingEntry) {
      existingEntry.refCount += 1
      return existingEntry.promise
    }

    const entry: AssetCacheEntry<TValue> = {
      kind,
      url,
      refCount: 1,
      disposer,
      promise: Promise.resolve()
        .then(loader)
        .then((value) => {
          entry.value = value
          if (this.entries.get(cacheKey) === entry) {
            this.failures.delete(cacheKey)
          }

          if (entry.refCount === 0) {
            if (this.entries.get(cacheKey) === entry) {
              this.entries.delete(cacheKey)
            }
            this.disposeEntry(entry)
          }

          return value
        })
        .catch((error) => {
          // clear() can be followed by a fresh request for the same URL while
          // this promise is still pending. A stale completion owns only entry.
          if (this.entries.get(cacheKey) === entry) {
            this.recordFailure(kind, url)
            this.entries.delete(cacheKey)
          }
          throw error
        }),
    }

    this.entries.set(cacheKey, entry)
    return entry.promise
  }

  public release(kind: AssetCacheResourceKind, url: string, expectedValue?: unknown): void {
    const cacheKey = this.toCacheKey(kind, url)
    const entry = this.entries.get(cacheKey)

    if (!entry) {
      return
    }

    if (arguments.length >= 3 && (!('value' in entry) || entry.value !== expectedValue)) {
      return
    }

    entry.refCount = Math.max(0, entry.refCount - 1)

    if (entry.refCount > 0) {
      return
    }

    if ('value' in entry) {
      this.entries.delete(cacheKey)
      this.disposeEntry(entry)
    }
  }

  public clear(): void {
    const entries = [...this.entries.values()]
    entries.forEach((entry) => { entry.refCount = 0 })
    // Detach before user disposers run: a reentrant acquire owns a new entry.
    this.entries.clear()
    this.failures.clear()
    const errors: unknown[] = []
    entries.forEach((entry) => {
      try { this.disposeEntry(entry) } catch (error) { errors.push(error) }
    })
    if (errors.length) {
      throw Object.assign(new Error(`Failed to dispose ${errors.length} cached resource(s).`), {
        errors, cause: errors[0],
      })
    }
  }

  public dispose(): void {
    this.clear()
  }

  public getState(): Readonly<AssetCacheState> {
    let textureEntryCount = 0
    let modelEntryCount = 0
    let environmentEntryCount = 0
    let pendingEntryCount = 0
    let failedTextureEntryCount = 0
    let failedModelEntryCount = 0
    let failedEnvironmentEntryCount = 0

    this.entries.forEach((entry) => {
      if (!('value' in entry)) {
        pendingEntryCount += 1
      }

      if (entry.kind === 'texture') {
        textureEntryCount += 1
        return
      }

      if (entry.kind === 'model') {
        modelEntryCount += 1
        return
      }

      if (entry.kind === 'environment') {
        environmentEntryCount += 1
      }
    })

    this.failures.forEach((entry) => {
      if (entry.kind === 'texture') {
        failedTextureEntryCount += 1
        return
      }

      if (entry.kind === 'model') {
        failedModelEntryCount += 1
        return
      }

      if (entry.kind === 'environment') {
        failedEnvironmentEntryCount += 1
      }
    })

    return {
      totalEntryCount: this.entries.size,
      textureEntryCount,
      modelEntryCount,
      environmentEntryCount,
      pendingEntryCount,
      failedEntryCount: this.failures.size,
      failedTextureEntryCount,
      failedModelEntryCount,
      failedEnvironmentEntryCount,
    }
  }

  public getFailureState(
    kind: AssetCacheResourceKind,
    url: string
  ): Readonly<AssetFailureEntry> | null {
    const failureEntry = this.failures.get(this.toCacheKey(kind, url))

    if (!failureEntry) {
      return null
    }

    return { ...failureEntry }
  }

  public clearFailure(kind: AssetCacheResourceKind, url: string): void {
    this.failures.delete(this.toCacheKey(kind, url))
  }

  private disposeEntry<TValue>(entry: AssetCacheEntry<TValue>): void {
    if (entry.disposer && 'value' in entry) {
      const value = entry.value as TValue
      delete entry.value
      entry.disposer(value)
    }
  }

  private recordFailure(kind: AssetCacheResourceKind, url: string): void {
    const cacheKey = this.toCacheKey(kind, url)
    const existingFailure = this.failures.get(cacheKey)

    if (!existingFailure) {
      this.failures.set(cacheKey, {
        kind,
        url,
        failureCount: 1,
        lastFailedAt: Date.now(),
      })
      return
    }

    this.failures.set(cacheKey, {
      ...existingFailure,
      failureCount: existingFailure.failureCount + 1,
      lastFailedAt: Date.now(),
    })
  }

  private toCacheKey(kind: AssetCacheResourceKind, url: string): string {
    return `${kind}:${url}`
  }
}
