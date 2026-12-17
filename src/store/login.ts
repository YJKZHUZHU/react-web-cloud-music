import { create } from "zustand"
import { persist, createJSONStorage, devtools } from "zustand/middleware"

interface Props {
  email: string
  emaliPassword: string
  emailLoginRember: boolean
  phone: string
  phonePaswordMd5: string
  phoneLoginRember: boolean
  nickName: string
}

interface Actions {
  update: (obj: Partial<Props>) => void
  reset: () => void
}

const initialState = {
  email: "",
  emaliPassword: "",
  emailLoginRember: false,
  phone: "",
  phonePaswordMd5: "",
  phoneLoginRember: false,
  nickName: "",
}

export const useLoginStore = create<Props & Actions>()(
  devtools(
    persist(
      (set, get) => ({
        ...initialState,
        update: (obj) => set({ ...get(), ...obj }, false, "更新登录信息"),
        // 登录失效 / 退出登录时调用，避免把上一个用户的账号密码残留下来
        reset: () => set({ ...initialState }, false, "重置登录信息"),
      }),
      {
        name: "loginStore",
        storage: createJSONStorage(() => localStorage), // (optional) by default, 'localStorage' is used
      }
    ),
    {
      name: "loginStore",
    }
  )
)

export const useNickName = () => useLoginStore((state) => state.nickName)
