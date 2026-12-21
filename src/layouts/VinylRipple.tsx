import {useEffect, useRef} from "react"

/**
 * VinylRipple —— ripple.js 的 RhythmDisk 用 React (canvas + rAF) 重写。
 * 忠实还原：旋转封面 + 持续吐出的「带缺口 / 缺口上有亮点」扩散涟漪环。
 * 无外部依赖，样式全部内联，drop-in 即用。
 *
 * 参数名与默认值与原 ripple.js 对齐；额外提供 `playing` 控制启停。
 * 所有绘制参数每帧从 ref 实时读取，改 prop 不需要重启循环；
 * 涟漪队列 / 旋转角等状态用 useRef 持有，暂停后继续时保留（与原版一致）。
 */
export interface VinylRippleProps {
  /** 封面图地址；为空时中心渲染实心圆（黑胶默认态） */
  cover?: string
  /** 画布尺寸（正方形边长），默认 300 */
  size?: number
  /** 中心圆半径；< 1 视为 size 的比例，默认 90 */
  radius?: number
  /** 涟漪出现间隔：数字=固定，数组=[min,max] 随机，默认 [500,1500] */
  interval?: number | [number, number]
  /** 无封面时中心圆颜色，默认 '#0d0d0d' */
  centerColor?: string
  /** 封面边框宽度，默认 4 */
  borderWidth?: number
  /** 封面边框颜色，默认 'rgba(255,255,255,.12)' */
  borderColor?: string
  /** 涟漪圆环线宽，默认 3 */
  rippleWidth?: number
  /** 涟漪颜色，默认 '#ffffff' */
  rippleColor?: string
  /** 涟漪亮点半径，默认 6 */
  pointRadius?: number
  /** 涟漪波纹总开关：是否生成并绘制扩散涟漪。默认 false（关闭），关闭时仍是会转的黑胶，只是没有波纹 */
  showRipples?: boolean
  /** 封面每帧旋转角度（度），默认 0.3 */
  rotateAngle?: number
  /** 是否绘制黑胶同心纹路（唱片条纹），默认 true */
  showGrooves?: boolean
  /** 纹路颜色，默认淡白描边 'rgba(255,255,255,.06)' */
  grooveColor?: string
  /** 相邻纹路的间距（CSS 像素），默认 4 */
  grooveGap?: number
  /** 是否播放动画，默认 true */
  playing?: boolean
  /** 容器类名 */
  className?: string
}

interface Line {
  r: number
  color: [number, number, number, number]
  gapAngle: number
  startAngle: number
}
interface Point {
  angle: number
  x: number
  y: number
  color: [number, number, number, number]
}

// —— 颜色 / 随机工具（移植自 ripple.js 的 utils.js）——
const clamp255 = (n: number) => Math.max(0, Math.min(255, n | 0))
const hexToRgb = (color: string): [number, number, number] => {
  const s = color.trim().toLowerCase()
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(s)
  if (m) {
    let h = m[1]
    if (h.length === 3)
      h = h
        .split("")
        .map((c) => c + c)
        .join("")
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16)
    ]
  }
  const rgb = /rgba?\(([^)]+)\)/.exec(s)
  if (rgb) {
    const p = rgb[1].split(",").map((x) => parseFloat(x))
    return [clamp255(p[0]), clamp255(p[1]), clamp255(p[2])]
  }
  return [255, 255, 255]
}
const randomAngle = () => (Math.PI / 180) * Math.floor(Math.random() * 360)
const randomBetween = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1) + min)

// 一个「基准帧」的时长（ms）。所有推进量都折算成相对它的倍率，使动画与屏幕刷新率无关
const FRAME_MS = 1000 / 60
// 单帧最大步进上限：切回后台标签页 / 掉帧时，dt 可能极大，钳住避免一次涌出一堆涟漪或环瞬间放大
const MAX_DT = 100

const containerStyle: React.CSSProperties = {position: "relative", overflow: "hidden"}
const canvasStyle: React.CSSProperties = {display: "block", background: "transparent"}
const coverStyle = (r: number): React.CSSProperties => ({
  width: r * 2,
  height: r * 2,
  borderRadius: "50%",
  objectFit: "cover",
  position: "absolute",
  left: 0,
  right: 0,
  top: 0,
  bottom: 0,
  margin: "auto",
  willChange: "transform"
})

