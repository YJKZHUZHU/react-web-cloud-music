export enum EnumLocalStorage {
  cookie = "cookie", // 登录凭证
  userId = "userId", // 用户ID
  visitor = "visitor", // 是否游客
  login = "login", // 是否登录
}

export const setItem = (key: EnumLocalStorage, value: string | boolean | number) =>
  window.localStorage.setItem(key, String(value))

export const removeItem = (key: EnumLocalStorage) => window.localStorage.removeItem(key)

export const getItem = (key: EnumLocalStorage) => {
  const result = window.localStorage.getItem(key)
  if ([EnumLocalStorage.visitor, EnumLocalStorage.login].includes(key)) {
    if (result !== null) {
      return result === "true"
    }
    return result
  }
  return result
}

// 是否是游客
export const visitor = () => getItem(EnumLocalStorage.visitor) as boolean

export const login = () => getItem(EnumLocalStorage.login) as boolean

export const setLoginCache = (
  visitor?: boolean,
  login?: boolean,
  userId?: string | number,
  cookie?: string
) => {
  visitor !== undefined && setItem(EnumLocalStorage.visitor, visitor)
  login !== undefined && setItem(EnumLocalStorage.login, login)
  userId !== undefined && setItem(EnumLocalStorage.userId, userId)
  cookie !== undefined && setItem(EnumLocalStorage.cookie, cookie)
}

export const removeLoginCache = () => {
  removeItem(EnumLocalStorage.cookie)
  removeItem(EnumLocalStorage.login)
  removeItem(EnumLocalStorage.userId)
  removeItem(EnumLocalStorage.visitor)
}

/**
 * —— 清除本地缓存 ——
 *
 * 下面的 key 是各 zustand persist store 的落盘键（= persist 的 name）。清「数据缓存」时
 * 只删这些，**保留**登录态（loginStore / cookie / userId / login / visitor）和主题偏好
 * （dy-theme）——否则清缓存会顺带把用户登出、外观重置，体验很差。
 *
 * ⚠️ 新增或改名某个 persist store 时，记得同步这里的清单，否则那部分缓存清不掉。
 */
const LOCAL_CACHE_KEYS = [
  "playStore", // 播放器：队列 / 播放历史 / 歌词 / 进度
  "userStore",
  "searchStore",
  "topStore",
  "songListStore",
  "personalRecommendationStore",
  "playlistDetailStore",
  "MVStore",
  "videoStore",
  "historyStore" // app store（localStorage 侧）
]
const SESSION_CACHE_KEYS = ["latestMusicStore", "historyStore"] // history store（sessionStorage 侧）

const readSize = (storage: Storage, keys: string[]): number => {
  let bytes = 0
  for (const key of keys) {
    try {
      bytes += storage.getItem(key)?.length ?? 0
    } catch {
      // 隐私模式 / 配额异常等读取失败，跳过该 key
    }
  }
  return bytes
}

/** 估算本地数据缓存占用（字节） */
export const getCacheBytes = (): number => {
  if (typeof window === "undefined") return 0
  return readSize(localStorage, LOCAL_CACHE_KEYS) + readSize(sessionStorage, SESSION_CACHE_KEYS)
}

/** 清除本地数据缓存（不含登录态与主题），返回释放的字节数 */
export const clearAppCache = (): number => {
  const bytes = getCacheBytes()
  for (const key of LOCAL_CACHE_KEYS) {
    try {
      localStorage.removeItem(key)
    } catch {
      // ignore
    }
  }
  for (const key of SESSION_CACHE_KEYS) {
    try {
      sessionStorage.removeItem(key)
    } catch {
      // ignore
    }
  }
  return bytes
}

/** 字节数格式化：B / KB / MB */
export const formatBytes = (n: number): string => {
  if (!n || n <= 0) return "0 B"
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}
