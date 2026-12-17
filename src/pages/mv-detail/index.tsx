/** @format */

import {FC, useEffect, useState, useRef, useMemo} from "react"
import {history, useParams} from "@umijs/max"
import {
  Player,
  BigPlayButton,
  LoadingSpinner,
  ControlBar,
  PlaybackRateMenuButton,
  VolumeMenuButton,
  MenuButton,
  ReplayControl,
  ForwardControl,
  PlayerReference,
  PlayToggle
} from "video-react"
import "@/styles/video-react.global.scss"
import empty from "@/assets/empty.png"
import {
  LeftOutlined,
  UserOutlined,
  CaretUpOutlined,
  CaretDownOutlined,
  LikeOutlined,
  FolderAddOutlined,
  ShareAltOutlined,
  CheckCircleOutlined,
  CaretRightOutlined
} from "@ant-design/icons"
import {Button, Skeleton, Flex, Empty} from "antd"
import Utils from "@/help"
import {Artists, Image, Tag, Comment} from "@/components"
import {
  mvUrl,
  mvDetail,
  mvDetailInfo as ApiMvDetailInfo,
  IArtistsItem,
  IVideoGroupItem,
  BrlLevelEnum,
  simiMv,
  MVItem
} from "@/api/mv"
import classNames from "classnames"
import {CommentTypeEnum} from "@/types/comment"

export const MapBrs = new Map<BrlLevelEnum, string>()
  .set(BrlLevelEnum.low, "标清")
  .set(BrlLevelEnum.high, "高清")
  .set(BrlLevelEnum.super, "超清")
  .set(BrlLevelEnum["1080p"], "1080p")

interface IDetail {
  img: string
  artists: IArtistsItem[]
  name: string
  desc: string
  publishTime: string
  playCount: number
  videoGroup: IVideoGroupItem[]
  likedCount: number
  liked: boolean
  shareCount: number
  subCount: number
  [prop: string]: any
}

