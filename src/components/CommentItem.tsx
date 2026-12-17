/** @format */

import {Flex} from "antd"
import {FC, memo} from "react"
import {ICommentItem} from "@/types/comment"
import {CommentOutlined, LikeOutlined, ShareAltOutlined} from "@ant-design/icons"
import {history} from "@umijs/max"
import Utils from "@/help"
import {WithEmoji, Image} from "@/components"
import classNames from "classnames"

interface Props {
  data: ICommentItem
  className?: string
}
const CommentItem: FC<Props> = (props) => {
  const {data, className} = props
  return (
    <Flex className={classNames("p-[12px]", className)} gap={12}>
      <Image
        src={data.user.avatarUrl}
        size={[30, 30]}
        multiple={2}
        width={30}
        height={30}
        className="w-[30px] h-[30px] rounded-[50%]"
      />

      <Flex flex={1} vertical gap={8}>
        <Flex align="center" gap={4}>
          <span
            onClick={() => history.push(`/homepage/${data.user.userId}`)}
            className="text-[var(--accent)] text-[14px] leading-normal  cursor-pointer line-clamp-1">
            {data.user.nickname}
          </span>
          {data.user.vipRights?.associator?.iconUrl && (
            <img className="h-[14px]" src={data.user.vipRights?.associator?.iconUrl} />
          )}
        </Flex>
        <WithEmoji
          className="text-[var(--text-brand)] leading-[20px] text-[14px] flex gap-[4px]"
          content={data.content}
        />
        {data.beReplied?.length !== 0 && (
          <Flex vertical gap={8}>
            {data.beReplied?.map((items) => (
              <div className="bg-[var(--surface-2)] p-[10px] rounded-[12px]" key={items.beRepliedCommentId}>
                <i
                  onClick={() => history.push(`/homepage/${items.user.userId}`)}
                  className="text-[var(--accent)] pr-[4px] cursor-pointer">
                  @{items.user.nickname}:
                </i>
                <WithEmoji
                  className="text-[var(--text-brand)] leading-[20px] text-[14px] inline"
                  content={items.content}
                />
              </div>
            ))}
          </Flex>
        )}

        <Flex align="center">
          <span className="text-[var(--text-mute)] leading-[22px] text-[14px]">
            {Utils.commentFormatTime(data.time)}
          </span>
          <Flex flex={1} justify="flex-end" gap={24}>
            <Flex align="center" gap={4} className="cursor-pointer">
              <LikeOutlined style={{color: "var(--text-sub)"}} />
              <span className="text-[var(--text-brand)]">{data.likedCount}</span>
            </Flex>
            <ShareAltOutlined className="cursor-pointer" style={{color: "var(--text-sub)"}} />
            <CommentOutlined className="cursor-pointer" style={{color: "var(--text-sub)"}} />
          </Flex>
        </Flex>
      </Flex>
    </Flex>
  )
}

// 评论列表可达数百条，父级翻页/重渲染时避免整表 reconcile
export default memo(CommentItem)
