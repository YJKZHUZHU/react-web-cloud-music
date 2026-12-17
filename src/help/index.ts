/** @format */

import store from "./localStorage"
import dayjs from "dayjs"
import calendar from "dayjs/plugin/calendar"
import {IAllPlayRecordItem} from "@/store/user"
import {PlayerModeEnum} from "@/store/player"

dayjs.extend(calendar)

export interface ArInterface {
  alias?: any[]
  id?: number | string
  name?: string
  tns?: any[]
  [propsName: string]: any
}
export interface PlayRecordItem {
  name?: string
  ar?: ArInterface[]
  time?: number
  id?: number
  [propName: string]: any
}
export interface LiricInterface {
  lyc?: string
  time?: number
}

export interface CatListItemInterface {
  activity: boolean
  category: number
  hot: boolean
  imgId: number
  imgUrl: any
  name: string
  resourceCount: number
  resourceType: number
  type: number
  [props: string]: any
}
export interface CatListInterface {
  name: string
  list: CatListItemInterface[]
}

class Utils {
  /**
   * 数字转整数 如 100000 转为10万
   * @param { } num
   * @param {需要保留的小数位数} point
   */
  static tranNumber(num: number | undefined, point: number = 2) {
    if (!num) return num
    // 将数字转换为字符串,然后通过split方法用.分隔,取到第0个
    const numStr = num?.toString().split(".")[0]
    if (numStr?.length < 6) {
      // 判断数字有多长,如果小于6,,表示10万以内的数字,让其直接显示
      return numStr
    } else if (numStr.length >= 6 && numStr.length <= 8) {
      // 如果数字大于6位,小于8位,让其数字后面加单位万
      const decimal = numStr.substring(numStr.length - 4, numStr.length - 4 + point)
      // 由千位,百位组成的一个数字
      return parseInt(String(num / 10000), 10) + "万"
      // return parseFloat(parseInt((String(num / 10000)), 10) + '.' + decimal) + '万'
    } else if (numStr.length > 8) {
      // 如果数字大于8位,让其数字后面加单位亿
      const decimal = numStr.substring(numStr.length - 8, numStr.length - 8 + point)
      return parseFloat(parseInt(String(num / 100000000), 10) + "." + decimal) + "亿"
    }
  }

  static setTheme(theme: string) {
    store.setStorage("theme", theme)
    this.createTheme(theme)
  }

  static getTheme() {
    const theme: any = store.getStorage("theme")
    this.createTheme(theme)
  }

  static createTheme(theme: string) {
    // let styleLink: any = document.getElementById('theme')
    let body = document.getElementsByTagName("body")[0]
    body.className = `body-wrap-${theme}` // 切换自定义组件的主题
    // if (styleLink) {//假如存在id为theme 的link标签，直接修改其href
    //   // styleLink.href = `/theme/${theme}.css`  // 切换 antd 组件主题
    //   body.className = `body-wrap-${theme}`  // 切换自定义组件的主题
    // } else { // 不存在的话，则新建一个
    //   styleLink = document.createElement('link')
    //   styleLink.type = 'text/css'
    //   styleLink.rel = 'stylesheet'
    //   styleLink.id = 'theme'
    //   styleLink.href = `/theme/${theme}.css`  // 切换 antd 组件主题
    //   body.className = `body-wrap-${theme}`  // 切换自定义组件的主题
    // }
    // document.body.append(styleLink)
  }

  static formatSeconds(ms: number) {
    if (!ms) return "00:00"
    const totalSeconds = Math.floor(ms / 1000)
    const hours = Math.floor(totalSeconds / 3600)
    const minutes = Math.floor((totalSeconds % 3600) / 60)
    const seconds = totalSeconds % 60
    const pad = (num: number) => num.toString().padStart(2, "0")

    const result = [hours, minutes, seconds]
      .filter((item, index) => {
        if (index === 0 && item === 0) return false
        return true
      })
      .map((item) => pad(item))

    return result.join(":") || "00:00"
  }

  static generateIndex(index: number) {
    if (index < 9) {
      return `0${index + 1}`
    }
    return index + 1
  }

  //歌词格式化
  static formatterLyric(lyric: string) {
    const MapLyric = new Map<number, string[]>()
    if (!lyric) return MapLyric
    lyric.split(/[\n]/g).forEach((item) => {
      //去除空的内容
      let temp: string[] = decodeURIComponent(item)
        .split(/\[(.+?)\]/)
        .filter((item) => item !== "")
      if (temp.length !== 0) {
        const time = this.formatterLyricTime(temp.at(0)!)
        MapLyric.set(time, temp)
      }
    })

    return MapLyric
  }

  //动态计算歌词长度
  static lyricWidth(lyric: LiricInterface[]) {
    //sort排序有问题，
    if (!lyric) {
      return 0
    }
    //八倍
    return (
      Math.max.apply(
        Math,
        lyric.map(function (o) {
          return (o.lyc as string).length
        })
      ) * 8
    )
  }

