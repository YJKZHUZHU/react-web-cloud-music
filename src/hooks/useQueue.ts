/** @format */

import {useMemo} from "react"
import {useQueue as useQueueStore} from "@/store/player"
import {useAllPlayRecord} from "@/store/user"

/**
 * 上下首用的播放列表。
 *
 * 兜底链从「queue → playHistory → allPlayRecord」改成「queue → allPlayRecord」：
 * playHistory 现在是纯历史，用它决定下一首会让「接下来播放」和实际播放顺序对不上
 * （历史是播放过的累积，不是队列）。队列空时退到服务端播放记录，保证仍有歌可播。
 *
 * 直接派生，不用 state+effect 镜像 store：镜像会晚一帧才更新。
 * 返回保持 any[]：两个来源元素结构不同（allPlayRecord 项无顶层 id）。
 */
const useQueue = () => {
  const queue = useQueueStore()
  const allPlayRecord = useAllPlayRecord()

  return useMemo<any[]>(
    () => (queue.length !== 0 ? queue : allPlayRecord),
    [queue, allPlayRecord]
  )
}

export default useQueue