/** @format */
/**
 * 主题设置（还原 V14 原型的交互与观感）：
 * - Header 工具栏「外观」按钮 → 快捷浮层（模式 / 个人主题 / 毛玻璃开关 / 「主题设置…」入口）
 * - 「主题设置…」→ 居中弹窗：左侧实时预览 + 右侧四组选项 + 恢复默认 / 完成
 * 全部状态存于 useThemeStore（本地记忆），由 ThemeProvider 统一落到 DOM 与 antd。
 */
import {FC, useState} from "react"
import {Flex, Modal, Popover, Switch, message} from "antd"
import {
  CloseOutlined,
  DesktopOutlined,
  MoonOutlined,
  RightOutlined,
  SkinOutlined,
  SunOutlined
} from "@ant-design/icons"
import classNames from "classnames"
import {useThemeStore} from "@/store/theme"
import {MODE_LABEL, SKINS, SKIN_LABEL, COVER_LABEL, SkinKey, ThemeMode, CoverStyleKey} from "@/help/theme"
import styles from "./index.scss"

const MODES: {key: ThemeMode; icon: FC}[] = [
  {key: "system", icon: DesktopOutlined},
  {key: "dark", icon: MoonOutlined},
  {key: "light", icon: SunOutlined}
]

const GLASS_LEVELS: {key: string; label: string; value: number}[] = [
  {key: "off", label: "关闭", value: 0},
  {key: "soft", label: "柔和", value: 20},
  {key: "std", label: "标准", value: 34},
  {key: "rich", label: "浓郁", value: 48}
]

const RADIUSES: {key: "s" | "m" | "l"; label: string}[] = [
  {key: "s", label: "紧凑"},
  {key: "m", label: "标准"},
  {key: "l", label: "圆润"}
]

const COVER_STYLES: CoverStyleKey[] = ["square", "vinyl"]

/* ---------------- 共享控件（浮层与弹窗复用，天然与所有入口同步） ---------------- */

export const ModeSeg: FC = () => {
  const mode = useThemeStore((s) => s.mode)
  const setMode = useThemeStore((s) => s.setMode)
  return (
    <div className={styles.seg}>
      {MODES.map(({key, icon: Icon}) => (
        <button
          key={key}
          type="button"
          className={classNames(styles.segBtn, {[styles.on]: mode === key})}
          onClick={() => setMode(key)}>
          <Icon/> {MODE_LABEL[key]}
        </button>
      ))}
    </div>
  )
}

