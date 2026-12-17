/** @format */

import {create} from "zustand"
import {createJSONStorage, devtools, persist} from "zustand/middleware"
import {useShallow} from "zustand/react/shallow"
import {useMemo} from "react"
import {IHighqualityParams, catlist, highquality, highqualityTags} from "@/api/songList"

// 会话内缓存 TTL：5 分钟内复用已拉取数据，避免路由往返全量重拉
const FETCH_TTL = 5 * 60 * 1000

enum CategoryEnum {
  /** 语种 */
  language,
  /** 风格 */
  style,
  /** 场景 */
  scene,
  /** 情感 */
  emotion,
  /** 主题 */
  theme
}

export interface SongCategory {
  name: string // 歌单名称
  resourceCount: number // 资源数量
  imgId: number // 图片ID
  imgUrl?: null // 图片URL，可能为null
  type: number // 类型
  category: CategoryEnum // 分类
  resourceType: number // 资源类型
  hot: boolean // 是否热门
  activity: boolean // 是否有活动
}

export interface IHighqualityTagsItem {
  id: number
  name: string
  type: number
  category: CategoryEnum
  hot: boolean
}

export type CategoryType = {
  [key in CategoryEnum]: string // 分类类型，键为数字，值为对应的分类名称
}

export interface IPlaylistItem {
  // 歌单名称
  name: string
  // 歌单ID
  id: number
  // 曲目编号更新时间（毫秒时间戳）
  trackNumberUpdateTime: number
  // 歌单状态，具体含义需要根据业务逻辑确定
  status: number
  // 创建该歌单的用户ID
  userId: number
  // 歌单创建时间（毫秒时间戳）
  createTime: number
  // 歌单更新时间（毫秒时间戳）
  updateTime: number
  // 订阅该歌单的用户数量
  subscribedCount: number
  // 歌单中的曲目数量
  trackCount: number
  // 云端曲目数量，具体含义需要根据业务逻辑确定
  cloudTrackCount: number
  // 歌单封面图片的URL
  coverImgUrl: string
  // 歌单封面图片的ID
  coverImgId: number
  // 歌单描述
  description: string
  // 歌单标签列表
  tags: string[]
  // 播放次数
  playCount: number
  // 曲目更新时间（毫秒时间戳）
  trackUpdateTime: number
  // 特殊类型，具体含义需要根据业务逻辑确定
  specialType: number
  // 总时长，单位未指定（可能为秒）
  totalDuration: number
  // 歌单创建者信息
  creator: Creator
  // 歌单中的曲目列表，这里为null，具体数据结构需要根据业务逻辑确定
  tracks: any[] | null
  // 订阅者列表
  subscribers: Subscriber[]
  // 是否已订阅该歌单
  subscribed: boolean
  // 评论线程ID
  commentThreadId: string
  // 是否为新导入的歌单，具体含义需要根据业务逻辑确定
  newImported: boolean
  // 广告类型，具体含义需要根据业务逻辑确定
  adType: number
  // 是否为高品质音频
  highQuality: boolean
  // 隐私设置，具体含义需要根据业务逻辑确定
  privacy: number
  // 是否已排序
  ordered: boolean
  // 是否匿名，具体含义需要根据业务逻辑确定
  anonimous: boolean
  // 封面状态，具体含义需要根据业务逻辑确定
  coverStatus: number
  // 推荐信息，具体数据结构需要根据业务逻辑确定
  recommendInfo: any
  // 社交歌单封面，具体数据结构需要根据业务逻辑确定
  socialPlaylistCover: any
  // 推荐文本，具体含义需要根据业务逻辑确定
  recommendText: string | null
  // 分享次数
  shareCount: number
  // 封面图片ID的字符串形式
  coverImgId_str: string
  // 评论数量
  commentCount: number
  // 宣传文案
  copywriter: string
  // 标签字符串，由逗号分隔
  tag: string
}

