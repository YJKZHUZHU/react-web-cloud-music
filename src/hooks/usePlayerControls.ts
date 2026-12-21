/** @format */

/**
 * 上一首 / 下一首。
 *
 * 原先这段逻辑长在 Footer 里，播放内核（ReactPlayer）也长在 Footer 里。
 * 内核抽到 PlayerEngine 后，onEnded 要用「下一首」，底栏按钮也要用，
 * 两边不能各写一份，所以提到这里共用。
 */
import {useCallback} from "react"
import {message} from "antd"
import Utils from "@/help"
import useQueue from "./useQueue"
import {
  PlayerModeEnum,
  useGetSongInfo,
  usePlayerMode,
  useSongId,
  useSongUrl
} from "@/store/player"

enum PLAY_TYPE_ENUM {
  prev,
  next
}

const usePlayerControls = () => {
  const list = useQueue()
  const songId = useSongId()
  const songUrl = useSongUrl()
  const playerMode = usePlayerMode()
  const getSongInfo = useGetSongInfo()

  const play = useCallback(
    (type: PLAY_TYPE_ENUM) => {
      if (!songUrl) {
        return message.info("没有能播放的歌曲")
      }
      if (!list.length) {
        return message.info("暂无可播放的歌曲")
      }
      let newSongId: string | number = ""
      const index = Utils.findIndex(list, songId as number, playerMode)
      if (index === -1) {
        newSongId = list[0]["id"]
      } else if (+playerMode === PlayerModeEnum.random) {
        // 随机：findIndex 已在候选里随机取过一位
        newSongId = list[index]["id"]
      } else if (type === PLAY_TYPE_ENUM.prev) {
        newSongId = index === 0 ? list[list.length - 1]["id"] : list[index - 1]["id"]
      } else {
        newSongId = index === list.length - 1 ? list[0]["id"] : list[index + 1]["id"]
      }
      getSongInfo(Number(newSongId))
    },
    [list, songId, songUrl, playerMode, getSongInfo]
  )

  const playPrev = useCallback(() => play(PLAY_TYPE_ENUM.prev), [play])
  const playNext = useCallback(() => play(PLAY_TYPE_ENUM.next), [play])

  return {playPrev, playNext}
}

export default usePlayerControls