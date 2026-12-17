/** @format */

import {FC, useEffect} from "react"
import {message, Space, Button} from "antd"
import {useRequest} from "ahooks"
import {history} from "@umijs/max"
import QrCode from "qrcode.react"
import API from "@/api"
import styles from "./index.scss"
import {setLoginCache} from "@/help/cache"
import {useThemeStore} from "@/store/theme"
import {skinColors} from "@/help/theme"

interface IQrLoginProps {
  callback: (info: any) => void
}
const QrLogin: FC<IQrLoginProps> = ({callback}) => {
  const skin = useThemeStore((s) => s.skin)
  const customColor = useThemeStore((s) => s.customColor)
  const [accent] = skinColors({skin, customColor})
  const {data: key, run: refreshKey} = useRequest(API.getQrKey, {
    formatResult: (response) => {
      if (response.code !== 200) {
        message.error("二维码生成失败，请稍后再试")
        return null
      }
      return response.data?.unikey
    }
  })
  const {data: qrUrl = ""} = useRequest(() => API.CreateQr({key}), {
    ready: !!key,
    // 刷新二维码后 key 变化，用新 key 重新生成二维码
    refreshDeps: [key],
    formatResult: (response) => {
      if (response.code !== 200) {
        message.error("二维码生成失败，请稍后再试")
        return ""
      }
      return response.data.qrurl
    }
  })
  const {data, cancel} = useRequest(() => API.CheckQr({key}), {
    ready: !!qrUrl,
    // 二维码变化后，用新 key 重启轮询（cancel 停止轮询后，refreshDeps 会重新触发）
    refreshDeps: [qrUrl],
    pollingInterval: 2000,
    pollingWhenHidden: false,
    onSuccess: async (response) => {
      // console.log("==扫码结果==", response)
      if (response?.code !== 803) {
        callback(response)
        return
      }
      callback(response)

      try {
        setLoginCache(false, true, "", response.cookie)
        // setLoginCache(true, false, "", response.cookie)
        history.push("/")
        return message.success(response.message || "登录成功")
      } catch (error) {
        callback(error)
        throw error
      }
    }
  })
  useEffect(() => {
    // 803 登录成功、800 二维码过期，都应停止轮询，避免反复请求同一过期 key
    if (data?.code === 803 || data?.code === 800) {
      cancel()
    }
  }, [data?.code])

  // 点击刷新：重新获取 key，后续 CreateQr / CheckQr 通过 refreshDeps 自动用新 key 重建并重启轮询
  const handleRefresh = () => {
    refreshKey()
  }

  return (
    <div className="w-[320px]">
      {data?.code === 802 ? (
        <Space direction="vertical" className={styles.loginSuccess}>
          <div className={styles.successIcon}></div>
          <span>扫描成功</span>
          <span>请在手机上确认登录</span>
        </Space>
      ) : (
        <Space size={20} className={styles.qrLogin}>
          <div className={styles.phone} />
          <Space direction="vertical" className={styles.code} size={18}>
            <span>扫码登录</span>
            <div className={styles.container}>
              {data?.code === 800 && (
                <div className={styles.failure}>
                  <span>二维码已失效</span>
                  <Button onClick={handleRefresh} className={styles.reload} size="small" type="primary">
                    点击刷新
                  </Button>
                </div>
              )}

              <QrCode
                value={qrUrl} // 生成二维码的内容
                size={130} // 二维码的大小
                fgColor={accent} // 二维码的颜色（跟随主题色）
              />
            </div>
            <span>使用网易云音乐APP扫码登录</span>
          </Space>
        </Space>
      )}
    </div>
  )
}

export default QrLogin
