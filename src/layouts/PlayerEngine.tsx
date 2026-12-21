/** @format */

/**
 * 播放内核。
 *
 * ReactPlayer 原先长在 Footer 里，playRef 也只有 Footer 拿得到。
 * 歌词点击跳转、唱针拖拽、进度条都要 seek，却都够不着那个 ref——
 * 把内核提到布局层常驻，UI 只通过 store 的 seekRequest 下指令，
 * 这样任何一处 UI 拆走 / 隐藏都不会断音，也不会出现第二个播放实例。
 */
import {memo, useEffect, useRef} from "react"
import ReactPlayer from "react-player"
import {usePlayerControls} from "@/hooks"
import usePlayerHotkeys from "@/hooks/usePlayerHotkeys"
import {
  IPlayerObj,
  PlayerModeEnum,
  useGetSongInfo,
  useIsPlay,
  usePlayerMode,
  usePlayerRate,
  useSeekRequest,
  useSetPlayerObj,
  useSongId,
  useSongUrl,
  useVolum
} from "@/store/player"

const PlayerEngine = memo(() => {
  const playRef = useRef<ReactPlayer>(null)
  const songUrl = useSongUrl()
  const songId = useSongId()
  const isPlay = useIsPlay()
  const volum = useVolum()
  const playerRate = usePlayerRate()
  const playerMode = usePlayerMode()
  const setPlayerObj = useSetPlayerObj()
  const getSongInfo = useGetSongInfo()
  const seekRequest = useSeekRequest()
  const {playNext, playPrev} = usePlayerControls()
  usePlayerHotkeys({playPrev, playNext})

  const onProgress = (state: IPlayerObj) => {
    setPlayerObj(state)
  }

  const onEnded = () => {
    const player = playRef.current
    if (!player) return
    const {getSecondsLoaded, getCurrentTime} = player
    if (parseInt(String(getSecondsLoaded()), 10) === parseInt(String(getCurrentTime()), 10)) {
      // 单曲循环
      if (playerMode === PlayerModeEnum.cycle) {
        return getSongInfo(songId)
      }
      playNext()
    }
  }

  // seekRequest 每次都是新对象，按引用变化消费；同一时间点重复 seek 也能生效
  useEffect(() => {
    if (!seekRequest) return
    playRef.current?.seekTo(seekRequest.time)
  }, [seekRequest])

  return (
    <ReactPlayer
      playsinline
      url={songUrl}
      playing={isPlay}
      style={{display: "none"}}
      volume={volum / 100}
      playbackRate={playerRate}
      onProgress={onProgress}
      onEnded={onEnded}
      loop={playerMode === PlayerModeEnum.cycle}
      progressInterval={300}
      ref={playRef}
    />
  )
})
PlayerEngine.displayName = "PlayerEngine"

export default PlayerEngine