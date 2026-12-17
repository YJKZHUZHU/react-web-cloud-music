/** @format */

import React, {useState} from "react"
import {Tabs} from "antd"
import List from "./components/List"

const SingerList = () => {
  const [key, setKey] = useState("china")
  const items = [
    {key: "china", label: "中国", children: <List type={1} />},
    {key: "europeAndAmerica", label: "欧美", children: <List type={2} />},
    {key: "Korea", label: "韩国", children: <List type={3} />},
    {key: "Japan", label: "日本", children: <List type={4} />}
  ]
  return (
    <Tabs activeKey={key} onChange={(key) => setKey(key)} items={items} style={{width:'100%'}} />
  )
}

export default SingerList
