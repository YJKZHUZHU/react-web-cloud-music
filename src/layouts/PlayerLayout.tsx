/** @format */

import {useEffect, useRef, memo} from "react"
import {history} from "@umijs/max"
import classnames from "classnames"
import {Flex, Spin} from "antd"
import {Artists, Image} from "@/components"
import {CaretRightOutlined} from "@ant-design/icons"
import BScroll from "@better-scroll/core"
import ScrollBar from "@better-scroll/scroll-bar"
import MouseWheel from "@better-scroll/mouse-wheel"
import {Comment} from "@/components"
import Utils from "@/help"
import node from "@/assets/player/node.png"
import bar from "@/assets/player/bar.png"
import {
  Playlist,
  useActiveLyric,
  useGetSongInfo,
  useIsPlay,
  useLyric,
  useSetShowPlayer,
  useShowPlayer,
  useSimiPlayList,
  useSimiSongList,
  useSongId,
  useSongObj,
  useLoading
} from "@/store/player"
import {CommentTypeEnum} from "@/types/comment"
import {BScrollConstructor} from "@better-scroll/core/dist/types/BScroll"

BScroll.use(ScrollBar)
BScroll.use(MouseWheel)

/**
 * ripple.js（76.8KB）原先挂在 .umirc 的 `scripts` 上，每个页面（含登录页）都要下载解析，
 * 但只有这里用得到。改为随本组件动态注入——本组件本身已是懒挂载，两者叠加后
 * 只有真正打开过播放面板的用户才会付出这份开销。
 */
let rippleLoader: Promise<void> | null = null

const loadRipple = () => {
  if (typeof window !== "undefined" && window.Ripple) return Promise.resolve()
  if (!rippleLoader) {
    rippleLoader = new Promise<void>((resolve, reject) => {
      const el = document.createElement("script")
      el.src = "/ripple.js"
      el.async = true
      el.onload = () => resolve()
      el.onerror = () => {
        // 加载失败要清空缓存，否则后续永远拿不到 Ripple
        rippleLoader = null
        reject(new Error("ripple.js 加载失败"))
      }
      document.body.appendChild(el)
    })
  }
  return rippleLoader
}

interface Props {
  className?: string
}

interface LyricListProps {
  lyric: Map<number, string[]>
  activeLyric?: string
}

/**
 * 歌词列表。
 *
 * PlayerLayout 订阅了 songObj / simiSongList / simiPlayList / loading / isPlay 等
 * 十几个字段，任一变化都会重渲染整棵子树；而歌词通常上百行，原先每次都要
 * `[...lyric.values()].map` 重建上百个 span 元素。
 * 抽成 memo 子组件后，只有「歌词本身换了歌」或「当前行变了」才重渲染这块。
 * DOM 结构与原来保持一致，BScroll 的 #_lyricScroll 容器不受影响。
 */
const LyricList = memo(({lyric, activeLyric}: LyricListProps) => {
  return (
    <Flex vertical gap={14} align="center" className=" pt-[10px] pb-[20px] ">
      {[...(lyric?.values() ?? [])].map(([time, text], index: number) => {
        const active = text === activeLyric
        return (
          <span
            key={`${index}_${time}`}
            className={classnames(
              "text-[14px]",
              {
                _activeLyric: active
              },
              active && "text-[16px] text-[var(--text-strong)] font-[700]"
            )}>
            {text}
          </span>
        )
      })}
    </Flex>
  )
})
LyricList.displayName = "LyricList"

interface LyricSectionProps {
  lyricScrollRef: React.RefObject<BScrollConstructor | null>
}

/**
 * 歌词区容器。
 * activeLyric 每 2-5s 换一行，原先 PlayerLayout 直接订阅它，每行都带动
 * simiPlayList / simiSongList / Comment 整棵子树重渲染。收进本 memo 容器内部订阅后，
 * 换行只重渲染歌词区。#_lyricScroll 容器与 DOM 结构保持原样，BScroll 仍由父组件初始化。
 */
