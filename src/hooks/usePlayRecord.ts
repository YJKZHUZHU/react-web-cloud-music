/** @format */

import {useMemo} from "react"
import {usePlayRecord as usePlayRecordStore, usePlayHistory} from "@/store/player"
import { useAllPlayRecord } from "@/store/user"

const usePlayRecord = () => {

  const playRecord = usePlayRecordStore()
  const playHistory = usePlayHistory()
  const allPlayRecord = useAllPlayRecord()

  // 直接派生，不再用 state+effect 镜像 store：镜像会晚一帧才更新，
  // 且旧实现三个来源都为空时不清 list，残留上一份数据。
  // 返回保持 any[]：三个来源元素结构不同（allPlayRecord 项无顶层 id），与旧返回一致
  return useMemo<any[]>(() => {
    if (playRecord.length !== 0) return playRecord
    if (playHistory.length !== 0) return playHistory
    return allPlayRecord
  }, [playRecord, playHistory, allPlayRecord])
}
export default usePlayRecord