interface Creator {
  // 是否使用默认头像
  defaultAvatar: boolean
  // 省份ID
  province: number
  // 认证状态，具体含义需要根据业务逻辑确定
  authStatus: number
  // 是否已关注
  followed: boolean
  // 用户头像URL
  avatarUrl: string
  // 账号状态，具体含义需要根据业务逻辑确定
  accountStatus: number
  // 性别，1通常表示男性，2表示女性，具体含义需要根据业务逻辑确定
  gender: number
  // 城市ID
  city: number
  // 生日，格式为毫秒时间戳
  birthday: number
  // 用户ID
  userId: number
  // 用户类型，具体含义需要根据业务逻辑确定
  userType: number
  // 用户昵称
  nickname: string
  // 用户签名
  signature: string
  // 用户描述
  description: string
  // 详细描述
  detailDescription: string
  // 用户头像图片ID
  avatarImgId: number
  // 用户背景图片ID
  backgroundImgId: number
  // 用户背景图片URL
  backgroundUrl: string
  // 权限等级，具体含义需要根据业务逻辑确定
  authority: number
  // 是否互粉
  mutual: boolean
  // 专家标签列表
  expertTags: string[]
  // 专家领域，具体数据结构需要根据业务逻辑确定
  experts: {[key: number]: string}
  // DJ身份状态，具体含义需要根据业务逻辑确定
  djStatus: number
  // VIP类型，具体含义需要根据业务逻辑确定
  vipType: number
  // 备注名称
  remarkName: string | null
  // 认证类型，具体含义需要根据业务逻辑确定
  authenticationTypes: number
  // 用户头像详情，具体数据结构需要根据业务逻辑确定
  avatarDetail: AvatarDetail
  // 背景图片ID的字符串形式
  backgroundImgIdStr: string
  // 头像图片ID的字符串形式
  avatarImgIdStr: string
  // 是否为主播
  anchor: boolean
  // 头像图片ID的字符串形式（与avatarImgIdStr相同）
  avatarImgId_str: string
}

interface AvatarDetail {
  // 用户类型，具体含义需要根据业务逻辑确定
  userType: number
  // 身份等级，具体含义需要根据业务逻辑确定
  identityLevel: number
  // 身份图标URL
  identityIconUrl: string
}

interface Subscriber {
  // 是否使用默认头像
  defaultAvatar: boolean
  // 省份ID
  province: number
  // 认证状态，具体含义需要根据业务逻辑确定
  authStatus: number
  // 是否已关注
  followed: boolean
  // 用户头像URL
  avatarUrl: string
  // 账号状态，具体含义需要根据业务逻辑确定
  accountStatus: number
  // 性别，1通常表示男性，2表示女性，具体含义需要根据业务逻辑确定
  gender: number
  // 城市ID
  city: number
  // 生日，格式为毫秒时间戳
  birthday: number
  // 用户ID
  userId: number
  // 用户类型，具体含义需要根据业务逻辑确定
  userType: number
  // 用户昵称
  nickname: string
  // 用户签名
  signature: string
  // 用户描述
  description: string
  // 详细描述
  detailDescription: string
  // 用户头像图片ID
  avatarImgId: number
  // 用户背景图片ID
  backgroundImgId: number
  // 用户背景图片URL
  backgroundUrl: string
  // 权限等级，具体含义需要根据业务逻辑确定
  authority: number
  // 是否互粉
  mutual: boolean
  // 专家标签列表，可能为null
  expertTags: string[] | null
  // 专家领域，可能为null
  experts: any
  // DJ身份状态，具体含义需要根据业务逻辑确定
  djStatus: number
  // VIP类型，具体含义需要根据业务逻辑确定
  vipType: number
  // 备注名称
  remarkName: string | null
  // 认证类型，具体含义需要根据业务逻辑确定
  authenticationTypes: number
  // 用户头像详情，可能为null
  avatarDetail: any
  // 背景图片ID的字符串形式
  backgroundImgIdStr: string
  // 头像图片ID的字符串形式
  avatarImgIdStr: string
  // 是否为主播
  anchor: boolean
  // 头像图片ID的字符串形式（与avatarImgIdStr相同）
  avatarImgId_str: string
}

interface Actions {
  getCatList: () => Promise<boolean>
  getHighquality: (cat: string) => Promise<boolean>
  getHighqualityTags: () => Promise<boolean>
  init: (force?: boolean) => void
  updateActiveTag: (tag: string) => void
}

interface Props {
  allCatlist: SongCategory | null
  subCatlist: SongCategory[]
  categories: CategoryType | null
  loading: boolean
  activeTag: string
  highqualityTags: IHighqualityTagsItem[]
  highquality: {[key: string]: IPlaylistItem}
  // 最近成功拉取时间戳，用于会话内 TTL（不持久化）
  lastFetchedAt: number
}
const initialState: Props = {
  allCatlist: null,
  subCatlist: [],
  highqualityTags: [],
  categories: null,
  loading: false,
  activeTag: "全部",
  highquality: {},
  lastFetchedAt: 0
}

