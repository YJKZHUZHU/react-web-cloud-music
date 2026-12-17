/** @format */

import React, {useEffect, useRef, useState} from "react"
import VirtualList from "rc-virtual-list"
import {userFolloweds, Followed} from "@/api/care"
import {EnumLocalStorage, getItem} from "@/help/cache"
import {useQuery, useVirtualListHeight} from "@/hooks"
import {Empty, Flex, Spin} from "antd"
import {history, useParams} from "@umijs/max"
import {Image} from "@/components"
import empty from "@/assets/empty.png"
import {useNickName} from "@/store/login"
import classNames from "classnames"
import Utils from "@/help"

export default function () {
  const defaultNickName = useNickName()
  const {nickName = defaultNickName} = useQuery<{nickName: string}>()
  const {uid} = useParams()
  const [list, setList] = useState<Followed[]>([])
  const [loading, setLoading] = useState(false)
  const pageRef = useRef({limit: 30, offset: 0})
  const hasMoreRef = useRef(false)
  const loadingRef = useRef(false)
  // uid 切换后，上一个用户的在途请求响应必须作废，否则会被追加进新列表
  const reqSeqRef = useRef(0)
  const virtualListHeight = useVirtualListHeight(50)

  const getList = async () => {
    if (loadingRef.current) return
    loadingRef.current = true
    const seq = ++reqSeqRef.current
    setLoading(true)
    try {
      const res = await userFolloweds({
        uid: uid!,
        ...pageRef.current
      })
      if (seq !== reqSeqRef.current) return
      setList((prev) => [...prev, ...res.data.followeds])
      hasMoreRef.current = res.data.more
    } catch (error) {
      if (seq === reqSeqRef.current) console.log("error", error)
    } finally {
      if (seq === reqSeqRef.current) {
        loadingRef.current = false
        setLoading(false)
      }
    }
  }
  useEffect(() => {
    if (!uid) return
    // 切换用户：作废旧请求 + 重置分页游标与列表
    reqSeqRef.current++
    loadingRef.current = false
    pageRef.current.offset = 0
    hasMoreRef.current = false
    setList([])
    getList()
  }, [uid])
  const onScroll = (e: React.UIEvent<HTMLElement, UIEvent>) => {
    // Refer to: https://developer.mozilla.org/en-US/docs/Web/API/Element/scrollHeight#problems_and_solutions
    if (
      Math.abs(e.currentTarget.scrollHeight - e.currentTarget.scrollTop - virtualListHeight!) <=
        30 &&
      !loading &&
      hasMoreRef.current
    ) {
      pageRef.current.offset += pageRef.current.limit
      getList()
    }
  }

  if (list.length === 0 && !loading) {
    return (
      <Empty
        imageStyle={{display: "flex", justifyContent: "center", paddingRight: 27}}
        style={{height: virtualListHeight}}
        image={empty}
        description="暂无粉丝"
      />
    )
  }
  return (
    <Flex
      style={{minHeight: virtualListHeight + 30}}
      flex={1}
      vertical
      gap={12}
      className=" bg-[var(--surface)] rounded-[20px] p-[16px]">
      <span className="text-[18px] text-[var(--text-strong)] font-bold">{nickName}的粉丝</span>
      <Spin spinning={loading} description="Loading...">
        {list.length === 0 && !loading ? (
          <Empty
            imageStyle={{display: "flex", justifyContent: "center", paddingRight: 27}}
            style={{height: virtualListHeight}}
            image={empty}
            className=" justify-center flex flex-col"
            description="暂无关注"
          />
        ) : (
          <VirtualList
            onScroll={onScroll}
            itemKey="userId"
            itemHeight={80}
            data={list}
            styles={{verticalScrollBarThumb: {display: "none"}}}
            height={virtualListHeight}>
            {(item: Followed, index) => {
              return (
                <Flex
                  onClick={() => history.push(`/homepage/${item.userId}`)}
                  key={item.userId}
                  align="center"
                  className={classNames(
                    {"bg-[var(--surface-2)]": index % 2 === 0},
                    "h-[120px] px-[12px]",
                    "hover:bg-[var(--hover-bg)] hover:cursor-pointer"
                  )}
                  gap={16}>
                  <div className=" relative">
                    <Image
                      className="cursor-pointer rounded-[50%] w-[80px] h-[80px]"
                      height={80}
                      width={80}
                      size={[80, 80]}
                      multiple={2}
                      src={item.avatarUrl}
                    />
                    {item.avatarDetail && (
                      <img
                        src={item.avatarDetail?.identityIconUrl}
                        width={16}
                        height={16}
                        className=" absolute bottom-[10px] right-0"
                      />
                    )}
                  </div>
                  <Flex align="center" gap={4} flex={1}>
                    <span className="font-bold text-[var(--text-strong)] hover:text-[var(--text-strong)]">
                      {item.nickname}
                      {item?.signature && `(${item.signature})`}
                    </span>
                    {item.vipRights?.associator && (
                      <img
                        className="h-[16px]"
                        alt=""
                        height={16}
                        src={item.vipRights?.associator?.iconUrl}
                      />
                    )}
                  </Flex>

                  <span className=" w-[150px] text-[var(--text-2)]">歌单：{item.playlistCount}</span>

                  <span className=" text-[var(--text-2)] w-[200px] text-right">
                    粉丝：{Utils.tranNumber(item.followeds, 0)}
                  </span>
                </Flex>
              )
            }}
          </VirtualList>
        )}
      </Spin>
    </Flex>
  )
}
