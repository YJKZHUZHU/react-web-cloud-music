/** @format */

import {useEffect, useMemo, useRef, useState} from "react"
import {Spin, Empty, Flex} from "antd"
import VirtualList from "rc-virtual-list"
import {Image} from "@/components"
import {history} from "@umijs/max"
import {artistMv, IMVItem} from "@/api/singer"
import empty from "@/assets/empty.png"
import Utils from "@/help"
import {Props} from "./index"
import {CaretRightOutlined} from "@ant-design/icons"

const Mv = (props: Props) => {
  const {id, virtualListHeight} = props

  const [list, setList] = useState<IMVItem[]>([])
  const [loading, setLoading] = useState(false)
  const hasMoreRef = useRef(false)
  const pageRef = useRef({limit: 30, offset: 0})
  // 并发守卫：同一帧内多个 scroll 事件可能连续通过 state 判断
  const loadingRef = useRef(false)

  const getData = async () => {
    if (loadingRef.current) return
    loadingRef.current = true
    setLoading(true)
    try {
      const res = await artistMv({id, ...pageRef.current})
      hasMoreRef.current = res.data.hasMore
      setList((prev) => [...prev, ...(res.data?.mvs || [])])
    } catch (error) {
      console.log("error", error)
    } finally {
      loadingRef.current = false
      setLoading(false)
    }
  }

  useEffect(() => {
    getData()
  }, [])

  // 提前到条件 return 之前，避免 useMemo 被条件调用
  const wrapList = useMemo(() => Utils.chunkArray(list, 5), [list])

  const onScroll = (e: React.UIEvent<HTMLElement, UIEvent>) => {
    // Refer to: https://developer.mozilla.org/en-US/docs/Web/API/Element/scrollHeight#problems_and_solutions
    if (
      Math.abs(e.currentTarget.scrollHeight - e.currentTarget.scrollTop - virtualListHeight!) <=
        160 &&
      !loading &&
      hasMoreRef.current
    ) {
      pageRef.current.offset += pageRef.current.limit
      getData()
    }
  }

  if (list.length === 0 && !loading) {
    return (
      <Empty
        imageStyle={{display: "flex", justifyContent: "center", paddingRight: 27}}
        style={{height: virtualListHeight}}
        image={empty}
        description="暂无MV"></Empty>
    )
  }

  return (
    <Spin spinning={loading} description="Loading...">
      <VirtualList
        onScroll={onScroll}
        itemKey="key"
        itemHeight={130}
        data={wrapList}
        styles={{verticalScrollBarThumb: {display: "none"}}}
        height={virtualListHeight}>
        {(source: {key: number; list: IMVItem[]}) => {
          return (
            <Flex gap={27} key={source.key} wrap className=" pb-[16px] ">
              {source.list.map((item) => {
                return (
                  <Flex
                    key={item.id}
                    onClick={() => history.push(`/mv-detail/${item.id}`)}
                    vertical
                    gap={8}
                    className="cursor-pointer">
                    <div className=" relative w-[200px] h-[100px]">
                      <Image
                        src={item.imgurl}
                        size={[200, 100]}
                        width={200}
                        height={100}
                        className="w-[200px] h-[100px]"
                      />
                      <span className=" text-right text-[#ffffff] bottom-0 text-[12px] absolute w-full px-[8px]">
                        {Utils.formatSeconds(item.duration)}
                      </span>

                      <Flex
                        gap={2}
                        align="center"
                        justify="end"
                        className="text-[#ffffff] top-0 text-[12px] absolute w-full px-[8px]">
                        <CaretRightOutlined />
                        <span> {Utils.tranNumber(item.playCount, 0)}</span>
                      </Flex>
                    </div>
                    <span className=" w-[200px] line-clamp-1 text-[var(--text-strong)] hover:text-[var(--text-strong)]">
                      {item.name}
                    </span>
                  </Flex>
                )
              })}
            </Flex>
          )
        }}
      </VirtualList>
    </Spin>
  )
}

export default Mv