export const useSongList = create<Props & Actions>()(
  devtools(
    persist(
      (set, get) => ({
        ...initialState,
        updateActiveTag: (tag) => {
          set({activeTag: tag}, false, "更新tag")
          // 请求精品歌单
          if (get().highqualityTags.find((item) => item.name === tag)) {
            get().getHighquality(tag)
          }
        },
        getCatList: async () => {
          try {
            const res = await catlist()
            set(
              {allCatlist: res.data.all, subCatlist: res.data.sub, categories: res.data.categories},
              false,
              "更新歌单分类"
            )
            return true
          } catch (error) {
            console.log("error", error)
            return false
          }
        },
        getHighqualityTags: async () => {
          try {
            const res = await highqualityTags()
            set({highqualityTags: res.data.tags})
            return true
          } catch (error) {
            console.log("error", error)
            return false
          }
        },
        getHighquality: async (cat: string = "全部") => {
          try {
            const res = await highquality({cat, limit: 1})

            set(
              {highquality: {...get().highquality, [cat]: res.data.playlists.at(0)!}},
              false,
              "获取精品歌单"
            )

            return true
          } catch (error) {
            console.log("error", error)
            return false
          }
        },
        init: async (force = false) => {
          // 会话内 5 分钟内已成功拉取过，直接复用缓存，避免路由往返全量重拉
          if (!force && get().allCatlist !== null && Date.now() - get().lastFetchedAt < FETCH_TTL)
            return
          try {
            set({loading: true}, false, "loading...")

            // 三个接口无依赖，并行拉取；全部成功才更新时间戳，失败下次仍会重试
            const [hq, cat, tags] = await Promise.all([
              get().getHighquality("全部"),
              get().getCatList(),
              get().getHighqualityTags()
            ])

            if (hq && cat && tags) {
              set({lastFetchedAt: Date.now()})
            }

            set({loading: false}, false, "loading...")
          } catch (error) {
            console.log("error", error)
            set({loading: false}, false, "loading...")
          }
        }
      }),
      {
        name: "songListStore",
        storage: createJSONStorage(() => localStorage),
        partialize: (state) => ({
          allCatlist: state.allCatlist,
          subCatlist: state.subCatlist,
          highqualityTags: state.highqualityTags,
          categories: state.categories,
          // 原先把 loading 也持久化了：刷新后会拿到上一次残留的 loading:true，
          // 而这次并没有在途请求去复位它，页面会一直转圈
          highquality: state.highquality
        })
      }
    ),
    {
      name: "songListStore"
    }
  )
)

export const useInit = () => useSongList((state) => state.init)

export const useAllCatlist = () => useSongList((state) => state.allCatlist)

export const useSubCatlist = () => useSongList((state) => state.subCatlist)

export const useHighqualityDesc = () => useSongList((state) => state.highquality[state.activeTag])

export const useHotTags = () =>
  useSongList(useShallow((state) => state.subCatlist?.filter((item) => item.hot) ?? []))

export const useActiveTag = () => useSongList((state) => state.activeTag)

export const useUpdateActiveTag = () => useSongList((state) => state.updateActiveTag)

export const useHighqualityTags = () => useSongList((state) => state.highqualityTags)

export const useGetHighqualityTags = () => useSongList((state) => state.getHighqualityTags)

const SUB_CATLIST_GROUPS: {name: string; key: CategoryEnum}[] = [
  {name: "语种", key: CategoryEnum.language},
  {name: "情感", key: CategoryEnum.emotion},
  {name: "场景", key: CategoryEnum.scene},
  {name: "风格", key: CategoryEnum.style},
  {name: "主题", key: CategoryEnum.theme}
]

/**
 * 按 category 聚合的标签分组。
 * 这里不能用 useShallow 优化：selector 每次返回的都是全新对象数组，
 * 浅比较依然判定为「变了」，store 任意一次 set 都会让订阅方重渲染。
 * 改为订阅稳定的 subCatlist 引用 + useMemo 派生，只有数据真的变化才重算。
 */
export const useReduceSubCatlist = () => {
  const subCatlist = useSongList((state) => state.subCatlist)

  return useMemo(
    () =>
      SUB_CATLIST_GROUPS.map(({name, key}) => ({
        name,
        key,
        list: subCatlist?.filter((item) => item.category === key) ?? []
      })),
    [subCatlist]
  )
}
