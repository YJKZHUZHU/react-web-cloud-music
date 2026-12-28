/** @format */

import {FC, ReactNode, useEffect, useMemo, useState} from "react"
import {history} from "@umijs/max"
import {Tooltip} from "antd"
import {CloudOutlined, DesktopOutlined, DownOutlined, PlusOutlined} from "@ant-design/icons"
import {AddSongList} from "./Header/components"
import {
  MAP_MENU_PATH,
  MenuKeyEnum,
  LOVE_MUSIC_LIST_ID,
  playlistMenuKey
} from "@/constants/layout"
import classNames from "classnames"
import findMusic from "@/assets/menu/findMusic.png"
import findMusicActive from "@/assets/menu/findMusic_active.png"
import myMusic from "@/assets/menu/myMusic.png"
import myMusicActive from "@/assets/menu/myMusic_Active.png"
import video from "@/assets/menu/video.png"
import videoActive from "@/assets/menu/video_Active.png"
import myCollect from "@/assets/menu/myCollect.png"
import myLoveMusic from "@/assets/menu/myLoveMusic.png"
import myLoveMusicActive from "@/assets/menu/myLoveMusic_active.png"
import myCollectActive from "@/assets/menu/myCollect_active.png"
import recentlyPlayedActive from "@/assets/menu/recentlyPlayed_active.png"
import recentlyPlayed from "@/assets/menu/recentlyPlayed.png"
import attention from "@/assets/menu/attention.png"
import attentionActive from "@/assets/menu/attention_active.png"
import {useActiveMenu, useSetActiveMenu} from "@/store/app"
import ThemeIcon from "@/components/ThemeIcon"
import {Image} from "@/components"
import {
  useCreatorSongList,
  useFavoriteSongList,
  useGetSongList,
  useSongListLoading
} from "@/store/user"
import {EnumLocalStorage, getItem} from "@/help/cache"
import home from "@/assets/home.png"

interface IProps {
  visible: boolean
}

interface INavItem {
  key: MenuKeyEnum
  label: string
  icon?: string
  activeIcon?: string
  antIcon?: ReactNode
  disabled?: boolean
}

/** 三段式（对齐网易云桌面版）：发现 / 我的音乐 / 歌单折叠区 */
const DISCOVER_ITEMS: INavItem[] = [
  // 「推荐」= 个性推荐首页；原「发现音乐」改名「精选」，落地页为歌单页签
  {key: MenuKeyEnum.RECOMMEND, label: "推荐", icon: myMusic, activeIcon: myMusicActive},
  {key: MenuKeyEnum.FIND_MUSIC, label: "精选", icon: findMusic, activeIcon: findMusicActive},
  {key: MenuKeyEnum.VIDEO, label: "精彩视频", icon: video, activeIcon: videoActive},
  {key: MenuKeyEnum.ATTENTION, label: "关注", icon: attention, activeIcon: attentionActive}
]

const MINE_ITEMS: INavItem[] = [
  {
    key: MenuKeyEnum.MY_LOVE_MUSIC,
    label: "我喜欢的音乐",
    icon: myLoveMusic,
    activeIcon: myLoveMusicActive
  },
  {
    key: MenuKeyEnum.RECENTLY_PLAYED,
    label: "最近播放",
    icon: recentlyPlayed,
    activeIcon: recentlyPlayedActive
  },
  {key: MenuKeyEnum.COLLECT, label: "我的收藏", icon: myCollect, activeIcon: myCollectActive},
  // 占位入口：路由/接口未就绪，置灰禁用（用户确认的方案）
  {key: MenuKeyEnum.MY_SONG_LIST, label: "音乐云盘", antIcon: <CloudOutlined />, disabled: true},
  {key: MenuKeyEnum.MY_MUSIC, label: "本地文件", antIcon: <DesktopOutlined />, disabled: true}
]

