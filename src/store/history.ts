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
  // 同 pathname 快速路径：末位已是当前路径时直接返回原数组，保持引用稳定，
  // 重复路由事件不再让订阅 historyList 的组件无谓重渲染（去重本就按 pathname，
  // 保留旧 Location 对象与既有语义一致）
  if (list.at(-1)?.pathname === next.pathname) return list
  const deduped = list.filter((item) => item.pathname !== next.pathname)
  return [...deduped, next].slice(-HISTORY_LIMIT)
}
