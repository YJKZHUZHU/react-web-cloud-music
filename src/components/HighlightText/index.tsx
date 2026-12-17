import { CSSProperties, Fragment, useMemo } from 'react';

export type HighlightTextProps = {
  content: string;
  /**
   * 高亮匹配源。推荐直接传关键词字符串（会做正则转义）；
   * 传 RegExp 时只取它的 source/flags，内部会另建实例，避免复用外部实例的 lastIndex 状态。
   */
  pattern: RegExp | string;
  className?: string;
  defaultStyle?: CSSProperties;
  style?: CSSProperties;
  onTargetClick?: (args: { target: string; index: number }) => void;
};

const DEFAULT_STYLE: CSSProperties = {
  color: 'var(--accent)',
  fontWeight: 'bold',
  display: 'inline-block',
  margin: '0 2px'
};

interface Segment {
  text: string;
  matched: boolean;
  /** 第几个匹配项，供 onTargetClick 使用 */
  matchIndex?: number;
}

/** 转义正则元字符：关键词里出现 ( [ * + ? . 等时，new RegExp 会直接抛 SyntaxError */
const escapeRegExp = (input: string) => input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const splitSegments = (content: string, pattern: RegExp | string): Segment[] => {
  const source = typeof pattern === 'string' ? escapeRegExp(pattern) : pattern.source;
  const flags = (typeof pattern === 'string' ? 'g' : pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');

  if (!content || !source) return [{ text: content, matched: false }];

  const segments: Segment[] = [];
  // 始终新建实例：外部传进来的全局正则带 lastIndex 状态，复用会导致漏匹配
  const reg = new RegExp(source, flags);
  let cursor = 0;
  let matchIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = reg.exec(content)) !== null) {
    // 空匹配会让 exec 永不前进，这里手动推进避免死循环
    if (match[0] === '') {
      reg.lastIndex += 1;
      continue;
    }
    if (match.index > cursor) {
      segments.push({ text: content.slice(cursor, match.index), matched: false });
    }
    segments.push({ text: match[0], matched: true, matchIndex: matchIndex++ });
    cursor = match.index + match[0].length;
  }

  if (cursor < content.length) segments.push({ text: content.slice(cursor), matched: false });

  return segments;
};

/**
 * 关键词高亮。
 *
 * 旧实现用 useEffect + Range.surroundContents 直接改 DOM，存在三个问题：
 * 1) deps 只有 [content]，pattern 变了不重算；
 * 2) 不清理上一次插入的节点，虚拟列表复用行时高亮会残留、错位；
 * 3) 首帧渲染的是未高亮的文本，effect 跑完才变。
 * 这里改为纯 React 渲染，交给 React 的协调机制管理节点。
 */
const HighlightText = (props: HighlightTextProps) => {
  const {
    className,
    content,
    pattern,
    defaultStyle = DEFAULT_STYLE,
    style = {},
    onTargetClick
  } = props;

  const emergedStyle = useMemo(
    () => ({
      ...defaultStyle,
      cursor: onTargetClick ? 'pointer' : 'default',
      ...style
    }),
    [defaultStyle, style, onTargetClick]
  );

  const segments = useMemo(() => splitSegments(content ?? '', pattern), [content, pattern]);

  return (
    <span className={className}>
      {segments.map((segment, index) =>
        segment.matched ? (
          <span
            key={index}
            style={emergedStyle}
            onClick={
              onTargetClick
                ? () =>
                    onTargetClick({
                      target: segment.text,
                      index: segment.matchIndex ?? 0
                    })
                : undefined
            }
          >
            {segment.text}
          </span>
        ) : (
          <Fragment key={index}>{segment.text}</Fragment>
        )
      )}
    </span>
  );
};

export default HighlightText;