export const VinylRipple = (props: VinylRippleProps) => {
  const {
    cover = "",
    size = 300,
    radius = 90,
    interval = [500, 1500],
    centerColor = "#0d0d0d",
    borderWidth = 4,
    borderColor = "rgba(255,255,255,.12)",
    rippleWidth = 3,
    rippleColor = "#ffffff",
    pointRadius = 6,
    showRipples = false,
    rotateAngle = 0.3,
    showGrooves = true,
    grooveColor = "rgba(255,255,255,.06)",
    grooveGap = 4,
    playing = true,
    className
  } = props

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const coverRef = useRef<HTMLImageElement>(null)

  // 循环内的可变状态放 ref：跨渲染/暂停恢复保留，与原版 RhythmDisk 实例语义一致
  const linesRef = useRef<Line[]>([])
  const pointsRef = useRef<Point[]>([])
  const rateRef = useRef(0)
  const lastRippleRef = useRef(0)
  const minIntervalRef = useRef(0)
  const rotateRef = useRef(0)
  const frameRef = useRef<number | null>(null)
  const initedRef = useRef(false)
  // 上一帧的时间戳，用于换算真实 dt；每次启动/恢复时重置，避免跨暂停的大间隔
  const lastTimeRef = useRef<number | null>(null)

  // 最新参数写进 ref，循环每帧读 cfg.current，改 prop 无需重启 rAF
  const cfg = useRef({
    size,
    radius,
    interval,
    centerColor,
    borderWidth,
    borderColor,
    rippleWidth,
    rippleColor,
    pointRadius,
    showRipples,
    rotateAngle,
    showGrooves,
    grooveColor,
    grooveGap
  })
  cfg.current = {
    size,
    radius,
    interval,
    centerColor,
    borderWidth,
    borderColor,
    rippleWidth,
    rippleColor,
    pointRadius,
    showRipples,
    rotateAngle,
    showGrooves,
    grooveColor,
    grooveGap
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    // —— Retina / 高分屏适配 ——
    // 画布按 devicePixelRatio 放大到物理像素，再用 CSS 尺寸显示；ctx 整体缩放一次，
    // 之后所有绘制坐标仍按 CSS 像素书写。否则在 Mac(dpr 2~3) 上环与边缘按 1× 采样，发虚有锯齿。
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1
    const cssSize = cfg.current.size
    canvas.width = Math.round(cssSize * dpr)
    canvas.height = Math.round(cssSize * dpr)
    canvas.style.width = cssSize + "px"
    canvas.style.height = cssSize + "px"
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    if (!initedRef.current) {
      const {interval: iv} = cfg.current
      const isRnd = Array.isArray(iv)
      minIntervalRef.current = isRnd
        ? randomBetween(iv[0], iv[1])
        : (iv as number)
      initedRef.current = true
    }
    // 每次（重）启动都重置时间基准，首帧 dt=0，不因暂停期间的墙钟流逝而突变
    lastTimeRef.current = null

    // —— 可复用绘制：暂停/首帧也要能静态画出黑胶本体（含唱片条纹）——
    const drawGrooves = (center: number, r: number, c: typeof cfg.current) => {
      if (!c.showGrooves) return
      ctx.save()
      ctx.strokeStyle = c.grooveColor
      ctx.lineWidth = 1
      const grooveStart = r + c.borderWidth
      for (let gr = grooveStart + c.grooveGap; gr <= center; gr += c.grooveGap) {
        ctx.beginPath()
        ctx.arc(center, center, gr, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.restore()
    }
    const drawBorder = (center: number, r: number, c: typeof cfg.current) => {
      ctx.beginPath()
      ctx.arc(center, center, r + c.borderWidth / 2, 0, Math.PI * 2)
      ctx.closePath()
      ctx.strokeStyle = c.borderColor
      ctx.lineWidth = c.borderWidth
      ctx.stroke()
    }
    const drawCenterFill = (center: number, r: number, c: typeof cfg.current) => {
      ctx.beginPath()
      ctx.arc(center, center, r, 0, Math.PI * 2)
      ctx.closePath()
      ctx.fillStyle = c.centerColor
      ctx.fill()
    }
    // 静态帧：纹路 + 边框 +（无封面时的）中心圆。有封面时中心交给 DOM img，不覆盖它
    const paintStatic = () => {
      const c = cfg.current
      const center = c.size / 2
      const r = c.radius < 1 ? c.size * c.radius : c.radius
      ctx.clearRect(0, 0, c.size, c.size)
      drawGrooves(center, r, c)
      drawBorder(center, r, c)
      if (!coverRef.current) drawCenterFill(center, r, c)
    }

    const loop = (now: number) => {
      let dt = lastTimeRef.current === null ? 0 : now - lastTimeRef.current
      lastTimeRef.current = now
      if (dt < 0) dt = 0
      else if (dt > MAX_DT) dt = MAX_DT
      // step = 本帧相对 60fps 基准帧推进了多少（120Hz≈0.5，掉帧时>1），令节奏与刷新率解耦
      const step = dt / FRAME_MS
      const c = cfg.current
      const center = c.size / 2
      const r = c.radius < 1 ? c.size * c.radius : c.radius
      const isRnd = Array.isArray(c.interval)

      ctx.clearRect(0, 0, c.size, c.size)

      // 0. 黑胶同心纹路（唱片条纹）：底层绘制，涟漪 / 边框 / 封面叠在其上
      drawGrooves(center, r, c)

      // 1~6. 涟漪波纹：受开关控制。关闭时不生成、不绘制，并清空已有涟漪（下次开启从干净态生长）
      if (c.showRipples) {
        // 1. 移除已超出画布的涟漪
        if (linesRef.current[0] && linesRef.current[0].r > c.size) {
          linesRef.current.shift()
          pointsRef.current.shift()
        }

        // 2. 按间隔生成新涟漪
        if (rateRef.current - lastRippleRef.current >= minIntervalRef.current) {
          if (isRnd) {
            const [a, b] = c.interval as [number, number]
            minIntervalRef.current = randomBetween(a, b)
          }
          const [cr, cg, cb] = hexToRgb(c.rippleColor)
          linesRef.current.push({
            r: r + c.borderWidth + c.rippleWidth / 2,
            color: [cr, cg, cb, 1],
            gapAngle: 0,
            startAngle: 0
          })
          pointsRef.current.push({angle: randomAngle(), x: 0, y: 0, color: [cr, cg, cb, 1]})
          lastRippleRef.current = rateRef.current
        }

        // 3. 按真实时间推进每条环：半径随 dt 增长，算透明度与缺口
        linesRef.current.forEach((line, i) => {
          line.r += step
          line.color[3] = (center - line.r) / (center - r)
          line.gapAngle = Math.asin(c.pointRadius / 2 / line.r) * 2
          line.startAngle = pointsRef.current[i].angle + line.gapAngle
        })

        // 4. 同步亮点坐标
        linesRef.current.forEach((line, i) => {
          const p = pointsRef.current[i]
          p.x = center + line.r * Math.cos(p.angle)
          p.y = center + line.r * Math.sin(p.angle)
          p.color = line.color
        })

        // 5. 画涟漪环（留缺口）
        linesRef.current.forEach((line) => {
          ctx.beginPath()
          ctx.arc(
            center,
            center,
            line.r,
            line.startAngle,
            line.startAngle + Math.PI * 2 - line.gapAngle * 2
          )
          ctx.strokeStyle = `rgba(${line.color.join(",")})`
          ctx.lineWidth = c.rippleWidth
          ctx.stroke()
        })

        // 6. 画亮点
        pointsRef.current.forEach((p) => {
          ctx.beginPath()
          ctx.arc(p.x, p.y, c.pointRadius, 0, Math.PI * 2)
          ctx.closePath()
          ctx.fillStyle = `rgba(${p.color.join(",")})`
          ctx.fill()
        })
      } else if (linesRef.current.length) {
        linesRef.current = []
        pointsRef.current = []
      }

      // 7. 封面边框
      drawBorder(center, r, c)

      // 8. 中心：封面旋转 或 实心圆
      if (coverRef.current) {
        rotateRef.current += c.rotateAngle * step
        coverRef.current.style.transform = `rotate(${rotateRef.current}deg)`
      } else {
        drawCenterFill(center, r, c)
      }

      rateRef.current += dt
      frameRef.current = requestAnimationFrame(loop)
    }

    // 播放时跑帧循环；暂停/未播放时至少静态画一帧（纹路等本体不依赖循环）
    if (playing) frameRef.current = requestAnimationFrame(loop)
    else paintStatic()
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    }
    // 播放切换 / 尺寸变化 / 换封面时启停并重建画布（暂停换封面也要重画静态帧）；
    // 其余参数通过 cfg ref 实时生效，状态保存在 ref 里，恢复播放不重置涟漪队列
  }, [playing, size, cover])

  const realRadius = radius < 1 ? size * radius : radius

  return (
    <div className={className} style={{...containerStyle, width: size, height: size}}>
      <canvas
        ref={canvasRef}
        style={{...canvasStyle, width: size, height: size}}
      />
      {cover ? (
        <img ref={coverRef} src={cover} alt="" style={coverStyle(realRadius)} />
      ) : null}
    </div>
  )
}

export default VinylRipple
