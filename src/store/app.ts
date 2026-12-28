/** @format */

import {create} from "zustand"
import {MenuKeyEnum} from "@/constants/layout"
import {persist, createJSONStorage, devtools, subscribeWithSelector} from "zustand/middleware"

interface Actions {
  /** MenuKeyEnum 或侧栏歌单条目的动态 key（pl-<id>），见 constants/layout playlistMenuKey */
  setActiveMenu: (menuKey: MenuKeyEnum | string) => void
}

interface Props {
  activeMenu: MenuKeyEnum | string | null
}

export const useAppStore = create<Props & Actions>()(
  devtools(
    (set, get) => ({
      activeMenu: null,
      setActiveMenu: (menuKey) => {
        set({activeMenu: menuKey}, false, "setActiveMenu")
      }
    }),
    {
      name: "historyStore"
    }
  )
)

export const useActiveMenu = () => useAppStore((state) => state.activeMenu)

export const useSetActiveMenu = () => useAppStore((state) => state.setActiveMenu)
