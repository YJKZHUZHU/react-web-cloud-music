/** @format */

import {create} from "zustand"
import {persist, createJSONStorage, devtools, subscribeWithSelector} from "zustand/middleware"

interface Actions {}

interface Props {
  historyList: Location[]
}

export const useHistoryStore = create<Props & Actions>()(
  devtools(
    persist(
      subscribeWithSelector((set, get) => ({
        historyList: []
      })),
      {
        name: "historyStore",
        storage: createJSONStorage(() => sessionStorage) // (optional) by default, 'localStorage' is used
      }
    ),
    {
      name: "historyStore"
    }
  )
)

/**
 * 只保留最新一条同 pathname 的记录，并把该记录移到末尾，
 * 这样 historyList.at(-1) 恒等于当前位置；上限 50 条，避免无限增长后
 * 每次路由变更都把整个数组重新序列化写进 sessionStorage。
 */
export const HISTORY_LIMIT = 50

export const pushHistory = (list: Location[], next: Location): Location[] => {
  const deduped = list.filter((item) => item.pathname !== next.pathname)
  return [...deduped, next].slice(-HISTORY_LIMIT)
}
