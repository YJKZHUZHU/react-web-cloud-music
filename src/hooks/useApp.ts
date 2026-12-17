/** @format */

import {accountDetail, userDetail, userPlaylist, vipGrowthpoint} from "@/api/user"
import {EnumLocalStorage, getItem, login} from "@/help/cache"
import {refreshLogin} from "@/help/refreshLogin"
import {useLoginStore} from "@/store/login"
import {useIsVip, useUserStore} from "@/store/user"
import {useEffect} from "react"
import {useShallow} from "zustand/react/shallow"

const useApp = () => {
  const update = useLoginStore((state) => state.update)

  const [setAccountInfo, setUserInfo, setVipInfo] = useUserStore(
    useShallow((state) => [state.setAccountInfo, state.setUserInfo, state.setVipInfo])
  )

  const isVip = useIsVip()
  // 账户信息
  const getAccountInfo = async () => {
    try {
      const res = await accountDetail()
      console.log("==账户信息==", res.data)
      res.success && setAccountInfo(res.data)
      if (res.success && res.data.profile && res.data.profile?.nickname!) {
        update({nickName: res.data.profile.nickname!})
      }

      return res.success
    } catch (error) {
      console.log("error", error)
    }
  }

  // 用户信息
  const getUserDetail = async (userId: number) => {
    try {
      const res = await userDetail({uid: String(userId)})
      console.log("==用户信息==", res)
      res.success && setUserInfo(res.data)
    } catch (error) {
      console.log("error", error)
    }
  }
  // vip信息
  const getVipGrowthpoint = async () => {
    try {
      const res = await vipGrowthpoint()
      console.log("==vip信息==", res)
      if (res.success) {
        setVipInfo(res.data)
      }
    } catch (error) {
      console.log("error", error)
    }
  }

  const init = async () => {
    try {
      await refreshLogin()

      if (login()) {
        // 已登录，设置账号和用户信息
        const userId = getItem(EnumLocalStorage.userId) as string
        // getAccountInfo 与 getUserDetail 无数据依赖，并行请求减少首屏等待
        const [result] = await Promise.all([
          getAccountInfo(),
          userId ? getUserDetail(+userId) : Promise.resolve()
        ])
        // result && userId && (await getUserSongList(+userId))
      }

      // 未登录，默认注册游客模式，获取用户ID
      // !pathName.startsWith("/login") && (await onRegister())
    } catch (error) {
      console.log("error", error)
    }
  }

  useEffect(() => {
    init()
  }, [])

  useEffect(() => {
    isVip && getVipGrowthpoint()
  }, [isVip])

  return {
    init
  }
}

export default useApp