/** 折叠态持久化：默认展开「创建」、收起「收藏」，避免默认出现整栏滚动条 */
interface IFold {
  create: boolean
  sub: boolean
}
const FOLD_CACHE_KEY = "sidebar_songlist_fold"
const readFold = (): IFold => {
  try {
    return {create: true, sub: false, ...JSON.parse(localStorage.getItem(FOLD_CACHE_KEY) || "{}")}
  } catch {
    return {create: true, sub: false}
  }
}

const Aside: FC<IProps> = ({visible}) => {
  const activeMenu = useActiveMenu()
  const setActiveMenu = useSetActiveMenu()
  const [fold, setFold] = useState(readFold)

  const getSongList = useGetSongList()
  const songListLoading = useSongListLoading()
  const createdList = useCreatorSongList()
  const favoriteList = useFavoriteSongList()

  // 侧栏自己负责拉一次用户歌单（store 内有 loading 去重，和 my-playlist 页共用缓存）
  useEffect(() => {
    const uid = getItem(EnumLocalStorage.userId)
    if (uid) getSongList(Number(uid))
  }, [])

  const onToggleFold = (k: "create" | "sub") =>
    setFold((f) => {
      const next = {...f, [k]: !f[k]}
      localStorage.setItem(FOLD_CACHE_KEY, JSON.stringify(next))
      return next
    })

  const onNav = (item: INavItem) => {
    if (item.disabled) return
    setActiveMenu(item.key)
    const path = MAP_MENU_PATH.get(item.key)
    if (path) history.push(path)
  }

  const renderItem = (item: INavItem) => {
    const active = activeMenu === item.key
    return (
      <Tooltip key={item.key} title={item.disabled ? "功能暂未开放" : undefined}>
        <div
          onClick={() => onNav(item)}
          className={classNames(
            "flex items-center gap-[10px] h-[40px] my-[2px] mx-[10px] px-[12px] rounded-[8px] select-none",
            item.disabled
              ? "opacity-45 cursor-not-allowed text-[var(--text-mute)]"
              : "cursor-pointer text-[var(--text-sub)] hover:bg-[var(--hover-bg)] hover:text-[var(--text-strong)]",
            active &&
              !item.disabled &&
              "bg-[var(--hover-bg)] text-[var(--accent)] font-[600]"
          )}>
          <span className="w-[16px] flex justify-center shrink-0">
            {item.icon ? (
              // 常态用原图、选中换 active 图，色相跟随当前 PNG（我喜欢的音乐固定红心）
              <ThemeIcon
                src={active || item.key === MenuKeyEnum.MY_LOVE_MUSIC ? item.activeIcon! : item.icon}
                color="currentColor"
                className="w-[16px] h-[16px]"
              />
            ) : (
              item.antIcon
            )}
          </span>
          <span className="truncate">{item.label}</span>
        </div>
      </Tooltip>
    )
  }

  /** 「我喜欢的音乐」在分组里已有置顶专属行，歌单列表去掉它避免双重高亮 */
  const createdRows = useMemo(
    () => createdList.filter((p) => String(p.id) !== LOVE_MUSIC_LIST_ID),
    [createdList]
  )

  const renderSongGroup = (gid: "create" | "sub", title: string, list: typeof createdRows) => {
    const closed = !fold[gid]
    return (
      <>
        <div
          onClick={() => onToggleFold(gid)}
          className="group flex items-center gap-[6px] h-[34px] mx-[10px] mt-[8px] px-[12px] rounded-[8px] cursor-pointer select-none text-[13px] text-[var(--text-sub)] hover:text-[var(--text-strong)]">
          <span>{title}</span>
          {/* 数量紧跟组名：「创建的歌单 14」这种格式 */}
          <span className="text-[11px] text-[var(--text-mute)]">{list.length}</span>
          {/* 折叠箭头按需求放在数量后面：收起=向下，展开=向上（旋转180°） */}
          <DownOutlined
            className={`text-[10px] transition-transform duration-200 ${closed ? "" : "rotate-180"}`}
          />
          {/* 创建歌单入口（用户要求放在本组上）：悬停显现，点击弹创建框，成功后重拉歌单列表 */}
          {gid === "create" && (
            <div className="ml-auto flex items-center">
              <AddSongList
                trigger={
                  <PlusOutlined className="text-[12px] text-[var(--text-mute)] opacity-0 group-hover:opacity-100 hover:!text-[var(--text-strong)] transition-opacity" />
                }
                reload={() => {
                  const uid = getItem(EnumLocalStorage.userId)
                  if (uid) getSongList(Number(uid))
                }}
              />
            </div>
          )}
        </div>
        {!closed && (
          <div>
            {list.length === 0 ? (
              <div className="px-[12px] mx-[10px] py-[6px] text-[12px] text-[var(--text-mute)]">
                {songListLoading ? "加载中…" : getItem(EnumLocalStorage.userId) ? "暂无歌单" : "登录后同步"}
              </div>
            ) : (
              list.map((p) => {
                const active = activeMenu === playlistMenuKey(p.id)
                return (
                  <div
                    key={p.id}
                    title={p.name}
                    onClick={() => {
                      setActiveMenu(playlistMenuKey(p.id))
                      history.push(`/playList/${p.id}`)
                    }}
                    className={classNames(
                      "flex items-center gap-[9px] min-h-[36px] my-[2px] py-[5px] mx-[10px] px-[12px] rounded-[8px] cursor-pointer select-none text-[13px] text-[var(--text-sub)] hover:bg-[var(--hover-bg)] hover:text-[var(--text-strong)]",
                      active && "bg-[var(--hover-bg)] text-[var(--accent)]"
                    )}>
                    {/* antd Image 的 .ant-image-img{width:100%} 会盖掉普通工具类，
                        这里 width/height 属性 + !important 类双重锁定 22px 缩略图 */}
                    <Image
                      src={p.coverImgUrl}
                      size={[44, 44]}
                      width={22}
                      height={22}
                      rootClassName="!w-[22px] !h-[22px] shrink-0"
                      className="!w-[22px] !h-[22px] rounded-[4px]"
                    />
                    {/* 歌单名允许折两行，超过两行才出省略号（min-h 行会自动撑高） */}
                    <span className="flex-1 leading-[17px] line-clamp-2 break-words">{p.name}</span>
                  </div>
                )
              })
            )}
          </div>
        )}
      </>
    )
  }

  return (
    <aside
      className={classNames(
        // --side-bg / glass-side：浅色下侧栏底色比顶栏深一档，两者不再糊在一起（跟随毛玻璃开关）
        "relative shrink-0 w-[220px] bg-[var(--side-bg)] glass-surface glass-side h-[100vh] flex flex-col",
        visible ? "pb-[80px]" : "pb-[0px]"
      )}>
      {/* 左右结构：logo 从顶部通栏 Header 移入左列顶端 */}
      <div className="h-[60px] shrink-0 flex items-center pl-[24px]">
        <img
          alt=""
          onClick={() => history.push("/personal-recommendation")}
          className="w-[120px] cursor-pointer"
          src={home}
        />
      </div>
      {/* 三段式菜单整体可滚，logo 固定 */}
      <div className="flex-1 overflow-y-auto overscroll-contain pb-[8px] [scrollbar-width:thin]">
        <div className="mt-[6px] mx-[22px] text-[12px] text-[var(--text-mute)]">发现</div>
        {DISCOVER_ITEMS.map(renderItem)}
        <div className="mt-[14px] mx-[22px] text-[12px] text-[var(--text-mute)]">我的音乐</div>
        {MINE_ITEMS.map(renderItem)}
        {renderSongGroup("create", "创建的歌单", createdRows)}
        {renderSongGroup("sub", "收藏的歌单", favoriteList)}
      </div>
    </aside>
  )
}

export default Aside
