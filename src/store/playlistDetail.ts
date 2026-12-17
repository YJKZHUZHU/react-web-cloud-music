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

const initialState: Props = {
  data: null,
  cacheKeys: [],
  likelist: [],
  loading: false,
  likeLoading: false
}
export const usePlaylistDetail = create<Props & Actions>()(
  devtools(
    persist(
      (set, get) => ({
        ...initialState,
        setLike: async (data, id) => {
          try {
            set({likeLoading: true}, false, "loading...")
            await like(data)
            await get().getLikelist()
            id && (await get().getDetail(Number(id)))
            set({likeLoading: false}, false, "loading...")
            message.success(data.like ? "已添加到我喜欢的音乐" : "取消喜欢成功")
          } catch (error) {
            set({likeLoading: false}, false, "loading...")
            console.log("error", error)
          }
        },
        getLikelist: async () => {
          try {
            const res = await likelist()
            set({likelist: res.data?.ids}, false, "获取喜欢的列表")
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
          try {
            // const detail = get().getExistDetail(id)
            // if (detail) return detail

            set({loading: true}, false, "loading")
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
              {loading: false, data: nextData, cacheKeys: nextKeys},
              false,
              "更新歌单详情"
            )
          } catch (error) {
            // 原来是 set({loading: true})——一次请求失败后 useLoading() 恒真，页面永久转圈
            set({loading: false}, false, "loading")
            console.log("error", error)
          }
        },
        updateDetail(key, data) {
          const result = get().data
          const prevKeys = get().cacheKeys ?? []
          const nextKeys = [...prevKeys.filter((item) => item !== key), key]
          if (!result) {
            set({data: {[key]: data}, cacheKeys: nextKeys})
          } else {
            set({
              data: {
                ...result,
                [key]: data
              },
              cacheKeys: nextKeys
            })
          }
        }
      }),
      {
        name: "playlistDetailStore",
        storage: createJSONStorage(() => localStorage),
        // 只持久化业务数据：loading / likeLoading 落盘会让「刷新前请求还在飞」
        // 变成「刷新后 spinner 恒真」
        partialize: (state) => ({
          data: state.data,
          cacheKeys: state.cacheKeys,
          likelist: state.likelist
        }),
        merge: (persistedState: any, currentState) => {
          const merged = {...currentState, ...(persistedState ?? {})}
          // 兼容旧版持久化数据（没有 cacheKeys 字段）
          merged.cacheKeys =
            merged.cacheKeys ?? Object.keys(merged.data ?? {}).map(Number)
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
