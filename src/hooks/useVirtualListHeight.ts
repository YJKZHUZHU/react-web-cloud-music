/** @format */

import {useEffect, useState} from "react"
import {throttle} from "lodash-es"

const useVirtualListHeight = (extraHeight: number = 0, selector: string = "#_contentContainer") => {
  const [virtualHeight, setVirtualHeight] = useState(0)
  const getHeight = () => {
    const ele = document.querySelector<HTMLDivElement>(selector)
    if (ele) {
      // 使用getBoundingClientRect获取元素的位置和尺寸
      const rect = ele?.getBoundingClientRect()!

      // 获取元素的实际样式
      const computedStyle = window.getComputedStyle(ele!)

      // 计算边框宽度
      const borderTopWidth = parseInt(computedStyle.borderTopWidth, 10)
      const borderBottomWidth = parseInt(computedStyle.borderBottomWidth, 10)

      // 计算内边距高度
      const paddingTop = parseInt(computedStyle.paddingTop, 10)
      const paddingBottom = parseInt(computedStyle.paddingBottom, 10)

      // 计算不包括内边距和边框的高度
      const heightWithoutPaddingAndBorder =
        rect.height - paddingTop - paddingBottom - borderTopWidth - borderBottomWidth - extraHeight

      return heightWithoutPaddingAndBorder
    }
    return 0
  }

  useEffect(() => {
    const update = () => setVirtualHeight(getHeight())
    update()

    // 必须用同一个函数引用注册和移除，否则监听器永远不会被清理。
    // 原实现是 `return window.removeEventListener(...)`：立即调用了一个新函数，
    // 既没移除任何东西，effect 的 cleanup 也变成了 undefined。
    const onResize = throttle(update, 150)
    window.addEventListener("resize", onResize)

    return () => {
      onResize.cancel()
      window.removeEventListener("resize", onResize)
    }
  }, [extraHeight, selector])

  return virtualHeight
}

export default useVirtualListHeight
