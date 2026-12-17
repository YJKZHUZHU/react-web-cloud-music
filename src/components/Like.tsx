/** @format */

import {memo} from "react"
import {usePlaylistDetail, useSetLike} from "@/store/playlistDetail"
import {HeartFilled, HeartOutlined} from "@ant-design/icons"
import classNames from "classnames"

interface Props {
  id: string | number
  className?: string
}

const Like = (props: Props) => {
  const {id, className} = props
  const songId = Number(id)

  // 布尔 selector：只在「是否喜欢」翻转时重渲染，避免订阅整个 likelist 后每行 O(L) includes 扫描
  const liked = usePlaylistDetail((s) => s.likeSet.has(songId))
  // per-id pending：只禁用当前歌曲的心形，不再用全局 likeLoading 让整页心形一起禁用
  const pending = usePlaylistDetail((s) => s.pendingLikes.includes(songId))
  const setLike = useSetLike()

  return (
    <>
      {liked ? (
        <HeartFilled
          disabled={pending}
          onClick={(e) => {
            e.stopPropagation()
            setLike({id, like: false})
          }}
          className={classNames("text-[#BF1420]", className)}
        />
      ) : (
        <HeartOutlined
          disabled={pending}
          onClick={(e) => {
            e.stopPropagation()
            setLike({id, like: true})
          }}
          className={className}
        />
      )}
    </>
  )
}

// 千行歌单每行一个 Like，memo 后只有 liked/pending 真正变化的行才重渲染
export default memo(Like)
