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

/**
 * 资源缓存状态快照。
 * 当前先服务纹理层，并为模型层预留统一 acquire/release 入口。
 */
export interface AssetCacheState {
  totalEntryCount: number
  textureEntryCount: number
  modelEntryCount: number
  environmentEntryCount: number
}

/**
 * 提供最小 URL 资源缓存与引用计数能力。
 */
export class AssetCacheManager {
  private readonly entries = new Map<string, AssetCacheEntry<any>>()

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

          if (entry.refCount === 0) {
            this.disposeEntry(entry)
            this.entries.delete(cacheKey)
          }

          return value
        })
        .catch((error) => {
          this.entries.delete(cacheKey)
          throw error
        }),
    }

    this.entries.set(cacheKey, entry)
    return entry.promise
  }

  public release(kind: AssetCacheResourceKind, url: string): void {
    const cacheKey = this.toCacheKey(kind, url)
    const entry = this.entries.get(cacheKey)

    if (!entry) {
      return
    }

    entry.refCount = Math.max(0, entry.refCount - 1)

    if (entry.refCount > 0) {
      return
    }

    if ('value' in entry) {
      this.disposeEntry(entry)
      this.entries.delete(cacheKey)
    }
  }

  public clear(): void {
    this.entries.forEach((entry) => {
      entry.refCount = 0

      if ('value' in entry) {
        this.disposeEntry(entry)
      }
    })

    this.entries.clear()
  }

  public dispose(): void {
    this.clear()
  }

  public getState(): Readonly<AssetCacheState> {
    let textureEntryCount = 0
    let modelEntryCount = 0
    let environmentEntryCount = 0

    this.entries.forEach((entry) => {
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

    return {
      totalEntryCount: this.entries.size,
      textureEntryCount,
      modelEntryCount,
      environmentEntryCount,
    }
  }

  private disposeEntry<TValue>(entry: AssetCacheEntry<TValue>): void {
    if (entry.disposer && 'value' in entry) {
      entry.disposer(entry.value as TValue)
    }
  }

  private toCacheKey(kind: AssetCacheResourceKind, url: string): string {
    return `${kind}:${url}`
  }
}
