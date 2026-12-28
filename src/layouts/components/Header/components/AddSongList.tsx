/** @format */

import {memo, useState, FC, ReactNode} from "react"
import {Modal, Space, Input, Checkbox, Button, message} from "antd"
import {useBoolean, useRequest} from "ahooks"
import Draggable from "react-draggable"
import {useDraggable} from "@/hooks"
import API from "@/api"
import styles from "../index.scss"

interface IAddSongList {
  reload?: () => void
  /** 自定义触发器（如侧栏「创建的歌单」组头的 + 号）；不传则渲染顶栏「新建歌单」文字链接 */
  trigger?: ReactNode
}

const AddSongList: FC<IAddSongList> = ({reload, trigger}) => {
  const {onStart, onMouseOver, draggableed, bounds, draggleRef, onMouseOut} = useDraggable()
  const [visible, {setFalse, setTrue}] = useBoolean(false)
  const [value, setValue] = useState("")
  const [checked, {toggle}] = useBoolean(false)

  const {run, loading} = useRequest(
    () => API.playlistCreate({name: value, privacy: checked ? 10 : 0}),
    {
      manual: true,
      onSuccess: (response) => {
        if (response.code !== 200) return message.info("歌单创建失败，请稍后再试")
        message.success("歌单创建成功")
        setFalse()
        setValue("")
        toggle(false)
        reload && reload()
      }
    }
  )

  return (
    // stopPropagation：Modal 内容虽经 Portal 渲染到 body，但 React 合成事件按组件树冒泡，
    // 不截断的话弹窗里点输入框会冒泡到外层（如侧栏「创建的歌单」组头的折叠 onClick）
    <div className={styles.addSongList} onClick={(e) => e.stopPropagation()}>
      {trigger ? (
        // 侧栏场景：阻止冒泡，避免触发所在组头的折叠切换
        <span
          onClick={(e) => {
            e.stopPropagation()
            setTrue()
          }}
          className="inline-flex items-center cursor-pointer">
          {trigger}
        </span>
      ) : (
        <a onClick={setTrue}>新建歌单</a>
      )}
      <Modal
        width={300}
        footer={null}
        open={visible}
        onCancel={setFalse}
        maskClosable={false}
        title={
          <div className={styles.title} onMouseOver={onMouseOver} onMouseOut={onMouseOut}>
            创建歌单
          </div>
        }
        onOk={setTrue}
        className={styles.addSongListForm}
        modalRender={(modal) => {
          return (
            <Draggable disabled={draggableed} bounds={bounds} onStart={onStart}>
              <div ref={draggleRef}>{modal}</div>
            </Draggable>
          )
        }}>
        <Space className={styles.content} direction="vertical">
          <Input
            autoFocus
            placeholder="请输入新歌单标题"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <Checkbox checked={checked} onChange={(e) => toggle(e.target.checked)}>
            设置为隐私歌单
          </Checkbox>
          <Button type="primary" loading={loading} disabled={!!!value} onClick={run}>
            创建
          </Button>
        </Space>
      </Modal>
    </div>
  )
}

// memo：父级 Header 重渲染时，新建歌单入口与 Modal 跳过无谓重渲染
export default memo(AddSongList)
