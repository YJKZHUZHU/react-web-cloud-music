/** @format */

/**
 * 播放器快捷键。
 *
 * 刻意不用 ⌘← / ⌘→ / ⌘L：在浏览器里它们分别是历史后退 / 前进 / 聚焦地址栏，
 * 属于浏览器保留组合，页面 preventDefault 拦不住，绑了只会和浏览器打架。
 * 所以改用单键，并且带任何修饰键时一律放行给浏览器。
 *
 * 挂在 PlayerEngine 里而不是 BasicLayout：本 hook 需要上下首回调，
 * 放布局层会让整棵布局树跟着播放列表变化重渲染；PlayerEngine 只渲染一个隐藏的
 * 播放器，重渲染代价可忽略。其余状态一律 getState 现取，hook 自身零订阅。
 */
import {useEffect} from "react"
import {usePlayer} from "@/store/player"

const SEEK_STEP = 5
const VOLUME_STEP = 10

const isTypingTarget = (el: EventTarget | null) => {
  const node = el as HTMLElement | null
  if (!node || !node.tagName) return false
  return (
    /^(INPUT|TEXTAREA|SELECT)$/.test(node.tagName) ||
    node.isContentEditable === true
  )
}

/** antd 弹层自己要吃 Esc，开着的时候不抢 */
const hasModalOverlay = () => {
  const wrap = document.querySelector<HTMLElement>(".ant-modal-wrap")
  return !!wrap && getComputedStyle(wrap).display !== "none"
}

interface Controls {
  playPrev: () => void
  playNext: () => void
}

const usePlayerHotkeys = ({playPrev, playNext}: Controls) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return

      const s = usePlayer.getState()
      const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

      switch (e.key) {
        case " ":
          if (!s.songId) return
          e.preventDefault()
          s.setIsPlay(!s.isPlay)
          return
        case "ArrowLeft":
        case "ArrowRight": {
          if (!s.songId) return
          e.preventDefault()
          const played = s.playerObj?.playedSeconds ?? 0
          const duration = s.songObj?.songTime ?? 0
          const next = played + (e.key === "ArrowLeft" ? -SEEK_STEP : SEEK_STEP)
          s.seekTo(clamp(next, 0, duration > 0 ? duration : next))
          return
        }
        case "ArrowUp":
        case "ArrowDown":
          e.preventDefault()
          s.setVolum(clamp(s.volum + (e.key === "ArrowUp" ? VOLUME_STEP : -VOLUME_STEP), 0, 100))
          return
        case "l":
        case "L":
          e.preventDefault()
          s.setShowPlayer(!s.showPlayer)
          return
        case "n":
        case "N":
          e.preventDefault()
          playNext()
          return
        case "p":
        case "P":
          e.preventDefault()
          playPrev()
          return
        case "Escape":
          if (!s.showPlayer || hasModalOverlay()) return
          e.preventDefault()
          s.setShowPlayer(false)
          return
        default:
      }
    }

    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [playPrev, playNext])
}

export default usePlayerHotkeys