const LyricSection = memo(({lyricScrollRef}: LyricSectionProps) => {
  const lyric = useLyric()
  const activeLyric = useActiveLyric()

  // 当前行变化时滚动到可视区（原 PlayerLayout 的同名 effect，随订阅一起下沉）
  useEffect(() => {
    if (lyricScrollRef.current && activeLyric) {
      lyricScrollRef.current?.scrollToElement("._activeLyric", 200, 0, true)
    }
  }, [activeLyric, lyricScrollRef])

  return (
    <div id="_lyricScroll" className="playerWrapper overflow-hidden relative h-[280px]">
      <LyricList lyric={lyric} activeLyric={activeLyric} />
    </div>
  )
})
LyricSection.displayName = "LyricSection"

const PlayerLayout = (props: Props) => {
  const {className} = props
  const showPlayer = useShowPlayer()
  const isPlay = useIsPlay()
  const songObj = useSongObj()
  const id = useSongId()
  const loading = useLoading()
  const simiSongList = useSimiSongList()
  const simiPlayList = useSimiPlayList()

  const setShowPlayer = useSetShowPlayer()
  const getSongInfo = useGetSongInfo()

  const rippleRef = useRef<RippleReturn | null>(null)

  const lyricScrollRef = useRef<BScrollConstructor | null>(null)

  const onPlayListItemLink = (item: Playlist) => {
    setShowPlayer(false)
    history.push(`/playList/${item.id}`)
  }

  // ripple 脚本异步到位，用 ref 存最新的封面与播放态，创建完成后补一次，避免首帧丢封面/不动效
  const bgRef = useRef<string>("")
  const isPlayRef = useRef(false)

  const applyRippleCover = () => {
    if (!rippleRef.current || !bgRef.current) return
    rippleRef.current.setCover(`${bgRef.current}?param=400y400`)
    rippleRef.current.cancelAnimate()
  }

  const initRipple = () => {
    loadRipple()
      .then(() => {
        if (rippleRef.current) return
        rippleRef.current = new window.Ripple(
          "#ripple",
          Object.assign({cover: "/", rippleColor: "#ffffff"})
        )
        applyRippleCover()
        if (isPlayRef.current) rippleRef.current.animate()
      })
      .catch((error) => console.log("error", error))
  }

  const initBScroll = () => {
    if (!lyricScrollRef.current) {
      // https://better-scroll.github.io/docs/zh-CN/guide/base-scroll-options.html#resizepolling
      lyricScrollRef.current = new BScroll("#_lyricScroll", {
        mouseWheel: true,
        scrollY: true,
        scrollbar: true,
        // probeType: 3,
        probeType: 0,
        dblclick: true,
        click: true
      })
    }
  }

  useEffect(() => {
    // 初始化动效
    initRipple()
    // 初始化BScroll
    initBScroll()
  }, [])

  useEffect(() => {
    bgRef.current = songObj.backgroundImg ?? ""
    applyRippleCover()
    if (lyricScrollRef.current) {
      lyricScrollRef.current.refresh()
    }
  }, [songObj.backgroundImg])

  useEffect(() => {
    isPlayRef.current = isPlay
    if (rippleRef.current) {
      isPlay ? rippleRef.current.animate() : rippleRef.current.cancelAnimate()
    }
  }, [isPlay])

  return (
    <Flex
      gap={24}
      vertical
      className={classnames(
        "pb-[20px] fixed top-[60px] bottom-[75px] left-0 right-0 px-[24px] bg-[var(--surface-2)] glass-surface z-[1000] overflow-x-hidden overflow-y-scroll transition-transform ",
        showPlayer ? "transform-none" : "translate-y-[120%]",
        className
      )}>
      <Flex justify="space-between" gap={48}>
        <div className="pt-[80px] flex justify-center relative">
          <img alt="" className="absolute w-[32px] top-[-16px] left-[50%] z-[100]" src={node} />
          <img
            alt=""
            className={classnames(
              " absolute top-[3px] w-[100px] origin-[0_0] transition-all z-[1]  left-[53%]",
              isPlay ? "rotate-[-12deg]" : " rotate-[-40deg] t-[6px]"
            )}
            src={bar}
          />
          <div className="w-[320px] h-[320px] bg-[var(--surface-2)] rounded-[50%] flex items-center justify-center flex-row">
            <div
              className={classnames(
                "w-[300px] h-[300px] bg-[var(--surface-2)] bg-gradient-to-br from-[#333540] from-10% via-[#070708] via-50%  to-[#333540] to-90%  flex justify-center items-center rounded-[50%] m-[10px]"
              )}>
              <div id="ripple" className={classnames("!w-[300px] !h-[300px]")} />
            </div>
          </div>
        </div>
        <Flex vertical flex={1} gap={20} className={classnames("pt-[50px] pl-[40px]")}>
          <span className="text-[24px] font-[600] text-[var(--text-brand)] self-center">{songObj.name}</span>
          <Artists className=" self-center " data={songObj.singerArr!} />

          <LyricSection lyricScrollRef={lyricScrollRef} />
        </Flex>
        <Flex vertical gap={24} className="pt-[50px] w-[400px]">
          <span className="text-[var(--text-strong)] text-[18px]">包含这首歌的歌单</span>
          <Spin className=" min-h-[100px]" spinning={loading} description="Loading..." delay={500}>
            <Flex vertical gap={24}>
              {simiPlayList.map((item) => {
                return (
                  <Flex
                    onClick={() => onPlayListItemLink(item)}
                    gap={12}
                    key={item.id}
                    className="cursor-pointer">
                    <Image
                      width={50}
                      height={50}
                      size={[50, 50]}
                      multiple={2}
                      src={item?.coverImgUrl}
                    />
                    <Flex vertical gap={8} justify="center">
                      <span className="text-[var(--text-strong)] line-clamp-1">{item.name}</span>
                      <Flex gap={2} align="center" className="text-[var(--text-sub)] text-[14px]">
                        <CaretRightOutlined />
                        <span>{Utils.tranNumber(item.playCount)}</span>
                      </Flex>
                    </Flex>
                  </Flex>
                )
              })}
            </Flex>
          </Spin>
        </Flex>
      </Flex>

      <Flex flex={1} gap={48} justify="space-between">
        <Comment className="flex-1" id={id} immediate={showPlayer} type={CommentTypeEnum.music} />

        <Flex vertical gap={24} className="pt-[50px] w-[400px]">
          <span className="text-[var(--text-strong)] text-[18px]">相似歌曲</span>
          <Spin spinning={loading} description="Loading..." delay={500} className=" min-h-[100px]">
            <Flex vertical gap={24}>
              {simiSongList.map((item) => {
                return (
                  <Flex
                    onClick={() => getSongInfo(item.id)}
                    gap={12}
                    key={item.id}
                    className="cursor-pointer">
                    <Image
                      width={50}
                      height={50}
                      size={[50, 50]}
                      multiple={2}
                      src={item?.album.picUrl}
                    />
                    <Flex flex={1} vertical gap={8} justify="center">
                      <Flex align="center" gap={2}>
                        <span className="text-[var(--text-strong)] line-clamp-1">{item.name}</span>
                        {item.alias && Array.isArray(item.alias) && item.alias.length !== 0 && (
                          <span className="text-[var(--text-sub)] line-clamp-1">({item.alias.join()})</span>
                        )}
                      </Flex>
                      <span className="text-[var(--text-2)] text-[14px] line-clamp-1">
                        {item.artists.map((item) => item.name).join("/")}
                      </span>
                    </Flex>
                  </Flex>
                )
              })}
            </Flex>
          </Spin>
        </Flex>
      </Flex>
    </Flex>
  )
}

export default PlayerLayout