const MvDetail: FC = () => {
  const {mvid} = useParams()
  const playRef = useRef<PlayerReference | null>(null)
  const [loading, setLoading] = useState(false)

  const [br, setBr] = useState(BrlLevelEnum["1080p"]) // 默认1080p
  const [brs, setBrs] = useState<{label: string; value: BrlLevelEnum}[]>([])
  const [mvUrlInfo, setMvUrlInfo] = useState<{[prop: number]: string}>()
  const [showDesc, setShowDesc] = useState(false)
  const [detail, setDetail] = useState<IDetail>()

  const [mvList, setMvList] = useState<MVItem[]>([])

  const getMvUrl = async (t?: BrlLevelEnum) => {
    try {
      const res = await mvUrl({id: mvid!, t})
      // 函数式更新，避免快速切换清晰度时覆盖已写入的码率
      setMvUrlInfo((prev) => ({
        ...prev,
        [t || res.data.r]: res.data.url
      }))

      setBr(t || res.data.r)
    } catch (error) {
      console.log("error", error)
    }
  }
  const getmvDetail = async () => {
    try {
      setLoading(true)
      const res = await mvDetail({mvid: mvid!})
      const countRes = await ApiMvDetailInfo({mvid: mvid!})
      const simiMvRes = await simiMv({mvid: mvid!})

      setMvList(simiMvRes?.data?.mvs)

      setDetail({
        img: res.data?.artists?.at(0)?.img1v1Url!,
        artists: res.data?.artists,
        name: res.data?.name,
        desc: res?.data?.desc || "",
        publishTime: res?.data?.publishTime,
        playCount: res?.data?.playCount,
        videoGroup: res?.data?.videoGroup,
        subCount: res?.data?.subCount,
        likedCount: countRes?.data.likedCount,
        liked: countRes?.data.liked,
        shareCount: countRes?.data.shareCount
      })

      const result = res.data?.brs?.map((item) => {
        return {
          label: MapBrs.get(item.br)!,
          value: item.br
        }
      })
      setBrs(result)
      setLoading(false)
    } catch (error) {
      setLoading(false)
      console.log("error", error)
    }
  }

  const onSelectItem = async (index: number) => {
    try {
      const target = brs.at(index)?.value!
      if (target === br) return
      if (mvUrlInfo && mvUrlInfo[target]) {
        setBr(target)
      } else {
        await getMvUrl(target)
      }
      const state = playRef.current?.getState()! as any

      playRef.current?.load()
      playRef.current?.seek(state?.player?.currentTime)
      playRef.current?.play()
    } catch (error) {
      console.log("error", error)
    }
  }

  useEffect(() => {
    if (mvid) {
      // 同 video-detail：切换 MV 时清掉以码率为 key 的清晰度缓存，避免复用上一条的过期直链
      setMvUrlInfo(undefined)
      getMvUrl()
      getmvDetail()
    }
  }, [mvid])

  const renderIcon = () => {
    if (!detail?.desc) return null
    if (showDesc) return <CaretUpOutlined onClick={() => setShowDesc(false)} />
    return <CaretDownOutlined onClick={() => setShowDesc(true)} />
  }
  const renderDesc = () => {
    if (detail?.desc && showDesc) {
      return (
        <div className="text-[var(--text-strong)] text-[14px] leading-[18px] line-clamp-4 w-[620px]">
          {detail?.desc}
        </div>
      )
    }
    return null
  }

  const url = useMemo(() => {
    return mvUrlInfo ? mvUrlInfo[br] : ""
  }, [mvUrlInfo, br])

  const renderMvList = () => {
    if (!loading && mvList.length === 0) {
      return (
        <Empty
          imageStyle={{display: "flex", justifyContent: "center", paddingRight: 27}}
          style={{height: 620}}
          image={empty}
          description="暂无相似MV"
        />
      )
    }
    if (loading) {
      return (
        <Flex vertical flex={1}>
          {[1, 2, 3, 4, 5].map((item) => {
            return (
              <Flex key={item} gap={4} className="px-[12px]">
                <Skeleton.Image style={{height: 60, width: 100}} active></Skeleton.Image>
                <Flex vertical flex={1}>
                  <Skeleton title={{width: "80%"}} active paragraph={{rows: 0}}></Skeleton>
                  <Skeleton active paragraph={{rows: 0}}></Skeleton>
                </Flex>
              </Flex>
            )
          })}
        </Flex>
      )
    }

    return (
      <Flex flex={1} vertical>
        {mvList?.map((item, index) => {
          return (
            <Flex
              key={item.id}
              onClick={() => history.push(`/mv-detail/${item.id}`)}
              gap={4}
              className={classNames(
                "px-[12px] rounded-[5px] py-[8px]",
                {
                  "bg-[var(--surface-2)]": index % 2 === 0
                },
                "hover:bg-[var(--hover-bg)] hover:cursor-pointer"
              )}>
              <div className={classNames("relative w-[100px] h-[60px]")}>
                <Image
                  width={100}
                  height={60}
                  src={item?.cover}
                  size={[100, 60]}
                  multiple={2}
                  className="w-[100px] h-[60px]"
                />
                <Flex
                  justify="end"
                  className="text-[#ffffff] text-[12px] absolute w-full top-[4px] px-[8px]">
                  <CaretRightOutlined />
                  <span>{Utils.tranNumber(item.playCount, 2)}</span>
                </Flex>
                <div className="text-[#ffffff] text-[12px] absolute w-full bottom-[4px] px-[8px] text-right">
                  {Utils.formatSeconds(item.duration)}
                </div>
              </div>
              <Flex vertical flex={1} justify="space-between">
                <div className=" text-[14px] flex-1 line-clamp-2 leading-[16px]">{item?.name}</div>
                <Artists className="text-[14px]" data={item?.artists} />
              </Flex>
            </Flex>
          )
        })}
      </Flex>
    )
  }

  return (
    <Flex flex={1} vertical gap={12} className=" bg-[var(--surface)] rounded-[20px] p-[16px]">
      <Flex
        className=" w-max cursor-pointer text-[var(--text-strong)]"
        align="center"
        gap={4}
        onClick={() => history.back()}>
        <LeftOutlined />
        <span>MV详情</span>
      </Flex>

      <Flex gap={18} justify="space-between">
        <Flex gap={12} vertical className="w-[620px]">
          <div className="h-[405px] w-full">
            <Player
              className="!pt-[0px] !h-[inherit] rounded-[15px]"
              fluid={true}
              autoPlay
              width={620}
              height={405}
              src={url}
              ref={(player) => {
                playRef.current = player
              }}>
              <BigPlayButton position="center" />
              <LoadingSpinner />
              <ControlBar className=" rounded-b-[15px]" autoHide={false}>
                <PlayToggle />
                <PlaybackRateMenuButton rates={[2, 1.5, 1.25, 1.0, 0.75, 0.5]} />
                <VolumeMenuButton vertical />
                <ReplayControl seconds={10} />
                <ForwardControl seconds={10} />
                <MenuButton
                  selectedIndex={brs?.findIndex((item) => item.value === br)}
                  onSelectItem={onSelectItem}
                  className=" !w-max !flex !justify-center !items-center"
                  items={brs}>
                  {MapBrs.get(br)}
                </MenuButton>
              </ControlBar>
            </Player>
          </div>

          <Flex vertical gap={12} className="w-[620px]">
            {loading ? (
              <Skeleton active avatar paragraph={{rows: 0}} />
            ) : (
              <Flex gap={12} align="center" className=" mb-[12px]">
                <Image
                  src={detail?.img}
                  width={50}
                  height={50}
                  size={[50, 50]}
                  multiple={2}
                  className="w-[50px] h-[50px] rounded-[50%]"
                />
                <Artists color="var(--text-2)" hoverColor="var(--text-strong)" data={detail?.artists!} />
              </Flex>
            )}
            {loading ? (
              <Skeleton active paragraph={{rows: 3}}></Skeleton>
            ) : (
              <>
                <Flex gap={12} align="center" className="text-[var(--text-strong)]">
                  <span className="text-[var(--text-strong)] text-[20px] font-bold">{detail?.name}</span>
                  {renderIcon()}
                </Flex>
                <Flex align="center" gap={24} className="text-[var(--text-mute)] text-[14px]">
                  <span>发布：{detail?.publishTime}</span>
                  <span>播放：{Utils.tranNumber(detail?.playCount, 2)}</span>
                </Flex>
                {renderDesc()}
                <Flex gap={8} align="center" wrap>
                  {detail?.videoGroup.map((item) => {
                    return <Tag key={item.id}>{item.name}</Tag>
                  })}
                </Flex>
                <Flex gap={12} align="center" className=" mt-[12px]">
                  <Button icon={<LikeOutlined />} shape="round">
                    {detail?.liked ? "已赞" : "赞"}({detail?.likedCount})
                  </Button>

                  <Button
                    icon={detail?.subed ? <CheckCircleOutlined /> : <FolderAddOutlined />}
                    shape="round">
                    {detail?.subed ? "已收藏" : "收藏"}({detail?.subCount})
                  </Button>

                  <Button icon={<ShareAltOutlined />} shape="round">
                    分享({detail?.shareCount})
                  </Button>
                </Flex>
              </>
            )}
          </Flex>
          <Comment id={Number(mvid!)} type={CommentTypeEnum.mv} />
        </Flex>

        <Flex flex={1} vertical gap={12}>
          <span className="text-[var(--text-strong)]">相似MV</span>
          {renderMvList()}
        </Flex>
      </Flex>
    </Flex>
  )
}

export default MvDetail
