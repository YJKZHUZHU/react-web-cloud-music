/** @format */

import {
  FolderAddOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ShareAltOutlined,
  CheckOutlined,
  EditOutlined,
  CaretDownOutlined,
  CaretUpOutlined
} from "@ant-design/icons"
import {Button, Tabs, Flex, Tag, Divider, Tooltip, Modal, Checkbox} from "antd"
import {history, useParams} from "@umijs/max"
import {Comment, Image} from "@/components"
import dayjs from "dayjs"
import Utils from "@/help"
import classNames from "classnames"
import {
  useGetDetail,
  useGetLikelist,
  useLoading,
  usePlayListDetailData
} from "@/store/playlistDetail"
import {ListTable, Collection} from "./components"
import {
  useGetSongInfo,
  usePlayer,
  useSetPlayRecordTip,
  useSetPlayHistory,
  ISongsItem,
  useIsRemind,
  useSetIsRemind
} from "@/store/player"
import {MouseEventHandler, useEffect, useMemo, useState} from "react"
import {CommentTypeEnum} from "@/types/comment"
import {useVirtualListHeight} from "@/hooks"

// 虚拟列表高度补偿：滚动容器高度需减去本页固定 chrome 才是歌曲列表的可视高度。
// 页面内边距 32 + 头图与 Tabs 间距 24 + 头部信息区 ~226 + Tabs 导航 ~46 + 表头 38 ≈ 366。
// 与 search-detail 页用常量偏移（virtualHeight - 163）同思路；头部高度随标签/简介略有浮动，需视觉校准。
const LIST_HEIGHT_OFFSET = 366

