/** @format */

import {FC, memo} from "react"
import {Flex, Spin} from "antd"
import VirtualList from "rc-virtual-list"
import {Artists, Empty, PlayStatus, Tag, VideoIcon, Like} from "@/components"
import Utils from "@/help"
import {history} from "@umijs/max"
import {useGetSongInfo} from "@/store/player"
import {Track} from "@/types/playlistDetails"
import classNames from "classnames"

interface TableListProps {
  data: Track[]
  loading: boolean
  /** 虚拟列表可视高度，由 playList 页按滚动容器高度减去页头/表头等固定 chrome 计算后传入 */
  height: number
  /** 播放来源（一般为歌单名），点击行播放时透传给 getSongInfo */
  source?: string
}

const TableList: FC<TableListProps> = (props) => {
  const {data = [], loading, height = 0, source} = props
  const getSongInfo = useGetSongInfo()

  return (
    <Flex vertical>
      <Flex
        gap={8}
        className="text-[var(--text-sub)] h-[38px] bg-[var(--surface)] hover:bg-[var(--hover-bg)]"
        align="center"
      >
        <div className="w-[50px] pl-[8px]"></div>
        <div className="flex-1">音乐标题</div>
        <div className="w-[150px]">歌手</div>
        <div className="w-[200px]">专辑</div>
        <div className="w-[80px]">时长</div>
      </Flex>

      {!loading && data?.length === 0 && <Empty />}

      <Spin spinning={loading && data.length === 0} description="Loading...">
        {/* 行高固定 38px，套 rc-virtual-list 虚拟化，写法对齐 search-detail/components/Single.tsx：
            fullHeight + itemHeight + height + itemKey="id" + 隐藏滚动条 thumb。
            表头留在 VirtualList 外；斑马纹与序号沿用渲染函数的 index（绝对索引，滚动后仍正确）。
            无数据时不渲染 VirtualList，避免 Empty 下方再撑出一段固定高度的空白 */}
        {data.length > 0 && (
          <VirtualList
            fullHeight
            itemHeight={38}
            height={height}
            data={data}
            styles={{verticalScrollBarThumb: {display: "none"}}}
            itemKey="id"
          >
            {(item: Track, index) => {
              return (
                <Flex
                  onClick={() => getSongInfo(item?.id, undefined, source)}
                  gap={8}
                  align="center"
                  key={item.id}
                  className={classNames("h-[38px] hover:bg-[var(--hover-bg)]", {
                    "bg-[var(--surface)]": index % 2 === 0,
                    "bg-[var(--surface-2)]": index % 2 !== 0
                  })}
                >
                  <Flex className="w-[50px] pl-[8px]" gap={8}>
                    <div className="flex-1">
                      <PlayStatus id={item.id}>
                        <span className="flex-1">{Utils.generateIndex(index)}</span>
                      </PlayStatus>
                    </div>
                    <Like id={item.id} />
                  </Flex>
                  <Flex className="flex-1 line-clamp-1" gap={4} align="center">
                    <span>{item.name}</span>
                    {item?.alia && item?.alia.length !== 0 && (
                      <span className="text-[var(--text-sub)]">({item?.alia?.join()})</span>
                    )}
                    {item.hr && (
                      <Tag color="#FB5024" borderColor="#FA906D">
                        Hi-Res
                      </Tag>
                    )}
                    {item.sq && (
                      <Tag color="#FB5024" borderColor="#FA906D">
                        SQ
                      </Tag>
                    )}

                    <VideoIcon type="mv" id={item.mv} />
                  </Flex>
                  <div className="w-[150px]">
                    <Artists color="var(--text-2)" hoverColor="var(--text-strong)" data={item.ar} />
                  </div>
                  <div
                    onClick={(e) => {
                      e.stopPropagation()
                      history.push(`/album/${item?.al?.id}`)
                    }}
                    className="w-[200px] text-[var(--text-2)] hover:text-[var(--text-strong)] cursor-pointer line-clamp-1"
                  >
                    {item?.al?.name}
                  </div>
                  <div className="w-[80px] text-[var(--text-mute)]">
                    {Utils.formatSeconds(item?.dt)}
                  </div>
                </Flex>
              )
            }}
          </VirtualList>
        )}
      </Spin>
    </Flex>
  )
}

// 父页在 loading / 歌单数据 / 虚拟高度变化时会重渲染；千曲歌单不 memo 的话整张表要跟着全量 reconcile。
// data 传的是 store 里的数组引用（稳定），memo 的浅比较能真正命中。
export default memo(TableList)
