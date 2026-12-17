/** @format */

import {
  createJSONStorage,
  type PersistStorage,
  type StateStorage,
  type StorageValue
} from "zustand/middleware"

interface Options {
  /** 与原生 JSON.parse 第二参一致，用于还原 Map 等特殊结构 */
  reviver?: (key: string, value: unknown) => unknown
  /** 与原生 JSON.stringify 第二参一致，用于序列化 Map 等特殊结构 */
  replacer?: (key: string, value: unknown) => unknown
  /** 节流窗口，默认 1000ms */
  wait?: number
}

/**
 * zustand 4.5 的 persist 在**每一次 set** 时都会调用 `storage.setItem`，
 * 而 `createJSONStorage` 把 `JSON.stringify` 放在 setItem 内部执行，
 * 也就是说每次 set 都会同步「序列化整个持久化子集 + 写 localStorage」。
 *
 * 对包含高频字段的 store（例如播放进度每 300ms set 一次），这会在主线程上
 * 反复序列化歌词 Map、播放历史等大对象，制造长任务并拖慢交互。
 *
 * 本工厂在 storage 这一层做节流：把序列化与写盘一起推迟，节流窗口内最多执行一次，
 * 并在页面隐藏 / 卸载前 flush，避免丢状态。
 *
 * 注意：middleware 里的 `partialize({ ...get() })` 仍会同步执行（无法从外部拦截），
 * 但那只是一次浅拷贝，成本远低于 stringify 大对象 + 同步写盘。
 *
 * @example
 * storage: createThrottledJSONStorage(() => localStorage, { wait: 1000 })
 */
export function createThrottledJSONStorage<S>(
  getStorage: () => StateStorage,
  {reviver, replacer, wait = 1000}: Options = {}
): PersistStorage<S> | undefined {
  const base = createJSONStorage<S>(getStorage, {reviver, replacer})
  if (!base) return base

  let timer: ReturnType<typeof setTimeout> | null = null
  let pending: {name: string; value: StorageValue<S>} | null = null
  // 上一次调度的持久化子集。播放进度这类高频 set 只改 partialize 之外的字段，
  // 子集内各字段引用都没变 —— 浅比较命中即可整次跳过 stringify + 写盘，
  // 否则节流窗口到期仍会把不变的 playHistory/lyric 全量序列化一遍。
  let lastState: S | null = null

  const isSameState = (prev: S, next: S): boolean => {
    if (prev === next) return true
    const a = prev as Record<string, unknown>
    const b = next as Record<string, unknown>
    const keys = Object.keys(a)
    if (keys.length !== Object.keys(b).length) return false
    return keys.every((key) => Object.is(a[key], b[key]))
  }

  const flush = () => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
    if (!pending) return
    const {name, value} = pending
    pending = null
    // 真正的 JSON.stringify + localStorage.setItem 发生在这里
    void base.setItem(name, value)
  }

  const schedule = (name: string, value: StorageValue<S>) => {
    // 持久化子集没变（例如只有播放进度在动）→ 不调度序列化与写盘
    if (lastState !== null && isSameState(lastState, value.state)) return
    lastState = value.state
    pending = {name, value}
    if (timer !== null) return
    timer = setTimeout(() => {
      timer = null
      flush()
    }, wait)
  }

  if (typeof window !== "undefined") {
    // 只挂一次，避免节流窗口内的写入在刷新/关闭标签页时丢失
    window.addEventListener("beforeunload", flush)
    window.addEventListener("pagehide", flush)
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush()
    })
  }

  return {
    getItem: (name) => base.getItem(name),
    setItem: (name, value) => schedule(name, value),
    removeItem: (name) => {
      pending = null
      lastState = null
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
      return base.removeItem(name)
    }
  }
}

export default createThrottledJSONStorage