  //歌词时间格式化 00:00.000 -> 128 ms
  static formatterLyricTime(timeStr: string): number {
    if (!timeStr) {
      return 0
    }
    const sp1 = timeStr.split(":")
    const sp2 = sp1[1].split(".")

    const minute = +sp1[0] * 60
    const seconds = +sp2[0]
    const ms = parseFloat(String(+sp2[1] / 1000))
    return +(minute + seconds) + ms
  }

  //生成随机不重复ID
  static createRandomId() {
    return (
      (Math.random() * 10000000).toString(16).substr(0, 4) +
      "-" +
      new Date().getTime() +
      "-" +
      Math.random().toString().substr(2, 5)
    )
  }

  //动态/评论正文的 json 解析缓存。
  //rc-virtual-list 滚动时会对每个可见行反复调用渲染函数，原先直接 JSON.parse(item.json)
  //等于每帧重复解析同一份大对象；另外脏数据会让渲染期抛异常直接白屏。
  //用 WeakMap 按行对象缓存，随列表回收自动释放。
  private static jsonCache = new WeakMap<object, any>()
  static itemInfo<T = any>(item?: {json?: string}): T | null {
    if (!item) return null
    const hit = this.jsonCache.get(item)
    if (hit !== undefined) return hit
    let parsed: any = null
    try {
      parsed = item.json ? JSON.parse(item.json) : null
    } catch (error) {
      parsed = null
    }
    this.jsonCache.set(item, parsed)
    return parsed as T
  }

  //评论时间格式化
  static commentFormatTime(time: any) {
    return dayjs(time).calendar(dayjs(), {
      sameDay: "HH:MM",
      // nextDay: "[明天]",
      // nextWeek: "dddd",
      lastDay: "[昨天] HH:MM",
      lastWeek: "[上个] dddd HH:MM",
      sameElse: "YYYY-MM-DD HH:MM"
    })
  }

  //歌手序列化['华晨宇'，'张杰] -> 华晨宇/张杰

  static formatName(name: ArInterface[], link = "/", target = "name") {
    return name
      ?.map((item) => {
        return item[target]
      })
      .join(link)
  }
  //播放列表

  static formatPlayRecord(data: PlayRecordItem[]) {
    return data?.map((item) => {
      return {
        title: item.name,
        singer: Utils.formatName(item.ar as object[]),
        time: Utils.formatSeconds(item.dt),
        id: item.id
      }
    })
  }

  static formatAllRecord(record: IAllPlayRecordItem[]) {
    return record.map(({song, playCount, score}) => {
      return {
        playCount,
        score,
        ...song
      }
    })
  }

  // 数组对象去重
  static removeRepeat(source: any[], target: string) {
    let hash: any = {}
    return source.reduce(function (memo, item) {
      hash[item[target]] ? "" : (hash[item[target]] = true && memo.push(item))
      return memo
    }, [])
  }

  //评论数格式化
  static formatCommentNumber(commentNumber: number): string | number {
    if (commentNumber < 999) return commentNumber
    if (commentNumber >= 100000) return "10w+"
    // 原来 1000~100000 全部落到最后的 "999+"，1 万条评论也显示 999+
    if (commentNumber >= 10000) return `${Math.floor(commentNumber / 10000)}w+`
    return "999+"
  }
  static findIndex(source: any[], target: number | string, playMode: PlayerModeEnum) {
    let result = -1
    const index = source.findIndex((item) => item.id === target)
    const arr = [...new Array(source.length).keys()].filter((item) => item !== index)
    if (playMode === PlayerModeEnum.order) {
      // 顺序播放
      result = index
    } else if (playMode === PlayerModeEnum.random) {
      // 随机播放,只有一首时播放当前歌曲
      // 原写法 Math.random() * arr.length - 1 因运算符优先级会多减 1，
      // 再经 parseInt 截断后索引偏移、且可能取到 undefined
      result = source.length === 1 ? 0 : arr[Math.floor(Math.random() * arr.length)]
    }
    return result
  }

  static chunkArray<T>(array: T[], chunkSize: number) {
    let chunks = []
    for (let i = 0; i < array.length; i += chunkSize) {
      chunks.push({key: i, list: array.slice(i, i + chunkSize)})
    }
    return chunks
  }
}

export const formatCatList = (sub: CatListItemInterface[], categories: any): CatListInterface[] => {
  let result: CatListInterface[] = []
  Object.keys(categories).forEach((item) => {
    result.push({
      name: categories[item],
      list: sub.filter((items) => +items.category === +item)
    })
  })
  return result
}

export function removeNewlines(str: string): string {
  return str.replace(/[\r\n]/g, "")
}

export function generateNumber(length: number) {
  if (length <= 0) return 0
  return Math.floor(Math.random() * length)
}

export default Utils
