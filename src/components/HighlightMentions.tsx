/** @format */

import classNames from "classnames"
import React, {useMemo} from "react"

/**
 * 高亮动态/评论正文里的 `@某人`。
 *
 * 原实现有两个问题：
 * 1. 用 `dangerouslySetInnerHTML` 渲染**他人正文**——只把 `@xxx` 包成 span，
 *    其余内容原样进 innerHTML，等同把 UGC 当 HTML 执行（存储型 XSS）；
 * 2. 派生值放在 `useState` + `useEffect` 里，每次 text 变化都多跑一次渲染。
 * 现在改为正则切分后渲染 React 节点（自动转义），并用 `useMemo` 直接派生。
 */
const HighlightMentions = ({text, className}: {text?: string; className?: string}) => {
  const nodes = useMemo(() => {
    if (!text) return null

    const regex = /@[\w一-龥]+/g
    const children: React.ReactNode[] = []
    let cursor = 0
    let match: RegExpExecArray | null

    while ((match = regex.exec(text)) !== null) {
      if (match.index > cursor) children.push(text.slice(cursor, match.index))
      children.push(
        <span
          key={children.length}
          className="text-[var(--accent)] cursor-pointer hover:text-[var(--accent)]">
          {match[0]}
        </span>
      )
      cursor = match.index + match[0].length
    }

    if (children.length === 0) return text
    if (cursor < text.length) children.push(text.slice(cursor))
    return children
  }, [text])

  return (
    <div className={classNames("text-[var(--text-strong)] leading-[18px] text-[14px]", className)}>
      {nodes}
    </div>
  )
}

export default HighlightMentions
