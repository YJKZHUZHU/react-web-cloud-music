/** @format */

import {create} from "zustand"
import {createJSONStorage, devtools, persist} from "zustand/middleware"
import {playlistDetail} from "@/api/playlistDetail"
import {likelist, like} from "@/api/user"
import {IPlaylistDetails} from "@/types/playlistDetails"
import {message} from "antd"

interface Props {
  data: {
    [key: number]: IPlaylistDetails
  } | null
  /** 缓存的插入顺序队列，用于 LRU 淘汰（整数键对象会被引擎按数值升序重排，不能当顺序用） */
  cacheKeys: number[]
  likelist: number[]
  /** likelist 的 Set 镜像，供 Like 组件 O(1) 判断是否已喜欢，避免每行 includes 的 O(L) 扫描 */
  likeSet: Set<number>
  /** 各歌单详情的最近拉取时间戳，用于 TTL 命中判断（不持久化） */
  fetchedAt: Record<number, number>
  /** 正在等待 like 接口返回的歌曲 id，供 Like 组件做 per-id 禁用，替代全局 likeLoading */
  pendingLikes: number[]
  loading: boolean
  likeLoading: boolean
}

interface Actions {
  // getDetail: (id: number) => Promise<IPlaylistDetails | undefined>
  getDetail: (id: number) => void
  getExistDetail: (id: number) => IPlaylistDetails | false
  updateDetail: (key: number, data: IPlaylistDetails) => void
  getLikelist: () => void
  setLike: (data: {id: number | string; like: boolean}, id?: number | string) => void
}

const CACHE_LIMIT = 10
// 歌单详情缓存 TTL：5 分钟内直接复用缓存，不闪 loading、不重复拉取数 MB 的全量歌单
const DETAIL_TTL = 5 * 60 * 1000
// 同 id 在途请求去重：排行榜页 top.ts 会预取同一歌单，与本页进入并发时复用同一请求
const detailInflight = new Map<number, Promise<IPlaylistDetails | undefined>>()
// likelist 校准序列号：乐观更新与 getLikelist 共用。快速连续点赞时，
// 旧的服务端快照回来要丢弃，否则会覆盖更新的乐观状态（心形闪回）
let likelistSeq = 0

