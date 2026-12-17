/** @format */

import {Button, Flex} from "antd"
import {FC, useMemo} from "react"
import {useLocation, history} from "@umijs/max"
import {ITagItem, TAG_LIST} from "@/constants/layout"
import classNames from "classnames"
import {useActiveMenu} from "@/store/app"
import {EditOutlined} from "@ant-design/icons"

const TagsView: FC = () => {
  const location = useLocation()
  const activeMenu = useActiveMenu()

  // selectedTag 直接由 pathname 派生，删掉 state+useEffect 镜像：
  // 同父菜单内切换路由（activeMenu 不变）时高亮不再陈旧；点击跳转后 pathname 更新自然带上高亮
  const selectedTag = location.pathname
  const tagsData = useMemo(() => TAG_LIST.filter((item) => item.parentKey === activeMenu), [activeMenu])

  const handleChange = (tag: ITagItem) => {
    if (tag.key === selectedTag) return
    history.push(tag.path)
  }

  // if (tagsData.length === 0) return <></>

  return (
    <Flex className="h-[60px] ml-[24px]" flex={1} gap={20} wrap="nowrap" align="center">
      {tagsData?.map((item) => {
        const selected = item.path === selectedTag
        return (
          <div
            className={classNames(
              "cursor-pointer hover:text-[var(--text-strong)] hover:font-bold",

              selected ? "text-[var(--text-strong)] font-bold" : "text-[var(--text-2)] "
            )}
            onClick={() => handleChange(item)}
            key={item.path}>
            {item.label}
          </div>
        )
      })}
      {selectedTag === "/attention" && (
        <Button type="primary" shape="round" icon={<EditOutlined />}>
          发动态
        </Button>
      )}
    </Flex>
  )
}

export default TagsView