export const SkinRow: FC = () => {
  const skin = useThemeStore((s) => s.skin)
  const customColor = useThemeStore((s) => s.customColor)
  const setSkin = useThemeStore((s) => s.setSkin)
  const setCustomColor = useThemeStore((s) => s.setCustomColor)
  const customActive = skin === "custom"
  return (
    <div className={styles.swatches}>
      {(Object.keys(SKINS) as (keyof typeof SKINS)[]).map((key) => (
        <button
          key={key}
          type="button"
          title={SKIN_LABEL[key]}
          aria-label={SKIN_LABEL[key]}
          className={classNames(styles.swatch, {[styles.on]: skin === key})}
          style={{background: `linear-gradient(135deg, ${SKINS[key][0]}, ${SKINS[key][1]})`}}
          onClick={() => setSkin(key as SkinKey)}/>
      ))}
      {/* 自定义：彩虹底 chip，内嵌原生取色器 */}
      <button
        type="button"
        title={SKIN_LABEL.custom}
        aria-label={SKIN_LABEL.custom}
        className={classNames(styles.swatch, styles.swCustom, {[styles.on]: customActive})}>
        <input
          type="color"
          aria-label="自定义主题色"
          value={/^#[0-9a-f]{6}$/i.test(customColor) ? customColor : "#169987"}
          onChange={(e) => setCustomColor(e.target.value)}/>
      </button>
    </div>
  )
}

const RadiusSeg: FC = () => {
  const radius = useThemeStore((s) => s.radius)
  const setRadius = useThemeStore((s) => s.setRadius)
  return (
    <div className={styles.seg}>
      {RADIUSES.map(({key, label}) => (
        <button
          key={key}
          type="button"
          className={classNames(styles.segBtn, {[styles.on]: radius === key})}
          onClick={() => setRadius(key)}>
          {label}
        </button>
      ))}
    </div>
  )
}

/** 封面形态：方形（Apple Music）/ 黑胶（网易云）。播放面板据此切换封面渲染 */
export const CoverSeg: FC = () => {
  const coverStyle = useThemeStore((s) => s.coverStyle)
  const setCoverStyle = useThemeStore((s) => s.setCoverStyle)
  return (
    <div className={styles.seg}>
      {COVER_STYLES.map((key) => (
        <button
          key={key}
          type="button"
          className={classNames(styles.segBtn, {[styles.on]: coverStyle === key})}
          onClick={() => setCoverStyle(key)}>
          {COVER_LABEL[key]}
        </button>
      ))}
    </div>
  )
}

const GlassSwitch: FC = () => {
  const glass = useThemeStore((s) => s.glass)
  const setGlass = useThemeStore((s) => s.setGlass)
  return (
    <Flex align="center" justify="space-between" className={styles.tgRow}>
      <span className={styles.tgLabel}>
        <SkinOutlined/> 毛玻璃效果
      </span>
      <Switch size="small" checked={glass} onChange={setGlass}/>
    </Flex>
  )
}

const GlassControls: FC = () => {
  const glass = useThemeStore((s) => s.glass)
  const glassBlur = useThemeStore((s) => s.glassBlur)
  const setGlass = useThemeStore((s) => s.setGlass)
  const setGlassBlur = useThemeStore((s) => s.setGlassBlur)
  const activeKey = glass ? String(glassBlur) : "off"
  return (
    <>
      <div className={styles.seg}>
        {GLASS_LEVELS.map(({key, label, value}) => (
          <button
            key={key}
            type="button"
            className={classNames(styles.segBtn, {[styles.on]: activeKey === key || (key !== "off" && activeKey === String(value))})}
            onClick={() => (value === 0 ? setGlass(false) : setGlassBlur(value))}>
            {label}
          </button>
        ))}
      </div>
      <Flex
        align="center"
        gap={10}
        className={classNames(styles.sliderRow, {[styles.dis]: !glass})}>
        <span className={styles.tgLabel}>模糊强度</span>
        <input
          type="range"
          min={0}
          max={60}
          step={2}
          value={glassBlur}
          aria-label="模糊强度"
          onChange={(e) => setGlassBlur(Number(e.target.value))}/>
        <span className={styles.sliderVal}>{glassBlur}px</span>
      </Flex>
    </>
  )
}

/* ---------------- 实时预览（迷你应用窗口，全部走 CSS 变量） ---------------- */

const ThemePreview: FC = () => (
  <div className={styles.pv}>
    <span className={styles.pvG1}/>
    <span className={styles.pvG2}/>
    <div className={styles.pvWin}>
      <div className={styles.pvSide}>
        <span className={styles.pvSearch}/>
        <span className={classNames(styles.pvNav, styles.pvOn)}>
          <i/><b/>
        </span>
        <span className={styles.pvNav}>
          <i/><b/>
        </span>
        <span className={styles.pvNav}>
          <i/><b/>
        </span>
      </div>
      <div className={styles.pvMain}>
        <span className={styles.pvHero}/>
        <span className={styles.pvCards}>
          <i/><i/><i/>
        </span>
      </div>
      <div className={styles.pvPlayer}>
        <span className={styles.pvDisc}/>
        <span className={styles.pvBar}>
          <i/>
        </span>
        <span className={styles.pvDot}/>
        <span className={styles.pvDot}/>
      </div>
    </div>
  </div>
)

/* ---------------- 主题设置弹窗 ---------------- */

export const ThemeModal: FC<{open: boolean; onClose: () => void}> = ({open, onClose}) => {
  const reset = useThemeStore((s) => s.reset)
  return (
    <Modal
      open={open}
      centered
      width={720}
      footer={null}
      closable={false}
      onCancel={onClose}
      className={styles.modal}
      destroyOnHidden>
      <div className={styles.tsHead}>
        <span className={styles.tsIcon}>
          <SkinOutlined/>
        </span>
        <div className={styles.tsTitle}>
          主题设置
          <span className={styles.tsSub}>模式 · 主题色 · 毛玻璃 · 圆角 · 封面形态，全部即时生效并本地记忆</span>
        </div>
        <button type="button" className={styles.tsX} onClick={onClose} aria-label="关闭主题设置">
          <CloseOutlined/>
        </button>
      </div>
      <div className={styles.tsBody}>
        <div className={styles.tsPrev}>
          <div className={styles.cap}>实时预览</div>
          <ThemePreview/>
          <div className={styles.note}>预览随右侧设置即时变化</div>
        </div>
        <div className={styles.tsOpts}>
          <div className={styles.cap}>模式</div>
          <ModeSeg/>
          <div className={styles.cap}>个人主题</div>
          <SkinRow/>
          <div className={styles.cap}>毛玻璃质感</div>
          <GlassControls/>
          <div className={styles.cap}>圆角风格</div>
          <RadiusSeg/>
          <div className={styles.cap}>封面形态</div>
          <CoverSeg/>
        </div>
      </div>
      <div className={styles.tsFoot}>
        <button
          type="button"
          className={styles.resetBtn}
          onClick={() => {
            reset()
            message.success("已恢复默认主题设置")
          }}>
          恢复默认
        </button>
        <button type="button" className={styles.okBtn} onClick={onClose}>
          完成
        </button>
      </div>
    </Modal>
  )
}

/* ---------------- 入口：Header「外观」按钮（浮层 + 弹窗） ---------------- */

const ThemeSettings: FC = () => {
  const [popOpen, setPopOpen] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const mode = useThemeStore((s) => s.mode)

  const ModeIcon = MODES.find((m) => m.key === mode)?.icon || SunOutlined

  return (
    <>
      <Popover
        open={popOpen}
        onOpenChange={setPopOpen}
        trigger="click"
        placement="bottomRight"
        arrow={false}
        content={
          <div className={styles.panel}>
            <div className={styles.cap}>模式</div>
            <ModeSeg/>
            <div className={styles.hr}/>
            <div className={styles.cap}>个人主题</div>
            <SkinRow/>
            <div className={styles.hr}/>
            <GlassSwitch/>
            <div className={styles.hr}/>
            <div className={styles.cap}>封面形态</div>
            <CoverSeg/>
            <div className={styles.hr}/>
            <Flex
              align="center"
              justify="space-between"
              className={styles.entryRow}
              onClick={() => {
                setPopOpen(false)
                setModalOpen(true)
              }}>
              <span>
                <SkinOutlined/> 主题设置…
              </span>
              <RightOutlined className={styles.entryChev}/>
            </Flex>
          </div>
        }>
        <span
          title={`外观：${MODE_LABEL[mode]}`}
          className="w-[30px] h-[30px] rounded-full grid place-items-center cursor-pointer hover:bg-[var(--hover-bg)]">
          <ModeIcon/>
        </span>
      </Popover>
      <ThemeModal open={modalOpen} onClose={() => setModalOpen(false)}/>
    </>
  )
}

export default ThemeSettings
