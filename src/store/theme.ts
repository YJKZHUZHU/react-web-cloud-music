/** @format */
/**
 * 主题设置 store：模式 / 主题色 / 毛玻璃 / 圆角，本地持久化（zustand persist → localStorage）。
 * 实际 DOM 生效逻辑在 @/help/theme，由 ThemeProvider 订阅本 store 统一执行。
 */
import {create} from "zustand"
import {persist, createJSONStorage} from "zustand/middleware"
import {
  DEFAULT_THEME,
  IThemeState,
  RadiusKey,
  SkinKey,
  ThemeMode,
  CoverStyleKey
} from "@/help/theme"

export interface IThemeStore extends IThemeState {
  setMode: (mode: ThemeMode) => void
  setSkin: (skin: SkinKey) => void
  setCustomColor: (color: string) => void
  setGlass: (glass: boolean) => void
  setGlassBlur: (blur: number) => void
  setRadius: (radius: RadiusKey) => void
  setCoverStyle: (coverStyle: CoverStyleKey) => void
  reset: () => void
}

export const useThemeStore = create<IThemeStore>()(
  persist(
    (set) => ({
      ...DEFAULT_THEME,
      setMode: (mode) => set({mode}),
      setSkin: (skin) => set({skin}),
      setCustomColor: (customColor) => set({customColor, skin: "custom"}),
      setGlass: (glass) =>
        set((s) => ({glass, glassBlur: glass && s.glassBlur <= 0 ? 34 : s.glassBlur})),
      setGlassBlur: (glassBlur) => set({glassBlur, glass: glassBlur > 0}),
      setRadius: (radius) => set({radius}),
      setCoverStyle: (coverStyle) => set({coverStyle}),
      reset: () => set({...DEFAULT_THEME})
    }),
    {
      name: "dy-theme",
      storage: createJSONStorage(() => localStorage)
    }
  )
)

export const useThemeMode = () => useThemeStore((s) => s.mode)
export const useThemeGlass = () => useThemeStore((s) => s.glass)
export const useThemeRadius = () => useThemeStore((s) => s.radius)
export const useThemeCoverStyle = () => useThemeStore((s) => s.coverStyle)
