/** @format */

import {history, RequestConfig, RuntimeConfig, RuntimeAntdConfig, matchRoutes} from "@umijs/max"
import React from "react"
import {message} from "antd"
import Nprogress from "nprogress"
import "nprogress/nprogress.css"
import qs from "qs"
import {useHistoryStore, pushHistory} from "@/store/history"
import {useLoginStore} from "@/store/login"
import zh_cn from "antd/lib/locale/zh_CN"
import {ThemeProvider} from "@/components/ThemeProvider"
import {login, removeLoginCache} from "./help/cache"

Nprogress.configure({
  showSpinner: false
})

/**
 * 主题设置根容器：把 ThemeProvider（zustand store → DOM 变量 + antd ConfigProvider）
 * 包在整个应用外层，登录页与全部业务页面共享同一主题状态。
 */
export function rootContainer(container: React.ReactNode) {
  return React.createElement(ThemeProvider, null, container)
}

interface IRouteChangeParams {
  routes: any[]
  clientRoutes: any[]
  location: Location
  action: any
  basename: string
  isFirst: boolean
}

export function onRouteChange({location, clientRoutes, ...rest}: IRouteChangeParams) {
  // console.log("clientRoutes", historyList, location, clientRoutes, rest)

  if (login() && location.pathname === "/login") {
    history.replace("/personal-recommendation")
  }
  Nprogress.start()
  setTimeout(() => Nprogress.done(), 500)
  if (location.pathname === "/") {
    history.replace("/personal-recommendation")
  }
  useHistoryStore.setState({
    historyList: pushHistory(useHistoryStore.getState().historyList, location)
  })

  const route = matchRoutes(clientRoutes, location.pathname)?.pop()?.route! as any
  if (route) {
    document.title = route.title || ""
  }
}

/**
 * 登录失效的判定信号。
 * 注意：原实现把 [400, 404, 405, 503] 也当成「未登录」，并直接 localStorage.clear()，
 * 于是任何一个接口路径写错 / 参数不合法 / 上游临时不可用，都会清空用户全部本地数据
 * （播放设置、主题、播放历史、歌单缓存）并踢到登录页。这里只保留登录相关的信号。
 */
const AUTH_FAIL_HTTP_STATUS = [301, 302, 401]
const AUTH_FAIL_BIZ_CODES = [-460]

const handleAuthFail = () => {
  // 精确清除登录凭证，而不是 localStorage.clear() 把无关数据一起清掉
  removeLoginCache()
  useLoginStore.getState().reset()
  message.info("登录已失效，请重新登录")
  if (history.location.pathname !== "/login") {
    history.push("/login")
  }
}

const errorHandler = (error: any) => {
  Nprogress.done()
  const {response, data} = error ?? {}
  const status = response?.status
  const bizCode = data?.code ?? data?.data?.code

  if (
    AUTH_FAIL_HTTP_STATUS.includes(status) ||
    AUTH_FAIL_BIZ_CODES.includes(bizCode)
  ) {
    handleAuthFail()
  }

  // 统一 reject：原实现对未登录返回 undefined（调用方拿到 undefined 后再取 .data 抛 TypeError），
  // 对 302 更是 `return new Promise(() => {})`——永不 resolve，调用方 await 卡死、loading 永不关闭。
  return Promise.reject(error)
}

export const request: RequestConfig = {
  // 挂起请求最长等待 15s：原先 100s 会让卡死的请求一直挂住，loading 永不关闭
  timeout: 15000,
  errorConfig: {
    errorHandler
  },
  withCredentials: true,

  headers: {
    "Content-Type": "multipart/form-data"
  },
  requestInterceptors: [
    (_, options: any) => {
      Nprogress.start()
      const [url, queryString] = options.url?.split("?") || []
      const {cache = false} = options.data || {}
      let obj = Object.create(null)
      if (!cache) {
        obj.timestamp = Date.now()
        obj.randomCNIP = true
      }
      if (queryString) {
        obj = {
          ...obj,
          ...qs.parse(queryString)
        }
      }

      const query = qs.stringify(obj)

      return {
        url: `/api${url}?${query}`,
        options
      }
    }
  ],
  responseInterceptors: [
    (response: any) => {
      // console.log('response===', response.config.url, response)
      Nprogress.done()
      // 301/302 的登录失效统一交给 errorHandler 处理：
      // 原先这里 302 分支 `return new Promise(() => {})` 永不 resolve，
      // 调用方 await 会永久挂起、loading 条永远不关。
      if (response.config.headers?.format) {
        const code = response.data.code || response.data?.data?.code
        const data = response.data || response.data?.data
        if (code === 200) {
          return {
            ...response,
            data: {
              code,
              message: "",
              success: true,
              data: data.data || data
            }
          } as any
        }
        return {
          ...response,
          data: {
            ...(data.data || data),
            code,
            success: false
          }
        }
      }
      return response
    }
  ]
}

export const antd: RuntimeAntdConfig = (memo) => {
  memo.locale = zh_cn

  memo.input ??= {
    autoComplete: "off"
  }

  memo.theme ??= {
    token: {
      colorPrimary: "#169987",
      colorInfo: "#169987",
      wireframe: false
      // colorPrimary: '#00a799', // 全局主色
      // colorLink: '#00a799', // 链接色
      // colorSuccess: '#52c41a', // 成功色
      // colorWarning: '#faad14', // 警告色
      // colorError: '#f5222d', // 错误色
      // fontSize: 14, // 主字号
      // colorTextHeading: '#00A799', // 标题色
      // colorText: '#00A799', // 主文本色
      // colorTextSecondary: 'rgba(0, 0, 0, 0.45)', // 次文本色
      // colorTextDisabled: '#00A799', // 失效色
      // borderRadius: 4, // 组件/浮层圆角
      // colorBorder: '#d9d9d9', // 边框色
      // boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)', // 浮层阴影
    }
    // "algorithm": "dark"
  }
  // memo.theme.algorithm = theme.darkAlgorithm; // 配置 antd5 的预设 dark 算法
  ;(memo as any).appConfig = {
    message: {
      // 配置 message 最大显示数，超过限制时，最早的消息会被自动关闭
      maxCount: 1,
      duration: 1
    }
  }

  return memo
}
