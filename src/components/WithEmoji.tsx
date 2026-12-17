/** @format */

import React, {useMemo} from "react"
import {getEmojiUrl} from "@/help/emoji"

interface Props {
  content: string
  className?: string
}

/**
 * 把 `[表情名]` 渲染成图片。
 *
 * 原实现是 `content.replace(/.../, '<img src=...>')` + `dangerouslySetInnerHTML`：
 * 只有 `[xxx]` 会被替换，**其余正文原样进 innerHTML**。评论内容来自网易云用户，
 * 一条 `<img src=x onerror=...>` 就能在本域执行脚本（存储型 XSS）；
 * 而登录态与密码存在 localStorage，一次注入即可拖走凭证。
 * 现在改为正则切分后渲染 React 节点，任何 HTML 都会被当作纯文本转义。
 */
const WithEmoji = (props: Props) => {
  const {content = "", className} = props

  const nodes = useMemo(() => {
    if (!content) return null

    const regex = /\[([^\]]+)\]/g
    const children: React.ReactNode[] = []
    let cursor = 0
    let match: RegExpExecArray | null

    while ((match = regex.exec(content)) !== null) {
      const src = getEmojiUrl(match[1])
      // 未知表情标记不替换，留给后面的 slice 以纯文本形式输出
      if (!src) continue
      if (match.index > cursor) children.push(content.slice(cursor, match.index))
      children.push(
        <img
          key={children.length}
          alt={match[0]}
          src={src}
          className="h-[16px] w-[16px] inline-block align-middle self-center"
        />
      )
      cursor = match.index + match[0].length
    }

    if (children.length === 0) return content
    if (cursor < content.length) children.push(content.slice(cursor))
    return children
  }, [content])

  return <span className={className}>{nodes}</span>
}

export default WithEmoji
