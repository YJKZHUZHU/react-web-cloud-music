/** @format */
import {commentHot} from "@/api/comment"
import {CommentTypeEnum, ICommentItem} from "@/types/comment"
import {useParams} from "@umijs/max"
import {Empty, Flex, message, Spin} from "antd"
import {useEffect, useRef, useState} from "react"
import {CommentItem} from "@/components"
import VirtualList from "rc-virtual-list"
import empty from "@/assets/empty.png"
import {useVirtualListHeight} from "@/hooks"

interface IParams {
  id: number
  type: CommentTypeEnum
}
const max = 60
const PagehotCommentList = () => {
  const {id, type} = useParams() as unknown as IParams
  const [list, setList] = useState<ICommentItem[]>([])
  const [loading, setLoading] = useState(false)
  const pageRef = useRef({limit: max, offset: 0})
  const total = useRef(0)
  const before = useRef("")
  const hasMore = useRef(false)
  const loadingRef = useRef(false)
  // 切换 id/type 时作废旧响应
  const reqSeqRef = useRef(0)
  const virtualHeight = useVirtualListHeight(50)

  const getHotComment = async () => {
    if (loadingRef.current) return
    loadingRef.current = true
    const seq = ++reqSeqRef.current
    setLoading(true)
    try {
      const res = await commentHot({
        id,
        type,
        before: before.current,
        ...pageRef.current
      })
      if (seq !== reqSeqRef.current) return
      total.current = res.data.total

      hasMore.current = res.data.hasMore

      if (total.current >= 5000) {
        before.current = String(res.data.hotComments.at(-1)?.time)
      }

      if (hasMore.current) {
        setList((prev) => prev.concat(res.data.hotComments))
      } else {
        message.info("到底了")
      }
    } catch (error) {
      if (seq === reqSeqRef.current) console.log("error", error)
    } finally {
      if (seq === reqSeqRef.current) {
        loadingRef.current = false
        setLoading(false)
      }
    }
  }

  const onScroll = (e: React.UIEvent<HTMLElement, UIEvent>) => {
    // Refer to: https://developer.mozilla.org/en-US/docs/Web/API/Element/scrollHeight#problems_and_solutions
    if (
      Math.abs(e.currentTarget.scrollHeight - e.currentTarget.scrollTop - virtualHeight) <= 80 &&
      !loading &&
      hasMore.current
    ) {
      pageRef.current.offset += max
      getHotComment()
    }
  }

  useEffect(() => {
    // 依赖 id/type：路由只有参数变化时组件不会重新挂载，
    // 原来的空依赖导致换了歌曲仍显示上一首的热门评论。
    reqSeqRef.current++
    loadingRef.current = false
    pageRef.current.offset = 0
    total.current = 0
    before.current = ""
    hasMore.current = false
    setList([])
    getHotComment()
  }, [id, type])

  return (
    <Flex vertical gap={12} className=" bg-[var(--surface)] rounded-[20px] p-[16px]" flex={1}>
      <span className="text-[var(--text-strong)] text-[16px] font-[600]">精彩评论</span>
      {list?.length === 0 && !loading ? (
        <Empty
          imageStyle={{display: "flex", justifyContent: "center", paddingRight: 27}}
          style={{height: virtualHeight}}
          image={empty}
          description="暂无热门评论"
        />
      ) : (
        <Spin spinning={loading} delay={500} description="Loading...">
          <VirtualList
            fullHeight
            height={virtualHeight}
            itemHeight={80}
            data={list}
            styles={{verticalScrollBarThumb: {display: "none"}}}
            itemKey="commentId"
            onScroll={onScroll}>
            {(item: ICommentItem) => (
              <CommentItem
                key={item?.commentId}
                data={item}
              />
            )}
          </VirtualList>
        </Spin>
      )}
    </Flex>
  )
}

export default PagehotCommentList