const PlayList = () => {
  const [showAll, setShowAll] = useState(false)
  const {id} = useParams() as unknown as {id: string}
  const getSongInfo = useGetSongInfo()
  const getLikelist = useGetLikelist()

  const setPlayHistory = useSetPlayHistory()
  const playListDetail = usePlayListDetailData(Number(id))!
  const getDetail = useGetDetail()
  const setPlayRecordTip = useSetPlayRecordTip()
  const isRemind = useIsRemind()
  const setIsRemind = useSetIsRemind()

  const [open, setIsOpen] = useState(false)

  const loading = useLoading()
  // 不再订阅 playHistory / playRecord：它们每切歌都变，订阅会让整页（含千行表）跟着重渲染。
  // playHistory 改为 onAdd 回调内按需 getState 读取
  const virtualHeight = useVirtualListHeight(0)
  const listHeight = useMemo(
    () => (virtualHeight !== 0 ? Math.max(virtualHeight - LIST_HEIGHT_OFFSET, 0) : 0),
    [virtualHeight]
  )

  useEffect(() => {
    getLikelist()
    getDetail(Number(id))
  }, [id])

  const onRemind = () => {}

  const onPlay = () => {
    if (playListDetail?.playlist) {
      getSongInfo(playListDetail?.playlist?.tracks[0]?.id)

      setPlayHistory(playListDetail?.playlist?.tracks as ISongsItem[])
      setPlayRecordTip("已开始播放")
      setIsOpen(false)
    }
  }

  const label = useMemo<string[]>(() => {
    return playListDetail?.playlist?.creator?.expertTags || playListDetail?.playlist?.tags || []
  }, [playListDetail])

  const commentTabContent = useMemo(() => {
    return playListDetail?.playlist?.commentCount
      ? `评论(${Utils.formatCommentNumber(playListDetail?.playlist?.commentCount)})`
      : "评论"
  }, [playListDetail])

  const onPlayAll = () => {
    if (!isRemind) {
      setIsOpen(true)
      return
    }
    onPlay()
  }

  const onAdd: MouseEventHandler<HTMLSpanElement> = (e) => {
    e.stopPropagation()
    const tracks = playListDetail?.playlist?.tracks ?? []
    // 回调内按需读取最新 playHistory，避免在组件顶层订阅导致每切歌整页重渲染
    const playHistory = usePlayer.getState().playHistory
    const existedIds = new Set(playHistory.map((item) => item.id))
    const added = tracks.filter((item) => !existedIds.has(item.id)) as ISongsItem[]

    // 必须生成新数组再 set：原来是对 playHistory 直接 push 后把同一引用 set 回去，
    // zustand 用 Object.is 判等认为没有变化 → UI 不更新，且已污染 store 内部状态
    if (added.length !== 0) {
      setPlayHistory([...playHistory, ...added])
    }
    setPlayRecordTip("已添加到播放列表")
  }

  // Comment / Collection 的 JSX 用 useMemo 稳定引用：只依赖 id，
  // 歌曲数据 / loading 变化时不会重建这两个子树，避免无谓的重挂载与重渲染
  const commentNode = useMemo(
    () => (
      <div className=" min-h-[200px]">
        <Comment id={Number(id)} type={CommentTypeEnum.playList} />
      </div>
    ),
    [id]
  )
  const collectionNode = useMemo(
    () => (
      <div className=" min-h-[200px]">
        <Collection id={Number(id)} />
      </div>
    ),
    [id]
  )

  const items = useMemo(
    () => [
      {
        label: "歌曲列表",
        key: "1",
        children: (
          <ListTable
            key={id}
            data={playListDetail?.playlist.tracks! || []}
            loading={loading}
            height={listHeight}
          />
        )
      },
      {
        label: commentTabContent,
        key: "2",
        children: commentNode
      },
      {
        label: "收藏者",
        key: "3",
        children: collectionNode
      }
    ],
    [id, playListDetail, loading, listHeight, commentTabContent, commentNode, collectionNode]
  )

  return (
    <Flex
      flex={1}
      vertical
      gap={24}
      className={classNames("bg-[var(--surface)] rounded-[20px] p-[16px] ")}>
      <Flex gap={16}>
        <Image
          size={[212, 212]}
          multiple={2}
          src={playListDetail?.playlist.creator.backgroundUrl}
          width={212}
          height={212}
          className="w-[212px] h-[212px]"
        />

        <Flex flex={1} vertical gap={12}>
          <Flex gap={4} align="center">
            <Tag color="red" variant="filled">
              歌单
            </Tag>
            <span className="text-[18px] font-[600] text-[var(--text-strong)]">
              {playListDetail?.playlist?.name}
            </span>
            {!playListDetail?.playlist?.subscribed && (
              <EditOutlined
                style={{color: "var(--text-strong)", fontSize: 18}}
                onClick={() => history.push(`/edit-song-list?id=${playListDetail?.playlist?.id}`)}
              />
            )}
          </Flex>
          <Flex gap={4} align="center">
            <Image
              size={[40, 40]}
              multiple={2}
              src={playListDetail?.playlist?.creator.avatarUrl}
              width={40}
              height={40}
              className="w-[40px] h-[40px] rounded-[50%]"
            />

            <span
              className="cursor-pointer text-[var(--accent)]"
              onClick={() => history.push(`/homepage/${playListDetail?.playlist?.userId}`)}>
              {playListDetail?.playlist?.creator.nickname}
            </span>
            <span>{dayjs(playListDetail?.playlist?.createTime).format("YYYY-MM-DD")}创建</span>
          </Flex>
          <Flex gap={4} align="center">
            <Button icon={<PlayCircleOutlined />} onClick={onPlayAll} type="primary">
              <div className=" inline-flex gap-[4px] items-center">
                <span> 播放全部</span>
                <Divider type="vertical" />
                <Tooltip title="添加全部到播放列表">
                  <PlusOutlined onClick={onAdd} />
                </Tooltip>
              </div>
            </Button>
            <Button
              icon={
                playListDetail?.playlist?.subscribed ? <CheckOutlined /> : <FolderAddOutlined />
              }
              type="primary">
              {playListDetail?.playlist?.subscribed ? "已收藏" : "收藏"}(
              {Utils.tranNumber(playListDetail?.playlist?.subscribedCount, 0)})
            </Button>
            <Button icon={<ShareAltOutlined />} type="primary">
              分享({Utils.tranNumber(playListDetail?.playlist?.shareCount, 0)})
            </Button>
          </Flex>
          {label.length !== 0 && (
            <Flex gap={4} align="center">
              <span className="text-[var(--text-brand)]">标签：</span>
              <Flex gap={4} align="center">
                {label.map((item) => {
                  return (
                    <Tag
                      className=" cursor-pointer"
                      color="green"
                      variant="filled"
                      onClick={() => history.push(`/find-music/song-list?tag=${item}`)}
                      key={item}>
                      {item}
                    </Tag>
                  )
                })}
              </Flex>
            </Flex>
          )}

          <Flex gap={8} align="center">
            <Flex align="center">
              <span className="text-[var(--text-brand)]">歌曲数：</span>
              <span className="text-[var(--text-mute)]">{playListDetail?.playlist?.trackCount || 0}</span>
            </Flex>
            <Flex align="center">
              <span className="text-[var(--text-brand)]">播放数：</span>
              <span className="text-[var(--text-mute)]">
                {Utils.tranNumber(+playListDetail?.playlist?.playCount!, 0) || 0}
              </span>
            </Flex>
          </Flex>

          <Flex align="center" gap={12}>
            <Flex align="center">
              <span className="text-[var(--text-brand)]">简&emsp;介：</span>
              {playListDetail?.playlist?.description && (
                <Flex flex={1} align="center" gap={4}>
                  <span
                    className={classNames("text-[var(--text-2)], leading-[20px]", {
                      "line-clamp-1": !showAll
                    })}>
                    {playListDetail?.playlist?.description}
                  </span>
                  {showAll ? (
                    <CaretUpOutlined className="cursor-pointer" onClick={() => setShowAll(false)} />
                  ) : (
                    <CaretDownOutlined
                      className="cursor-pointer"
                      onClick={() => setShowAll(true)}
                    />
                  )}
                </Flex>
              )}
            </Flex>
          </Flex>
        </Flex>
      </Flex>
      <Tabs defaultActiveKey="1" tabBarStyle={{margin: 0}} items={items} />
      <Modal
        width={400}
        classNames={{header: "text-center text-[var(--text-strong)] font-[600] ", body: "flex justify-center"}}
        className=" "
        title="替换播放列表"
        open={open}
        onCancel={() => {
          setIsRemind(false)
          setIsOpen(false)
          console.log("点击了取消")
        }}
        footer={
          <Flex justify="center">
            <Button type="primary" onClick={onPlay}>
              继续
            </Button>
          </Flex>
        }>
        <Flex vertical gap={12}>
          <span>“播放全部”，将会替换当前播放列表，是否继续</span>
          <Checkbox checked={isRemind} onChange={(e) => setIsRemind(e.target.checked)}>
            不在提醒
          </Checkbox>
        </Flex>
      </Modal>
    </Flex>
  )
}

export default PlayList
