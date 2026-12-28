/** @format */

import {useEffect, useState} from "react"
import {Carousel, Flex, message} from "antd"
import {history} from "@umijs/max"
import {useRequest} from "ahooks"
import {CaretRightOutlined} from "@ant-design/icons"
import {Image, Empty} from "@/components"
import {recommendSong, IRecommendSongItem} from "@/api/personalRecommendation"
import {
  useInit,
  useRecommendResource,
  useNewSong,
  useCarouseData,
  usePrivateContent,
  useMV,
  EnumTargetType
} from "@/store/personalRecommendation"
import {useGetSongInfo} from "@/store/player"
import {Card, PlayListItem, LatestMusicItem, ExclusiveBroadcastItem, MVItem} from "../personal-recommendation/components"

const WEEK_CN = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"]
const fmtDur = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`

/**
 * 「推荐」落地页（对齐网易云桌面版推荐首页）：
 * 每日推荐歌曲卡 + Banner 轮播 + 推荐歌单 + 最新音乐/独家放送 + 推荐MV。
 * 区块组件全部复用 personal-recommendation 页的现有实现，只重组版式；
 * 各区块独立空态，未登录时不再整页空白。
 */
const Recommend = () => {
  const init = useInit()
  const recommendResource = useRecommendResource()
  const newSong = useNewSong()
  const privateContent = usePrivateContent()
  const mv = useMV()
  const carouseData = useCarouseData()
  const getSongInfo = useGetSongInfo()

  // 每日歌曲推荐只在登录后有数据；本页局部状态即可，不入全局 store
  const [dailySongs, setDailySongs] = useState<IRecommendSongItem[]>([])
  const {loading: dailyLoading, run: fetchDaily} = useRequest(recommendSong, {
    manual: true,
    onSuccess: (res) => setDailySongs(res?.data?.dailySongs ?? res?.data?.recommendSongs ?? [])
  })

  useEffect(() => {
    init()
    fetchDaily()
  }, [])

  const onBannerPlay = (targetId: number, targetType: EnumTargetType) => {
    if (targetType === EnumTargetType.song) return getSongInfo(Number(targetId))
    if (targetType === EnumTargetType.playList) return history.push(`/playList/${targetId}`)
    if (targetType === EnumTargetType.dvd) return history.push(`/album?id=${targetId}`)
    return message.info("该类型无法播放哦")
  }

  const now = new Date()
  const topSongs = dailySongs.slice(0, 6)

  return (
    <Flex className="w-full" gap={24} vertical>
      {/* ===== 每日推荐 头卡 ===== */}
      <Flex
        gap={24}
        align="center"
        className="rounded-[20px] p-[24px] bg-[linear-gradient(120deg,var(--accent)_0%,rgba(236,65,65,0.75)_55%,var(--surface)_140%)] text-[#ffffff]">
        <Flex vertical align="center" className="shrink-0 w-[96px]">
          <span className="text-[13px] opacity-80">{WEEK_CN[now.getDay()]}</span>
          <span className="text-[52px] leading-[1.1] font-[700]">{now.getDate()}</span>
        </Flex>
        <Flex vertical gap={4} flex={1}>
          <span className="text-[20px] font-[700]">每日推荐 · 为你精选 30 首</span>
          <span className="text-[13px] opacity-75">
            {topSongs.length
              ? topSongs
                  .slice(0, 3)
                  .map((s) => `${s.name} - ${s.artists?.[0]?.name ?? "未知歌手"}`)
                  .join(" / ")
              : dailyLoading
                ? "正在为你挑选今日歌曲…"
                : "登录后根据你的口味生成，每天更新"}
          </span>
        </Flex>
        <Flex
          align="center"
          gap={6}
          onClick={() => {
            if (!topSongs.length) return message.info(topSongs.length ? "" : dailyLoading ? "稍等，正在加载" : "先登录再试")
            getSongInfo(topSongs[0].id)
          }}
          className="shrink-0 h-[38px] px-[20px] rounded-[19px] bg-[#ffffff] text-[var(--accent)] font-[600] cursor-pointer select-none">
          <CaretRightOutlined />
          播放全部
        </Flex>
      </Flex>

      {/* ===== 每日歌曲列表（登录后） ===== */}
      {topSongs.length > 0 && (
        <Card title="今日推荐歌曲" link="/my-love-music">
          <Flex gap={0} vertical>
            {topSongs.map((s, i) => (
              <Flex
                key={s.id}
                align="center"
                gap={14}
                className="h-[44px] px-[10px] rounded-[8px] cursor-pointer text-[var(--text-sub)] hover:bg-[var(--hover-bg)]"
                onClick={() => getSongInfo(s.id)}>
                <span className="w-[24px] text-center text-[12px]">{i + 1}</span>
                <Image
                  src={s.album?.picUrl}
                  size={[44, 44]}
                  width={44}
                  height={44}
                  rootClassName="!w-[44px] !h-[44px] shrink-0"
                  className="!w-[44px] !h-[44px] rounded-[6px]"
                />
                <span className="flex-1 truncate text-[var(--text-strong)]">{s.name}</span>
                <span className="w-[28%] truncate text-[12px]">
                  {s.artists?.map((a) => a.name).join(" / ")}
                </span>
                <span className="text-[12px] w-[44px] text-right">{fmtDur(s.duration)}</span>
              </Flex>
            ))}
          </Flex>
        </Card>
      )}

      {/* ===== Banner 轮播（无数据时整块隐藏） ===== */}
      {carouseData?.length > 0 && (
        <Carousel arrows className="h-[150px]" dots autoplay centerMode slidesToShow={3}>
          {carouseData.map((item) => (
            <div key={item.targetId} className="px-[15px] relative">
              <Image
                className="w-[auto] rounded-[5px] cursor-pointer"
                height={150}
                preview={false}
                src={item?.imageUrl}
                size={[347, 150]}
                multiple={1.5}
                onClick={() => onBannerPlay(item?.targetId, item.targetType)}
              />
              <span
                className="text-[12px] px-[4px] py-[2px] absolute text-[#ffffff] text-center bottom-[6px] right-[15px] rounded-br-[5px] rounded-tl-[5px]"
                style={{background: item?.titleColor}}>
                {item?.typeTitle}
              </span>
            </div>
          ))}
        </Carousel>
      )}

      {/* ===== 推荐歌单 ===== */}
      <Card title="推荐歌单" link="/find-music/song-list">
        {recommendResource?.length ? (
          <Flex wrap gap={32}>
            {recommendResource.map((item) => (
              <PlayListItem data={item} key={item.id} />
            ))}
          </Flex>
        ) : (
          <Empty desc="登录后可看到根据你的口味生成的推荐歌单" />
        )}
      </Card>

      {/* ===== 最新音乐 / 独家放送 ===== */}
      <Flex justify="space-between" gap={30}>
        <Card className="w-[400px] p-0" titleClassName="px-[16px]" title="最新音乐" link="/find-music/latest-music">
          {newSong?.length ? (
            <Flex vertical>
              {newSong.slice(0, 6).map((item, index) => (
                <LatestMusicItem data={item} index={index} key={item.id} />
              ))}
            </Flex>
          ) : (
            <Empty desc="暂无数据" />
          )}
        </Card>
        <Card className="flex-1" title="独家放送" link="/exclusive-broadcast">
          {privateContent?.length ? (
            <Flex vertical gap={26} flex={1}>
              {privateContent.map((item) => (
                <ExclusiveBroadcastItem data={item} key={item.id} />
              ))}
            </Flex>
          ) : (
            <Empty desc="暂无数据" />
          )}
        </Card>
      </Flex>

      {/* ===== 推荐MV ===== */}
      {mv?.length > 0 && (
        <Card title="推荐MV" link="/mv">
          <Flex gap={32} wrap>
            {mv.map((item) => (
              <MVItem data={item} key={item.id} />
            ))}
          </Flex>
        </Card>
      )}
    </Flex>
  )
}

export default Recommend