const initialState: Props = {
  data: null,
  cacheKeys: [],
  likelist: [],
  likeSet: new Set<number>(),
  fetchedAt: {},
  pendingLikes: [],
  loading: false,
  likeLoading: false
}
export const usePlaylistDetail = create<Props & Actions>()(
  devtools(
    persist(
      (set, get) => ({
        ...initialState,
        setLike: async (data, id) => {
          const songId = Number(data.id)
          // 作废在途的 likelist 校准：乐观状态才是最新事实
          ++likelistSeq
          const prevLikelist = get().likelist
          // 乐观更新：先本地增删（去重）并同步 likeSet，UI 立即响应，不等网络往返
          const nextLikelist = data.like
            ? prevLikelist.includes(songId)
              ? prevLikelist
              : [...prevLikelist, songId]
            : prevLikelist.filter((item) => item !== songId)
          const prevPending = get().pendingLikes
          set(
            {
              likelist: nextLikelist,
              likeSet: new Set(nextLikelist),
              pendingLikes: prevPending.includes(songId) ? prevPending : [...prevPending, songId]
            },
            false,
            "乐观更新喜欢"
          )
          try {
            await like(data)
            // 成功后台校准：fire-and-forget，不 await、不置全局 loading，避免点一次赞拖回整张歌单
            get().getLikelist()
            message.success(data.like ? "已添加到我喜欢的音乐" : "取消喜欢成功")
          } catch (error) {
            // 按 id 回滚而非整份快照：期间可能有其他歌曲的乐观更新，不能一并覆盖
            const cur = get().likelist
            const rolled = data.like
              ? cur.filter((item) => item !== songId)
              : cur.includes(songId)
              ? cur
              : [...cur, songId]
            set({likelist: rolled, likeSet: new Set(rolled)}, false, "回滚喜欢")
            message.error("操作失败，请稍后再试")
            console.log("error", error)
          } finally {
            set(
              {pendingLikes: get().pendingLikes.filter((item) => item !== songId)},
              false,
              "清除 pending"
            )
          }
        },
        getLikelist: async () => {
          const seq = ++likelistSeq
          try {
            const res = await likelist()
            // 期间已有更新的乐观更新或校准 → 丢弃这份过期快照
            if (seq !== likelistSeq) return
            const ids = res.data?.ids ?? []
            // 同步重建 likeSet，保证 Like 组件的 O(1) 判断与 likelist 一致
            set({likelist: ids, likeSet: new Set(ids)}, false, "获取喜欢的列表")
          } catch (error) {
            console.log("error", error)
          }
        },
        getExistDetail: (id) => {
          if (get().data) {
            const result = get().data![id]
            return result || false
          }
          return false
        },
        getDetail: async (id) => {
          // TTL 命中：5 分钟内的缓存直接返回，不闪 loading、不发请求
          const cached = get().getExistDetail(id)
          const ts = get().fetchedAt[id]
          if (cached && ts && Date.now() - ts < DETAIL_TTL) {
            return cached
          }
          // 同 id 在途去重：复用已有请求，避免排行榜预取与本页进入重复拉取
          const existing = detailInflight.get(id)
          if (existing) return existing

          const task = (async () => {
            set({loading: true}, false, "loading")
            try {
              const res = await playlistDetail({id})

              const nextData = {...get().data, [id]: res.data}
              // 老用户 localStorage 里可能还没有 cacheKeys，用当前 data 的键补种，避免 undefined 上调 filter
              const prevKeys = get().cacheKeys ?? Object.keys(get().data ?? {}).map(Number)
              let nextKeys = [...prevKeys.filter((key) => key !== id), id]
              if (nextKeys.length > CACHE_LIMIT) {
                const [oldest, ...rest] = nextKeys
                delete nextData[oldest]
                nextKeys = rest
              }

              set(
                {
                  loading: false,
                  data: nextData,
                  cacheKeys: nextKeys,
                  fetchedAt: {...get().fetchedAt, [id]: Date.now()}
                },
                false,
                "更新歌单详情"
              )
              return res.data
            } catch (error) {
              // 原来是 set({loading: true})——一次请求失败后 useLoading() 恒真，页面永久转圈
              set({loading: false}, false, "loading")
              console.log("error", error)
              return undefined
            } finally {
              detailInflight.delete(id)
            }
          })()
          detailInflight.set(id, task)
          return task
        },
        updateDetail(key, data) {
          const result = get().data
          const prevKeys = get().cacheKeys ?? []
          const nextKeys = [...prevKeys.filter((item) => item !== key), key]
          // 排行榜页 top.ts 预取后走这里写入的是刚拉取的全量详情，同样计入 TTL，
          // 进入歌单页时 getDetail 命中缓存即可不再重复拉取
          const fetchedAt = {...get().fetchedAt, [key]: Date.now()}
          if (!result) {
            set({data: {[key]: data}, cacheKeys: nextKeys, fetchedAt})
          } else {
            set(
              {
                data: {
                  ...result,
                  [key]: data
                },
                cacheKeys: nextKeys,
                fetchedAt
              },
              false,
              "更新歌单详情"
            )
          }
        }
      }),
      {
        name: "playlistDetailStore",
        // 兜底：localStorage 配额已满或隐私模式下写入失败时不让异常冒泡成 uncaught promise，
        // 失败时清掉本 store 的旧键（可能残留旧版大体积详情），腾出空间供下次写入
        storage: createJSONStorage(() => ({
          getItem: (name) => localStorage.getItem(name),
          setItem: (name, value) => {
            try {
              localStorage.setItem(name, value)
            } catch (error) {
              console.warn("playlistDetailStore 持久化失败，已清理旧缓存", error)
              try {
                localStorage.removeItem(name)
              } catch {
                // ignore
              }
            }
          },
          removeItem: (name) => localStorage.removeItem(name)
        })),
        // 只持久化 likelist：歌单详情（含数 MB 的 tracks）体积远超 localStorage 5MB 配额，
        // 且 fetchedAt 不持久化、刷新后本来也要重新拉取，落盘只会触发 QuotaExceededError。
        // loading / likeLoading 同样不落盘，避免「刷新前请求还在飞」变成「刷新后 spinner 恒真」
        partialize: (state) => ({
          likelist: state.likelist
        }),
        merge: (persistedState: any, currentState) => {
          const merged = {...currentState, ...(persistedState ?? {})}
          // 兼容旧版持久化数据（没有 cacheKeys 字段）
          merged.cacheKeys = merged.cacheKeys ?? Object.keys(merged.data ?? {}).map(Number)
          // likeSet 不持久化（Set 无法 JSON 序列化），rehydrate 时由 likelist 重建
          merged.likeSet = new Set<number>(merged.likelist ?? [])
          return merged
        }
      }
    ),
    {
      name: "playlistDetailStore"
    }
  )
)

export const useUpdateDetail = () => usePlaylistDetail((state) => state.updateDetail)

export const usePlayListDetailData = (id: number) =>
  usePlaylistDetail((state) => state.data && state.data[id])

export const useGetDetail = () => usePlaylistDetail((state) => state.getDetail)

export const useLoading = () => usePlaylistDetail((state) => state.loading)

export const useGetLikelist = () => usePlaylistDetail((state) => state.getLikelist)

export const useLikelist = () => usePlaylistDetail((state) => state.likelist)

export const useSetLike = () => usePlaylistDetail((state) => state.setLike)

export const useLikeLoading = () => usePlaylistDetail((state) => state.likeLoading)
