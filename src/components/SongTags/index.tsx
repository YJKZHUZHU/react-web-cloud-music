/** @format */

import {history} from "@umijs/max"
import classNames from "classnames"

interface Props {
  /** 收费等级：>0 显示 VIP 角标（1 VIP / 4 购买专辑 / 8 会员高清，均视为付费） */
  fee?: number
  /** 音乐视频 id（mvid）：>0 显示 MV 角标，点击跳转 MV 播放页 */
  mv?: number
  /** 是否显示 MV 角标（底栏不需要，播放页需要）。默认 true */
  showMv?: boolean
  className?: string
}

/**
 * 歌曲角标：VIP + MV。
 * - VIP：`fee > 0` 时显示；
 * - MV：`showMv && mv > 0` 时显示，点击 `history.push('/mv-detail/:mvid')` 跳转播放。
 * 无任一条件时整体不渲染。
 */
const SongTags = ({fee, mv, showMv = true, className}: Props) => {
  const showVip = fee != null && fee !== 0
  const hasMv = showMv && !!mv && mv > 0
  if (!showVip && !hasMv) return null

  const goMv = (e: {stopPropagation: () => void}) => {
    e.stopPropagation()
    if (hasMv) history.push(`/mv-detail/${mv}`)
  }

  return (
    <div className={classNames("flex items-center gap-[6px] shrink-0", className)}>
      {showVip && (
        <span
          className="text-[10px] font-[700] leading-none px-[5px] py-[2px] rounded-[4px] border border-solid border-[color:var(--accent)] text-[var(--accent)]"
          title="VIP 歌曲">
          VIP
        </span>
      )}
      {hasMv && (
        <span
          role="button"
          tabIndex={0}
          onClick={goMv}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault()
              goMv(e)
            }
          }}
          className="text-[10px] font-[700] leading-none px-[5px] py-[2px] rounded-[4px] border border-solid border-[color:var(--accent)] text-[var(--accent)] cursor-pointer hover:bg-[var(--accent)] hover:text-white"
          title="播放 MV">
          MV
        </span>
      )}
    </div>
  )
}

export default SongTags
