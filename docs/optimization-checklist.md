> 豆芽音乐 · 性能与代码优化清单
> 审查日期：2026-12-16 · 分支：feature/ai
> 范围：src 下约 2.2 万行手写代码（UmiJS Max 4 + React 18 + zustand 4 + antd 5 + tailwind 3）
> 方式：构建体积 / 运行时渲染 / 代码质量三路静态审查，高影响结论已逐条读原文核验
> 用法：按编号从上往下解决，每条含「位置 → 改法 → 如何验证」。修完把 `[ ]` 改成 `[x]`。

---

## 目录

- [P0 确定 bug（会真实出错，优先修）](#p0-确定-bug会真实出错优先修)
- [P1-A 运行时性能](#p1-a-运行时性能)
- [P1-B 产物体积与首屏](#p1-b-产物体积与首屏)
- [P2 架构与可维护性](#p2-架构与可维护性)
- [已确认没问题的部分（不要重复优化）](#已确认没问题的部分不要重复优化)
- [建议动手顺序](#建议动手顺序)
- [待确认 / 需运行时取证](#待确认--需运行时取证)

---

## P0 确定 bug（会真实出错，优先修）

### [x] P0-1 `Artists` 在 early return 之后调用 hooks → 白屏崩溃

- **位置**：`src/components/Artists/index.tsx:110`
- **现状**：`if (!data || data.length === 0) return null` 出现在 `useSetShowPlayer()`（:112）、`useRef`、`useMemo` **之前**。
- **后果**：data 由空变有时抛 `Rendered more hooks than during the previous render`，组件所在页面白屏。该组件被几乎所有列表行使用（attention / latest-music / ListTable / album / 详情页），触发概率高。
- **改法**：把 `useSetShowPlayer` / `useRef` / `useMemo` / 内部函数定义全部移到 early return **之上**；空数据判断只保留在 JSX 返回处。
- **验证**：构造 `data={[]}` → 再切成有数据（如切换一个艺人动态的评论列表），控制台无 hooks 警告。

### [x] P0-2 `useVirtualListHeight` 的 cleanup 根本没返回函数 → resize 监听永久泄漏

- **位置**：`src/hooks/useVirtualListHeight.ts:34-45`（同型错误：`src/layouts/PlayHistoryLayout.tsx:36-50`）
- **现状**：

  ```ts
  window.addEventListener("resize", () => { ... })   // 匿名函数 A
  return window.removeEventListener("resize", () => { console.log("移除监听") })  // 匿名函数 B，且立即执行
  ```

  这是**立即调用** `removeEventListener`（传入的是另一个新函数，什么都没移除），它的返回值 `undefined` 才是 effect 的 cleanup。
- **后果**：监听永不移除。全项目 **19 个调用点**（attention:28、fan:24、follows:25、video/index:32、collect 各 tab、search-detail:23、components/Layout.tsx:15 …），每切一次路由累积一个；回调里做 `getBoundingClientRect + getComputedStyle`（强制同步布局）并向已卸载组件 setState。`PlayHistoryLayout` 那份还导致**任意页面空白点击**都触发一次 store 写入。
- **改法**：

  ```ts
  const onResize = throttle(() => setVirtualHeight(getHeight()), 150)
  window.addEventListener("resize", onResize)
  return () => { window.removeEventListener("resize", onResize); onResize.cancel() }
  ```

- **验证**：DevTools → Memory 或用 `getEventListeners(window).resize.length`，路由来回切 10 次后数量应保持不变。

### [x] P0-3 全局 errorHandler 把 404/400/503 当"未登录"，并留下永不 resolve 的 Promise

- **位置**：`src/app.ts:53-65`、`src/app.ts:110-112`
- **现状**：`code = [301,400,404,405,302,503]` 一律 `localStorage.clear()` + 跳登录；302 分支 `return new Promise(() => {})`。
- **后果**：任何接口 404/400 都会清空用户全部本地数据（播放设置、主题、播放历史、歌单缓存）并踢到登录页；挂起的 Promise 永不释放，调用方 `await` 卡死、loading 永远不关、内存无法回收。真正的 401 反而没被处理。
- **改法**：未登录只认后端约定的业务 code（301/302/-460）或 HTTP 401；`localStorage.clear()` 换成 `removeLoginCache()` 精确清登录键；302 分支改 `throw` 或返回带标记的 rejection，让调用方走 catch。
- **验证**：把某个接口路径改错触发 404，确认不再跳登录、不丢本地设置。

### [x] P0-4 `playlistDetail` catch 里把 loading 设成 `true`；LRU 淘汰假设错误

- **位置**：`src/store/playlistDetail.ts:85`、`src/store/playlistDetail.ts:77-79`
- **现状**：`catch { set({ loading: true }) }`；裁剪用 `Object.keys(...).at(-1)` 想删最旧项，但整数键对象按数值升序排列，删的是**最大 id**；且为删一个键做了 `JSON.parse(JSON.stringify(get().data))` 整份深拷贝。
- **后果**：一次请求失败后 `useLoading()` 恒真，页面永久转圈；缓存淘汰形同虚设，热点歌单被错删。
- **改法**：catch 里 `loading: false`（放 finally 更稳）；缓存改 `Map<number, IPlaylistDetails>`（保插入序、`map.delete(map.keys().next().value)` O(1) 淘汰最旧）。
- **验证**：断网/改错 id 触发失败，转圈应停止；连续打开 11 个歌单，检查被淘汰的是第一个而非最后一个。

### [~] P0-5 存储型 XSS：他人 UGC 直接进 dangerouslySetInnerHTML（注入已消除；密码落盘待产品确认）

- **位置**：`src/components/HighlightMentions.tsx:11-20`、`src/components/WithEmoji.tsx:22`
- **调用点**：`src/pages/attention/index.tsx:325`、`src/pages/care/dynamic.tsx:343`（`info.msg`），`src/components/CommentItem.tsx:40`（评论内容）
- **现状**：`HighlightMentions` 只把 `@xxx` 替换成 span，**其余正文原样**塞进 innerHTML；`WithEmoji` 同理，且 `alt="${src}"` 也未转义。
- **后果**：网易云用户评论/动态里写 `<img src=x onerror=...>` 即可在本域执行脚本。风险被下面两条放大：`src/store/login.ts:29-38` 的 persist 无 `partialize`，把 `emaliPassword`（明文）和 `phonePaswordMd5` 一起落盘；cookie 存在 localStorage（`src/help/cache.ts:29-39`）。一次 XSS = 完整登录态被拖走。
- **改法**：
  1. 两个组件都改成 React 节点渲染：正则 `split` 出片段后 `map` 成 `<span>` / `<img>`，不走 innerHTML。
  2. `src/store/login.ts` 加 `partialize`，只留 `email/phone/nickName/remember` 布尔，**密码与 md5 永不落盘**。
  3. 顺手删除同样有注入隐患且已无引用的 `Utils.highLight`（`src/help/index.ts:187`，用户关键词直接进 `new RegExp` 未转义，非法正则还会抛异常）。
- **验证**：本地渲染一条内容为 `<img src=x onerror=alert(1)>` 的评论，应显示为文本而非执行。
- **注**：`src/pages/login/index.tsx:56` 的 `console.log("values", values)` 会把明文密码打进日志，但生产构建已被 `.umirc.ts:19` 的 `transform-remove-console` 剥离，**线上不泄露**；开发环境仍建议删掉这行。

### [x] P0-6 切歌竞态：`getSongInfo` 五个串行 await 无任何校验

- **位置**：`src/store/player.ts:759-837`（失败分支 `:782-783`，未复位的 loading 在 `:778`）
- **现状**：多次 `await` 之间无 id/序列校验；全仓库 **0 处** AbortController/requestId。
- **后果**：快速连点两首歌，慢返回的那首覆盖 `songObj/songUrl/lyric` → "列表显示 B、实际播 A"。`checkMusic` 失败时直接 `return message.warning(...)`，前面设的 `loading: true` 无人复位，全局 loading 卡死。
- **改法**：入口 `const seq = ++lastSongSeq`，每个 await 后 `if (seq !== lastSongSeq) return`；失败分支和 catch 里补 `set({ loading: false })`；给 `checkMusic/getSongUrl` 透传 AbortController。
- **验证**：连点 3 首歌，最终播放的应与最后一次点击一致，且 loading 会关闭。

### [x] P0-7 原地 push 导致 store 永不更新

- **位置**：`src/pages/playList/index.tsx:99-106`（关联：`src/hooks/usePlayRecord.ts:22`）
- **现状**：`let result = playHistory; result.push(...); setPlayHistory(result)` —— 同一个引用，zustand `Object.is` 判等后不通知订阅者；usePlayRecord 依赖数组写成 `[playHistory, playHistory, playRecord]`（重复项 + 漏 `allPlayRecord`）。
- **后果**：「添加到播放列表」UI 不刷新，同时 store 内的数据已被污染（跳过 set 直接改了 state）。
- **改法**：`setPlayHistory([...playHistory, ...newTracks])`；补齐 deps。
- **验证**：播放列表里添加歌曲，列表应立即出现新项。

### [x] P0-8 搜索高亮未转义正则（输入 `(` 即崩）+ 评论数格式化逻辑错

- **位置**：`src/layouts/components/Header/components/Search.tsx:125,244`（及 130/137/144/151/156/163）、`src/pages/search-detail/components/Single.tsx:56`；`src/help/index.ts:248-251`
- **现状**：每行每渲染 `new RegExp(keywords, "g")`，元字符未转义；`formatCommentNumber` 为 `<999` 原样、`>100000` → `10w+`、**其余全部 `999+`**。
- **后果**：用户搜索框输入 `(` 或 `[` 触发渲染期抛异常；1000～100000 的评论数全显示成 999+。
- **改法**：`const pattern = useMemo(() => new RegExp(_.escapeRegExp(keywords), "g"), [keywords])` 在父级算一次下发；`formatCommentNumber` 补 1 万 / 10 万分级。另外 `src/components/HighlightText/index.tsx:22-58` 用 DOM `surroundContents` 注入、deps 只有 `[content]` 且不清理旧节点，行复用会残留高亮，一并改。
- **验证**：搜索 `(`、`*`、`1+`；查看一条 3000 评论的视频/歌曲，数字应显示 3000 或 3000+。

### [x] P0-9 `global.ts` 覆写原生 `Number.prototype.toFixed`

- **位置**：`src/global.ts:18-80`
- **后果**：污染所有依赖（antd 数字格式化、dayjs、react-player 进度条）的取整行为；该自实现与原生在负数、指数计数、`this` 类型上并不等价；`global.ts` 随首屏同步执行，且这段代码永远无法 tree-shake。
- **改法**：删除补丁，需要处改 `Utils.toFixed(num, len)` 显式调用。顺带把 `src/global.ts:5-7` 的 `@vercel/analytics` `inject()` 改为 document 层异步加载。
- **验证**：`grep -rn "toFixed" src --include=*.tsx`，逐个确认调用点。

---

## P1-A 运行时性能

### [x] P1-1（最大一处）播放期间每 300ms 一次全量 `JSON.stringify` + 同步写 localStorage

- **位置**：`src/layouts/Footer.tsx:138-141`（onProgress）、`Footer.tsx:327`（`progressInterval={300}`）、`src/store/player.ts:735-737`（setPlayerObj）、`src/store/player.ts:893-908`（partialize）、`src/store/player.ts:878-887`（lyric 的 replacer）
- **根因**：zustand 4.5.2 的 persist 对**每一次 set** 无条件执行 `partialize({...get()}) + JSON.stringify + localStorage.setItem`（已核对 `node_modules/zustand/esm/middleware.mjs`）。`playerObj` 虽不在 partialize 里，但序列化照样发生 —— partialize 含 `lyric`（replacer 每次把整个 Map `Array.from` 再 stringify）、`playHistory`、`playRecord`、`songObj`。
- **放大器**：音量 Slider 每个拖动事件一次 set + 写盘（`Footer.tsx:102-105`）；任意页面空白点击也写盘（见 P0-2）；`Footer.tsx:139` 每次 tick 还 `console.log("==播放进度==", state)` 序列化对象（生产被剥离，dev 下明显拖慢）。播放历史越长、歌单越大越卡。
- **影响面**：播放期间**所有页面**——Footer / PlayerLayout / PlayHistoryLayout 全局常驻（`src/layouts/index.tsx:57-64`），视频详情页也在后台付费。
- **改法**（任选，①最优）：
  1. 把 `playerObj`、`volum` 移出持久化 store（单独建非持久化 store，或用 ref）。
  2. 给 persist 换节流 storage：

     ```js
     let t; setItem: (n, v) => { clearTimeout(t); t = setTimeout(() => localStorage.setItem(n, v), 1000) }
     ```

- **验证**：Performance 面板录制播放 10s，long task 应显著减少；Timeline 里不再出现每 300ms 的 `localStorage.setItem`。

### [x] P1-2 Footer 订阅整个 `playerObj` → 全站底栏每秒约 3.3 次整树重渲染

- **位置**：`src/layouts/Footer.tsx:80`（`usePlayerObj()`）、`Footer.tsx:63`（外层 memo）、`Footer.tsx:205`（渲染期读 `playRef.current.getCurrentTime()`）
- **根因**：每次 onProgress 都是新对象引用，外层 `React.memo` 对内部订阅无效。
- **改法**：只订阅数值 —— `usePlayer(s => s.playerObj.playedSeconds)`（`src/store/player.ts:917-990` 已是这种细粒度 hook 风格，加一个 selector 即可）。
- **验证**：React DevTools Profiler 勾选 "Record why each component rendered"，底栏子树应只在必要时重渲染。

### [x] P1-3 5 个 selector 返回新数组却没包 `useShallow` → store 任意 set 整页重渲染

- **位置**：`src/store/top.ts:422`（`useGlobalList` filter）、`src/store/personalRecommendation.ts:447`（`useNewSong` slice）、`src/store/songList.ts:371,381-392`（`useHotTags`/`useReduceSubCatlist`）、`src/store/user.ts:616-621`（`useCreatorSongList`/`useFavoriteSongList`）
- **后果**：top 页 / 首页整页（无 memo）在 init 的每次 loading 翻转中全量重渲染，并叠加 P1-5 的全量落盘。
- **改法**：`useShallow(selector)`（项目里 `src/hooks/useApp.ts:15` 已是正确写法，照抄），或 selector 取原数组、组件内 `useMemo` 派生。
- **验证**：Profiler 中页面重渲染次数应从"每次 loading 翻转"降为"数据真正变化时"。

### [x] P1-4 进度条拖拽逐帧 seek，且受控值与 300ms 回写互相打架

- **位置**：`src/layouts/Footer.tsx:214-217`（onChange 里直接 seekTo）、`Footer.tsx:245`（`value={playerObj.playedSeconds}`）
- **改法**：改 `onAfterChange={v => playRef.current?.seekTo(v)}`；拖动期间用本地 state 接管 `value`，松手后交还。
- **验证**：拖动进度条应跟手、无回弹抖动，Network 里不再刷 seek 请求。

### [~] P1-5 无 partialize（已修 4 个 store，login 待产品确认） 的 persist store：loading 翻转与大列表也落盘

- **位置**：`src/store/playlistDetail.ts:104-105`、`src/store/top.ts:408`、`src/store/user.ts:577`、`src/store/personalRecommendation.ts:428`、`src/store/login.ts:37`；不一致项：`src/store/songList.ts:347-354`（partialize 竟包含 `loading`）、`src/store/latestMusic.ts:290`（用 sessionStorage，其余用 localStorage）
- **后果**：刷新前若请求在飞，重载后 spinner 恒真（persist 回来的 `loading: true`）；`top.ts` 把几十个歌单全量 JSON 写 localStorage，逼近 5MB 配额时 zustand 只在 console 报错、数据静默丢。
- **改法**：统一约定 —— partialize 只持久化纯业务数据，`loading`/`error`/瞬时 UI 态一律不落盘；storage 选型统一。
- **验证**：`localStorage.getItem('topStore')` 看体积与字段。

### [x] P1-6 无限滚动竞态：stale closure + 用 state 做并发守卫

- **位置**：`src/pages/attention/index.tsx:67-77`、`src/pages/care/fan.tsx:33,44-55`、`src/pages/care/follows.tsx:34,45-56`、`src/pages/care/dynamic.tsx:71-74,82-92`、`src/pages/search-detail/index.tsx:47-65,62-64,72-82`、`src/pages/hot-comment-list/index.tsx:45,57-67`、`src/hooks/useAlbumContent.ts:14-22`（空依赖 + Promise.all 无 catch + 卸载后 setData）
- **根因**：`setList([...list, ...])` 读旧闭包；`!loading` 是异步提交的 state，同帧可重复进入。
- **后果**：重复请求、丢页、offset 连加；快速切 tab 时旧响应覆盖新 tab 数据；devtools 出现卸载后 setState 警告。
- **改法**：`setList(prev => [...prev, res])` + `loadingRef.current` 互斥（滚动事件因有 loading 兜底，不强制 throttle）。中期：这类"按 key 缓存 + 分页"的列表交给 TanStack Query，store 只留 UI 态。
- **验证**：快速滚动到底并切换 tab，Network 无重复同参请求，列表无重复项。

### [~] P1-7 大列表缺 key / 缺 memo / 未虚拟化（key 与 memo 已修，虚拟化待做）

- **位置**：`src/pages/playList/components/ListTable.tsx:17,37-88`（千曲歌单全量渲染、无 memo）；父页 `src/pages/playList/index.tsx:46,52` 订阅 `usePlayHistory/usePlayRecord` → **每切一首歌整页+整表重渲染**，`:114` `data={... || []}` 新数组引用；`src/pages/album/index.tsx:82-133` 的 `songList.map` 整文件 **0 个 key**；`src/components/Comment/index.tsx:112,134` `key={index}` + `CommentItem` 无 memo
- **改法**：表格外层套项目已有的 `VirtualList`；`React.memo(ListTable)`；切歌所需状态改 `usePlayer.getState()` 按需读取；album 表补 `key={song.id}`；评论 `key={item.commentId}` + `React.memo(CommentItem)`；`HighlightMentions` 内部把 state+effect 算派生值改成 `useMemo`（`:7-15`，每次挂载多一次 setState 渲染）。
- **验证**：打开千曲歌单，Performance 中 commit 耗时应下降一个量级。

### [x] P1-8 PlayerLayout 歌词子树重渲染（已修）

- **位置**：`src/layouts/PlayerLayout.tsx:54`（订阅 `useActiveLyric`）、`:154-169`（每次 `[...lyric.values()].map` 全量 diff 上百行）、`:207`（同组件挂 `Comment`）、`src/store/player.ts:951-966`（`useActiveLyric` 选择器在**每次 store set** 都做 Map 展开 + filter，含 300ms tick）
- **改法**：歌词列表抽 `<LyricList>` 并 `React.memo`；Comment 区块同样 memo；`showPlayer &&` 懒渲染；selector 内部先判 `lyric` 引用是否变化再展开。
- **验证**：关闭播放面板后，Profiler 中该行组件不应再随 tick 重渲染。

### [x] P1-9 图片懒加载 + 每帧 JSON.parse 已修

- **位置**：`src/components/Image.tsx:18`（传裸 `placeholder`；rc-image 内部 `placeholder && placeholder !== true` 才算自定义占位，见 `rc-image@7.6.0/lib/Image.js:52`）；全仓无 `loading="lazy"`；`src/pages/attention/index.tsx:284,116,85`、`src/pages/care/dynamic.tsx:302,130,99` 每帧对可见行做 2-3 次 `JSON.parse(item.json)`
- **改法**：`<AntImage loading="lazy" placeholder={<Skeleton.Image active />} ... />`；JSON 在拉数据时解析一次并存解析后的结构。
- **验证**：滚动长列表时 Performance 里 `JSON.parse` 的 self time 应接近 0。

### [x] P1-10 视频清晰度缓存 stale closure + 切视频不清

- **位置**：`src/pages/video-detail/index.tsx:91-96,142-146`、`src/pages/mv-detail/index.tsx:83-88,134-138`
- **后果**：`setMvUrlInfo({...mvUrlInfo, [t||r]: url})` 用过期闭包 state，且按码率为 key 跨视频复用 → 同路由内切 vid 后命中旧直链（直链会过期），表现为白屏/反复加载。
- **改法**：`setMvUrlInfo(prev => ({ ...prev, ... }))` + `useEffect(() => setMvUrlInfo(undefined), [vid])`。
- **验证**：在 MV 页切换视频源，不再出现空画面。

### [x] P1-11 登录页验证码倒计时 setInterval 卸载不清理

- **位置**：`src/pages/login/index.tsx:117-126`
- **后果**：timer id 存局部变量、仅归零时 clear；倒计时中离开页面定时器永久存活并对已卸载组件 setState；副作用写在 updater 内（StrictMode 双调用会竞态）。
- **改法**：用 `useRef` 持有 timer，在 `useEffect` cleanup 里 `clearInterval`。

### [x] P1-12 `historyList` 无上限增长，每次路由变更整数组写 sessionStorage

- **位置**：`src/app.ts:42-44`（去重逻辑被注释）、`src/store/history.ts:14-24`（persist 无 partialize）、`src/store/history.ts:27-41`（模块级 subscribe→console.log 调试脚手架，且 `unsub2()` 在 `src/app.ts:44` 每次路由变更被调用，首次路由后即失效）
- **改法**：上限 50 截断或恢复按 pathname 去重；删除调试订阅；加 partialize。

### [x] P1-13 `personalRecommendation.init` 串行 5 个请求

- **位置**：`src/store/personalRecommendation.ts:409-419`
- **后果**：首屏 TTI = 5 个 RTT 之和；每段 set 又触发 P1-3 整页重渲染 + P1-5 全量落盘。
- **改法**：`Promise.all` 并发（`src/store/top.ts:374` 已是并发写法）。
- **验证**：Network 瀑布应从阶梯变齐平。

---

## P1-B 产物体积与首屏

### [x] P1-14 播放器全家桶进入每一个页面的首屏 chunk

- **位置**：`src/layouts/index.tsx:11-12`（静态 import `Footer` / `PlayerLayout`）、`:63`（无条件渲染）；`src/layouts/Footer.tsx:18`（react-player）；`src/layouts/PlayerLayout.tsx:9-11`（`@better-scroll/core` + `scroll-bar` + `mouse-wheel`）
- **后果**：路由级分包本身是好的，但所有页面的公共壳（layout chunk）里含播放器全家桶；歌词/滚动 UI 只有播放时才可见，却每页下载解析。
- **改法**：`React.lazy` + `Suspense`，用 store 里已有的 `isPlay`/`showPlayer` 在首次播放时才 `import()` 挂载；或 `chainWebpack` 单独 cacheGroup。
- **验证**：`ANALYZE=1 max build`（`.env:6` 已有注释好的开关），对比首屏 chunk 前后大小。

### [x] P1-15 `global.scss` 把 video-react 全量样式 + iconfont（含 base64 字体）打进首屏 CSS

- **位置**：`src/global.scss:5-6`；video-react 实际只在 `src/pages/video-detail/index.tsx:17`、`src/pages/mv-detail/index.tsx:17` 使用
- **额外问题**：`public/iconfont/iconfont.css:8` 已内联 base64 woff2，而 eot/ttf/woff 又被 public 原样拷贝进 dist，字体资源双份。
- **改法**：把 `@import "~video-react/..."` 移到这两个页面的 scss（随异步 chunk 出 CSS）；iconfont 删掉 eot/ttf/svg 或改 CDN。

### [x] P1-16 `package.json` 缺 `sideEffects` + 111 行组件 barrel（62 个文件桶导入）

- **位置**：`package.json`（全文无 `sideEffects`）、`src/components/index.ts`（111 行全量 re-export）、`grep` 统计 62 个文件从 `@/components` 导入（如 `src/pages/login/index.tsx:10`）
- **后果**：组件普遍顶层 `import styles from "./xx.scss"` 属副作用，webpack 无法安全剪掉未用到的 re-export —— 登录页只取 `QrLogin` 也会把 Comment/HotComment/NewComment（连带 ahooks、antd 组件）求值进同一 chunk。
- **改法**（单行，优先做）：`package.json` 加 `"sideEffects": ["*.css", "*.scss", "*.less"]`；或高频页面改直接路径导入。

### [~] P1-17 静态资源（已删死资源；rain.mp4 转码待做）

- **位置**：`public/login/rain.mp4` **8.3MB**，`src/pages/login/index.tsx:248-253` 为 `autoPlay loop` 且无 `poster`/`preload`；`src/assets/personal-recommendation/day.jpg` **2.2MB 无任何引用**（实际引的是同目录 131KB 的 `day.jpeg`，见该文件 `:17`）；`public/` 总大小 8.7MB
- **后果**：登录是全站入口，8.3MB 视频直接决定 login 页 LCP 与移动端流量。
- **改法**：删 `day.jpg`（仓库立刻瘦 2.2MB）；视频压到 ≤1MB 的 480p/VP9 或转 WebM 双源，并加 `preload="none" poster="..."`，或换 CDN 上的小尺寸循环 webp。

### [x] P1-18 每页注入 80KB 无 hash 的全局脚本

- **位置**：`.umirc.ts:41`（`scripts: ["/ripple.js"]`），`window.Ripple` 只在 `src/layouts/PlayerLayout.tsx:73` 使用；`public/rhythmRipple.js`（84KB）全仓 0 引用
- **后果**：Umi4 的 `scripts` 注入 body 末尾，虽不阻塞渲染，但每页（含登录页）都要下载 + 解析 80KB；public 资源不走 `hash: true`，更新有缓存滞留风险。
- **改法**：在 PlayerLayout 的 `useEffect` 里动态 `document.createElement('script')` 注入；删除 `public/rhythmRipple.js`。

### [x] P1-19 `vercel.json` 无任何缓存头

- **位置**：`vercel.json:7-12`（只有 `/api/*` → `api/proxy.js` 的 rewrites）
- **后果**：已开 `hash: true` 却不配 `immutable`，回访多一轮协商请求；所有音乐 API 经 Vercel Node 函数二跳，每请求吃一次冷启动 + 双程网络。
- **改法**：

  ```json
  "headers": [{ "source": "/(.*)\\.(js|css|woff2|png|jpg)", "headers": [{ "key": "Cache-Control", "value": "public,max-age=31536000,immutable" }] }]
  ```

  上游 API 若支持 CORS，改 `config.define` 注入域名直连，proxy 只兜底。

### [x] P1-20 死配置与死依赖（配置第五批已清；死依赖第八批已移除）

| 项 | 位置 | 状态 |
|---|---|---|
| gzip 插件只 import 从未注册 | `.umirc.ts:6,10`（`CompressionWebpackPlugin`、`prodGzipList`），`chainWebpack` 整段 `:70-114` 注释 | dist 不产 `.gz`。若部 Vercel 无害（边缘自动 br），换自建 Nginx 就是裸传；"以为开了"最误导后人 |
| `lessToJs`/`fs`/`path` | `.umirc.ts:3-5` | 仅服务于已注释的 `:54` |
| `js-cookie` / `@types/js-cookie` | `package.json` | src 内 0 引用（cookie 逻辑走 `src/help/cache.ts` 的 localStorage） |
| `react-loading-skeleton` | `package.json` | 0 引用 |
| `better-scroll`（根包） | `package.json` | 0 引用，实际只用 `@better-scroll/*` 子包 |
| `@alitajs/hd`、`postcss-plugin-px2rem`、`less-vars-to-js` | `package.json`，`.umirc.ts:8` 已注释 | 未启用；一旦被误启用会与 tailwind 单位体系冲突 |
| `loader/jsx-px2rem-loader.js` | 目录内 | 无人注册，且其 `require("lodash")` 的 lodash 根本不在依赖里 |
| `themeConfig.ts`、`src/pages/document.js`（通篇注释） | 根 / src/pages | 0 引用 |
| `/test` 路由随生产发布 | `routes.ts:257-261`、`src/pages/test/index.tsx:6-7` | 多一个异步 chunk + 线上可访问 |
| `locale` 插件可能全量打包 antd 多语言 | `.umirc.ts:20-26` + `src/app.ts:9,141`（又手动引 `zh_CN`） | 站点无多语言 UI；确认无计划就直接删 `locale` 配置，保留则加 `importLocales: ['zh-CN']` |
| tailwind content 范围偏窄 | `tailwind.config.js:5`（只含 pages/components/layouts 的 `*.tsx`，漏 `src/wrappers`、`src/loading.tsx`、`.jsx`） | 新增非 tsx 文件里的类会被 purge 静默丢弃 |
| className 里的相对路径 `url()` | `src/layouts/index.tsx:50`（`bg-[url('../../assets/layout/radius@2x.png')]`） | Tailwind 生成的 url 相对最终 CSS 文件解析，不会像 webpack import 那样定位到 src/assets，**疑似 404，需构建后确认** |
| 老旧依赖 | `package.json:15`（ahooks ^2.10，v3 才可 tree-shaking 且移除内部 lodash 大包）、`:23`（qrcode.react ^1.0.1）、`:45-46`（`@types/react ^16` 配 React 18） | 升级 ahooks→v3 时注意 `formatResult`/`loadMore` 在 v3 已移除，`src/hooks/useSearchDetail.ts:23-44`、`QrLogin` 需重写 |
| pnpm-lock 巨幅变动 | 工作区 `pnpm-lock.yaml` 约 1.5 万行 diff（487KB） | 建议单独一个 commit 锁定，便于回滚 |

**改法**：`pnpm remove better-scroll react-loading-skeleton js-cookie @types/js-cookie @alitajs/hd postcss-plugin-px2rem less-vars-to-js`；删 `loader/`、`themeConfig.ts`、`src/pages/document.js`、`day.jpg`、`rhythmRipple.js`、`/test` 路由；tailwind content 改 `["./src/**/*.{tsx,jsx,ts}"]`。

---

## P2 架构与可维护性

### [ ] P2-1 两套并行 API 层，响应形态不一致

- **位置**：`src/help/server.ts:13-27`（service：POST、注入 `cache` 字段、要求 `headers.format` → 统一 `IResp` 包装）vs `src/api/index.ts:9-192`（直接 `request`，返回裸网易云 body，约 90 个静态方法几乎全是 `(data: any)`）
- **后果**：调用方必须先知道函数来自哪一层，才知道该写 `res.data` 还是 `res.profile`；登录页两层混用（`API.loginByEmail` 裸返回 vs `loginStatus` 包装返回）；`src/api/index.ts:147-173` 还有 9 处 `Vedio` 拼写。`src/help/server.ts:6` 的 `IResp.code: string` 与实际 number 不符。
- **改法**：新代码一律走 `service`；把 index.ts 仍在用的（登录、二维码、checkCaptcha）迁进对应 `api/*.ts` 后删除该文件；修正 `IResp.code` 类型。

### [ ] P2-2 业务实体类型重复定义 11 份 + API 层反向依赖 store

- **位置**：`Artist` 分别在 `src/api/singer.ts:54`、`src/api/video.ts:183`、`src/api/mv.ts:138`、`src/api/album.ts:11`、`src/api/collect.ts:12`、`src/store/{search:19, top:123, mv:9, player:124, latestMusic:20, personalRecommendation:162, user:417}`；`Album` 6 份、`Privilege` 4 份、`MusicQuality` 3 份；反向 import：`src/api/plyer.ts:2`、`src/api/search.ts:3-10`、`src/api/mv.ts:3`
- **后果**：网易接口字段一变要改十几处，各处可空性已漂移（`trans?: any` vs `transNames`）；API 层依赖状态层，循环风险。
- **改法**：建单一事实源 `src/types/music.ts`（Artist/Album/Song/Privilege/MusicQuality/Playlist/Track/User），store 与 api 一律 re-export；`src/api/type.ts` 只留 `FetchUrl` 枚举。顺手删空文件 `src/types/index.d.ts`（0 行）、`src/api/common.ts`。

### [ ] P2-3 92 处 catch 全部 `console.log` 吞掉错误，用户无感知

- **典型**：`src/store/top.ts:350-353,366-369`、`src/store/personalRecommendation.ts` 各方法、`src/store/user.ts:540-558`
- **后果**：接口挂了页面显示空列表，用户以为"没有数据"，排障只能靠开控制台。
- **改法**：抽 `createAsyncAction(fn, { onError })`，catch 里统一 `message.error` + 写 `error` 状态字段供 UI 渲染重试按钮；职责划分：app.ts errorHandler 管认证类，store 层管业务类。

### [ ] P2-4 zustand persist 把 loading 态与大列表落盘，storage 选型各行其是

见 P1-5。另建议统一存储层：现在三套并行 —— `src/help/localStorage.ts`（联合类型限制的 class）、`src/help/cache.ts`（登录四键裸 API）、14 个 store 各自的 zustand persist。收敛成一个泛型 `storage.ts`（safe JSON parse + 键注册表 enum），persist 的 storage 也从这里取。

### [ ] P2-5 六个 store 的 fetch 逻辑完全同构 → 抽公共工厂

- **位置**：`src/store/{top.ts, latestMusic.ts, songList.ts, mv.ts, personalRecommendation.ts, user.ts}`
- **现状**：每个 fetch 都是同一段"set loading → await api → set data + loading:false → catch console.log → set loading:false"，且共用同一身病（无竞态、无 in-flight 去重、loading 落盘）。`src/store/mv.ts:232-241` 还有缓存判断与请求脱节（`hotMvList.length===0 && set(loading)`，但有旧数据时不显示 loading 却仍重新请求）。
- **改法**：

  ```ts
  createFetchSlice<T>({ fetcher, initial, cache?: { ttl, storage, key }, onError })
  // → { data, loading, error, fetch }，内置请求序列号，persist 自动剔除 loading/error
  createPagedSlice({ pageSize, merge })   // 分页列表：search-detail、care/dynamic、collect 系列
  ```

- **边界**：工厂只管"一次请求 → 一块数据"，不要把播放控制塞进去。

### [ ] P2-6 `any` 泛滥与 React 18 / 类型 16 版本错配

- **位置**：非 `.umi` 源码 `: any` 共 **418 处**，集中在 `src/api/care.ts`（91）、`src/api/index.ts`（61）、`src/types/playlistDetails.ts`（46）、`src/store/player.ts`（28）；`package.json:45-46` `@types/react ^16` / `@types/react-dom ^16` 对 react 18
- **后果**：strict 实际是开着的（根 `tsconfig.json` extends `src/.umi/tsconfig.json`，`strict: true`，另开 `noImplicitAny`），收益被 any 抵消；类型 16 让 `useSyncExternalStore`、新 JSX children 等检查失效或误报。
- **改法**：先升 `@types/react@18` / `@types/react-dom@18`；再给 care.ts / index.ts 补真实类型（多数接口在 `api/type.ts` 或 store 里已有现成 interface 可引用）。

### [ ] P2-7 `Utils` 时间/数字/文本混装，随机索引有优先级 bug

- **位置**：`src/help/index.ts:248-251`（见 P0-8）、`:253-267` 与 `:291-295`（`Math.random() * arr.length - 1` 因运算符优先级可产生 -1 → `parseInt("-0.x") == 0` 边界偏移、随机选下一首索引可能越界）；`src/help/index.ts:11-16`（index signature 放宽了类型）
- **改法**：随机索引统一 `Math.floor(Math.random() * n)`；`src/help/index.ts`（296 行）按 `time.ts` / `number.ts` / `text.ts` 拆三文件。`src/help/map.ts`（378 行）实为纯常量映射（不是 dayjs 重复实现），整体挪进 `src/constants/`。
- **另**：`src/store/mv.ts:251` 依赖 `res.updateTime`，该字段只在 `{format:false}` 裸响应（`src/api/mv.ts:200-201` 的 `as unknown as`）里存在，建议显式建模裸响应类型。

### [ ] P2-8 调试日志与死代码

- **位置**：134 处 `console.log`（如 `src/store/top.ts:346,359,361,394` 的 `'res--11'`、`'target--'`；`src/layouts/index.tsx:32`）；`src/app.ts:36-41` 大段注释代码；`src/store/player.ts:766-775` 注释代码；`src/store/latestMusic.ts:231` 死变量；`src/pages/test/` 页面；`src/pages/login/index.tsx:236-238` `onQrCallback` 只打日志（扫码结果未处理，功能未完成）
- **改法**：清理 + 加 `no-console` lint 规则（当前 eslint-disable 为 0 处，说明约束根本没跑起来）。注意生产虽有 `transform-remove-console` 兜底，dev 下这些日志（尤其 P1-1 的每 300ms 一条）本身就在拖慢。

### [ ] P2-9 命名与仓库卫生

- **拼写**：`src/api/plyer.ts`（player）、`src/store/login.ts` 的 `emaliPassword` / `phonePaswordMd5` / `Rember`、`src/store/search.ts:86` 的 `SUGGEST_TYOE_ENUM`、`FetchUrl.Vedio*`（9 处）
- **目录风格**：页面目录 `src/pages/playList` 是唯一 camelCase（其余 kebab）；`src/api/recently-played.ts` 与同目录 camelCase 文件风格不一
- **git**：`.umirc.local.ts` 已在 `.gitignore` 但历史上已被 track（`git ls-files` 可见）且当前有改动 → 本地代理配置会被继续提交，建议 `git rm --cached .umirc.local.ts`
- **其他**：`.claudeagent/` 里是 `.claudeagent.log`（无敏感信息，但应加进 `.gitignore`）；`src/app.ts:75` 全局 `Content-Type: multipart/form-data` 但从未发过 multipart body，属可疑遗留；`src/help/refreshLogin.ts:6` 和 `src/hooks/useLogout.ts:10` 的 `document.cookie = ''` 是无效写法（清 cookie 需带 `expires`/`path`），建议统一用 js-cookie（若保留依赖）或删掉该行

---

## 已确认没问题的部分（不要重复优化）

- **路由级分包本身没问题**：Umi4 中 `routes.ts` 的 component 默认懒加载；`.umirc.ts:36-38` 注释掉的 `dynamicImport` 是 Umi3 写法，**不需要恢复**。
- `hash: true`（`.umirc.ts:52`）、`esbuildMinifyIIFE: true`（`:53`）、`codeSplitting: granularChunks`（`:67-69`）都是当前推荐配置；生产未开 devtool，无 sourcemap 泄露。
- **`babel-plugin-transform-remove-console` 确实生效**（`.umirc.ts:13,19`），console 不会进 prod。
- `@ant-design/icons` v5 具名 import（49 处）可正常 tree-shaking，不需要改深层路径；antd5 是 CSS-in-JS，`import: false` 无害。
- moment：**第八批更正**——src 确无 moment 引用，但产物主包实测打进了 moment.js（umi 的 locale 插件在 `locale:{antd:true}` 且未配 `moment2dayjs` 时按 moment 解析，见 `@umijs/plugins/dist/locale.js:116`）；第八批已配 `moment2dayjs:{preset:"none"}` 移除，主包 gzip 254→235KB。原 grep 命中的 `momentTopic`/`momentScore` 是网易"动态"业务的字段名，不是 moment.js）；lodash 走 lodash-es；`rc-virtual-list` 被约 26 个列表页真实使用；`@better-scroll/*` 子包用法正确。
- **zustand 细粒度订阅模式整体是对的**：`src/store/player.ts:917-990` 全是单字段 selector，`useActiveLyric` 返回原语，`useApp.ts:15` 已用 `useShallow`，`playlistDetail.ts:116-117` 返回稳定引用；未发现整包裸订阅。`player.ts` 里 `createJSONStorage(..., { reviver, replacer })` 序列化 lyric Map 在 zustand 4.5 是合法 API。
- **不存在双播放器同时挂载**：react-player 全站仅 Footer 一个实例，video-react 仅两个详情页各一个、路由切换会卸载；视频列表行只渲染封面图不挂播放器（`src/pages/video/index.tsx:196-217`）。
- 搜索建议已 debounce 500ms（`src/store/search.ts:176`）；多数列表用稳定业务 key；latestMusic 有请求去重缓存且 partialize 正确；top init 用 Promise.all；无「组件体内定义组件」问题；`useHover` 监听配对清理正确（可留意：用的是 mouseover/mouseout 冒泡，换 pointerenter 或纯 CSS 更省）；图片走 `?param=WxH` CDN 缩放（`src/help/img.ts`）且有 width/height，CLS 有保障；歌词滚动用 BScroll `scrollToElement` 按行触发、非高频 setState 驱动（`PlayerLayout.tsx:60-64`），设计合理。
- `tailwind.css:3-7` 用 `@layer tailwind-base, antd` 让 preflight 给 antd 让位，写法专业。
- `mock/`（约 700KB JSON）Umi 仅 dev 加载，不进生产包；`api/proxy.js` 是 Vercel serverless 函数，不在前端 bundle 内 —— 两者都无需"从构建里剔除"。
- `api/proxy.js` 与 `.umirc.local.ts` 只有代理目标地址，**无 token/密钥硬编码**；md5 仅用于登录密码前置哈希（网易云 API 约定），用途合理 —— 问题在持久化（P0-5）而非算法调用本身。

---

## 建议动手顺序

| 顺序 | 编号 | 做什么 | 预估成本 | 消除 |
|---|---|---|---|---|
| 1 | P0-1 | `Artists` hooks 提到 early return 之上 | 挪 3 行 | 白屏崩溃 |
| 2 | P0-2 | 修两个 `removeEventListener` 写法 | ~10 行 | 随路由累积的 resize 泄漏 |
| 3 | P1-1 + P1-2 | `playerObj`/`volum` 移出持久化 store，Footer 改订阅数值 | ~15 行 | 每 300ms 全量 stringify/写盘 + 全站底栏重渲染 |
| 4 | P0-3 + P0-4 | 错误处理收敛：404 不再 `localStorage.clear()`、302 不再挂死、catch 补 `loading:false` | ~30 分钟 | 数据被误清空、永久转圈 |
| 5 | P1-3 | 5 个 selector 包 `useShallow` | ~10 行 | 整页无谓重渲染 |
| 6 | P1-16 + P1-15 | 加 `sideEffects`、video-react 样式移出 global.scss、PlayerLayout 懒挂载 | ~30 分钟 | 首屏 JS/CSS |
| 7 | P1-17 | 删 `day.jpg`、压 `rain.mp4` 加 `poster`/`preload="none"` | ~30 分钟 | 登录页 LCP |
| 8 | P0-5 | `HighlightMentions`/`WithEmoji` 改 React 节点 + login store 加 partialize | ~1 小时 | XSS 与凭证落盘 |
| 9 | P0-6 + P1-6 | 竞态防护（请求序列号 / AbortController） | ~2 小时 | 切歌错乱、重复请求 |
| 10 | P1-20 + P2-9 | 清死配置/死依赖 + 仓库卫生 | ~1 小时 | 依赖树、误导性配置 |
| 11 | P2-1 ~ P2-5 | 分层重构：类型单一源 → store 工厂 → 错误处理统一 | 按迭代拆 | 长期可维护性 |

**改体积类建议留证据**：每步前后跑 `ANALYZE=1 max build`（`.env:6` 已有注释好的开关），把 dist 大小与首屏 chunk 记在这里：

| 阶段 | umi.js | umi.css | 首屏总计 | 日期 |
|---|---|---|---|---|
| 基线 | _待填_ | _待填_ | _待填_ | |
| 第 6 步后 | | | | |

---

## 待确认 / 需运行时取证

静态审查无法定论、需要跑一下才能确认的点：

1. **className 里的 `bg-[url('../../assets/...')]` 是否真的 404**（`src/layouts/index.tsx:50`）—— 看构建后 CSS 的相对路径解析结果。
2. **`locale` 插件是否真的把 antd 多语言打进首屏**（`.umirc.ts:20-26`）—— ANALYZE 里搜 `zh_CN`/`en_US`。
3. **每 300ms 写盘的实际耗时占比**（P1-1）—— Performance 录制播放 10s，看 `playStore` 相关 long task。
4. **localStorage 实际占用**（P1-5）—— Application → Local Storage 逐键看大小，确认 topStore 是否接近配额。
5. **千曲歌单的 commit 耗时**（P1-7）—— Profiler 火焰图确认 ListTable 是否为热点。
6. **`onQrCallback` 未实现**（`src/pages/login/index.tsx:236-238`）—— 是功能未完成还是遗留？若未完成应从 `/test` 一起评估是否发布。
7. **未登录的真实信号**（P0-3 遗留）—— 现在按 HTTP 301/302/401 + 业务码 -460 判定。需要确认后端到底返回哪种：若上游返回 HTTP 200 + body `code:301`，判定要挪进 `responseInterceptors`（否则永远不会命中 errorHandler）。

---

## 修复进度记录

### 2026-12-16 第一批 + 第二批（已完成 15 条，1 条部分完成）

**验证方式**：`npx tsc --noEmit -p tsconfig.json` 改动文件 0 错误；`npx max build` 两次退出码均为 0。
**体积基线**（供后续 P1-B 对比）：`umi.js` 687.8 KB · `umi.css` 87.0 KB · `layouts__index` chunk 310.3 KB · dist 合计 13MB（含 public 资源）。

| 编号 | 改动摘要 | 涉及文件 |
|---|---|---|
| P0-1 | hooks 移到 early return 之上，`data.slice` 守卫进 `useMemo` | `components/Artists/index.tsx` |
| P0-2 | 稳定引用 + 真 cleanup + `throttle(150)`；播放列表面板改为**仅打开时**挂 document 监听 | `hooks/useVirtualListHeight.ts`、`layouts/PlayHistoryLayout.tsx` |
| P0-3 | 未登录判定收窄为 301/302/401 + 业务码 -460；`localStorage.clear()` → `removeLoginCache()` + 新增 `useLoginStore.reset()`；删除挂死的 `new Promise(()=>{})`；errorHandler 补 `Nprogress.done()` | `src/app.ts`、`store/login.ts` |
| P0-4 | catch 复位 `loading:false`；显式 `cacheKeys` 队列做 LRU（去掉每次 `JSON.parse(JSON.stringify())` 深拷 10 份歌单）；补 `partialize` + 旧数据 `merge` 兼容 | `store/playlistDetail.ts` |
| P0-6 | `getSongInfo` 加模块级 `songRequestSeq` 序列号，每个 await 后校验并丢弃过期续段；`checkMusic` 失败分支与 catch 补 `loading:false` | `store/player.ts` |
| P0-7 | `push` 改生成新数组（`Set` 去重，无变化不写 store）；补 `usePlayRecord` deps | `pages/playList/index.tsx`、`hooks/usePlayRecord.ts` |
| P0-8 | 评论数分级修正（1万~10万不再全显示 999+）；随机索引 `Math.floor`；删除无调用且有注入隐患的 `Utils.highLight` | `help/index.ts` |
| P1-1 | 新增 `createThrottledJSONStorage`（节流掉序列化与同步写盘，并在 `beforeunload`/`pagehide`/`visibilitychange` 前 flush），playStore 接入 | **`help/storage.ts`（新增）**、`store/player.ts` |
| P1-2 | Footer 不再订阅 `playerObj`；进度拆成 `CurrentTime` + `ProgressBar` 两个 memo 组件；去掉渲染期读 `playRef.current.getCurrentTime()` | `layouts/Footer.tsx`、`store/player.ts` |
| P1-3 | 4 个 selector 包 `useShallow`；`useReduceSubCatlist` 返回全新对象数组浅比较无效 → 改「订阅稳定引用 + `useMemo` 派生」 | `store/{top,personalRecommendation,songList,user}.ts` |
| P1-4 | 进度条 `onChangeComplete` 才 seek，拖动期间本地值接管 | `layouts/Footer.tsx` |
| P1-6 | 6 个分页页统一加「入口 `loadingRef` 守卫 + 函数式追加 + `finally` 复位」；uid/id 路由参数变化处加 `reqSeqRef` 作废旧响应并重置游标与列表 | `attention`、`care/{fan,follows,dynamic}`、`hot-comment-list`、`search-detail` |
| P1-9（部分） | `components/Image` 加 `loading="lazy"` + `decoding="async"`，透传调用方 placeholder（原来写死裸 `placeholder` 等于没启用） | `components/Image.tsx` |
| P1-10 | 清晰度缓存改函数式更新；切换 vid/mvid 时清空缓存 | `pages/{video-detail,mv-detail}/index.tsx` |
| P1-11 | 倒计时 timer 存 ref + 卸载清理；副作用移出 setState updater | `pages/login/index.tsx` |
| P1-13 | `personalRecommendation.init` 5 个串行 await → `Promise.all` | `store/personalRecommendation.ts` |

**顺带修掉的隐藏问题**（不在原清单里，改的过程中发现）：

- `search-detail` 切页签不重置 `offsetRef` → 新 tab 会带着上一个 tab 的偏移量请求第 2 页起。
- `hot-comment-list` 的 effect 是空依赖，但路由仅参数变化时组件不重挂载 → 换歌曲后仍显示上一首的热门评论。已改为依赖 `[id, type]` 并重置游标。
- `care/{fan,follows,dynamic}` 切换用户时不清列表 → 上一个用户的尾部数据会追加进新用户。
- `HighlightText` 原用 `useEffect` + `Range.surroundContents` 直接改 DOM：deps 只有 `[content]`（pattern 变了不重算）、不清理上次插入的节点（虚拟列表复用行会残留高亮）、首帧渲染未高亮文本。已重写为纯 React 渲染，并把 **18 处** `new RegExp(keywords, "g")` 调用点改为直接传关键词（组件内部统一转义）。

**实现取舍说明**：

- **P0-6 用的是序列号丢弃而非 AbortController**：`src/help/server.ts` 的请求封装不支持透传 `signal`，加 abort 需要改 API 层（属 P2-1）。当前做法已能消除「界面显示 B、实际播 A」，代价是过期请求仍会跑完（浪费带宽）。要彻底取消请求，等 P2-1 收敛请求层时一起做。
- **P1-6 没有抽公共 `createPagedSlice`**：6 个页面的游标推进方式不同（`lasttime` / `offset` / `before`），强行统一反而易错，抽象留给 P2-5。
- **P0-3 的未登录信号仍需后端确认**（见「待确认」第 7 条）：若上游是以 HTTP 200 + body `code:301` 表示未登录，那这些判定要挪进 `responseInterceptors`。我没有擅自加，避免凭空多出「用着用着突然跳登录」的回归。

### 2026-12-16 第三批：首屏体积三件套（P1-14 / P1-15 / P1-16）

**实测结果**（同机同配置，`npx max build` 两次退出码均 0）：

| 指标 | 改前 | 改后 | 变化 |
|---|---|---|---|
| 首屏 CSS `umi.css` | 87.0 KB | **39.3 KB** | **−47.7 KB（−55%）** |
| 公共壳 `layouts__index.async.js` | 310.3 KB | **235.1 KB** | **−75.2 KB（−24%）** |
| 首屏 JS `umi.js` | 687.8 KB | 688.9 KB | +1.1 KB（Suspense/lazy 胶水，噪声级） |
| PlayerLayout | 合并在 layout chunk | 独立 `8642.*.async.js` **75.3 KB** | 仅首次点开面板才下载 |
| video-react 皮肤 | `umi.css` 内 | `shared-*.chunk.css` **43.8 KB** | 仅进视频/MV 页才下载 |

**做了什么**：

1. **P1-16**：`package.json` 加 `sideEffects`。**关键陷阱**：umi 生成的入口 `src/.umi-production/umi.ts` 是用 **bare import** 引入 `src/global.ts` 和 `./core/polyfill` 的，如果只写 `["*.css","*.scss","*.less"]`，webpack 会判定这两个模块无副作用而整体剪掉 —— dayjs locale、core-js polyfill 会静默消失。因此异常列表必须带上 `./src/global.ts`、`./src/app.ts`、`./src/loading.tsx`、`./src/.umi/**`、`./src/.umi-production/**`。
   已验证：`grep -c "navigator.language" dist/umi.*.js` = 2（global.ts 仍在），首屏 CSS 仍有 `min-width:1440px` / tailwind `1280px` / `var(--font-color)`。
2. **P1-15**：`global.scss` 去掉两行 `@import` —— video-react 皮肤新建 `src/styles/video-react.global.scss`，由两个详情页用 **无绑定名** 的 `import "@/styles/video-react.global.scss"` 引入；iconfont 整条移除。
   **为什么必须 bare import**：umi 的 `autoCSSModules`（`bundler-webpack/dist/swcPlugins/autoCSSModules.js`）只在 `specifiers.length > 0` 时给样式请求追加 `?modules`；而 cssRules 里 CSS Modules 那条 oneOf 是 `.resourceQuery(/modules/)`。所以 `import style from "./x.scss"` 会被 hash（项目里 `musicInfo___f9ZW5` 就是这么来的），而 bare import 不会。video-react 的 DOM 类名是它 JS 里写死的，一旦被 hash 皮肤就全废。
   已验证：异步 chunk CSS 里存在 **107 个未 hash 的 `.video-react*` 规则**；`umi.css` 里只剩项目自己的 `.video-react-video{border-radius:15px}` 覆盖。
3. **P1-14**：`PlayerLayout` 改 `React.lazy` + **首次打开后常驻**（`playerMounted` state）。不卸载是为了保住关闭动画和已初始化的 BScroll 实例。顺带删掉该文件里每次路由变更都跑的 `console.log("routeProps", ...)`。

**新的发现（可加进 P1-18/P1-20 一起做）**：

- `dist/rhythmRipple.js` **83.2 KB 原样躺在产物里**，全仓 0 引用；实际被 `scripts` 注入的是 `dist/ripple.js` 76.8 KB。删掉 `rhythmRipple.js` 是零风险。
- iconfont 全仓确认为 0 引用（`<use>` 与 `.icon-` 类名都没有，图标已统一走 `@ant-design/icons`）→ `public/iconfont/` 整个目录 **96 KB** 可删。

### 2026-12-16 第四批：死资源清理（P1-18 完成，P1-17 部分完成）

**已删除**（删前逐一复核全仓引用，均为 0；文件都在 git 里，可 `git checkout` 恢复）：

| 资源 | 体积 | 复核结论 |
|---|---|---|
| `src/assets/personal-recommendation/day.jpg` | 2.2 MB | 无任何 import/字符串引用；实际使用的是同目录 131KB 的 `day.jpeg` |
| `public/rhythmRipple.js` | 83.2 KB | 仅自身 sourceMap 注释命中，从未被引用 |
| `public/iconfont/`（整个目录） | 96 KB | `.icon-*` 类名与 `<use>` 全仓 0 处；图标已统一走 `@ant-design/icons` |

**`ripple.js` 改为动态注入**（P1-18）：

- 删掉 `.umirc.ts:41` 的 `scripts: ["/ripple.js"]`，改为在 `src/layouts/PlayerLayout.tsx` 里 `loadRipple()` 动态建 `<script>`，模块级 `rippleLoader` 保证只加载一次、失败时清空缓存允许重试。
- 与第三批的懒挂载叠加后：只有**真正打开过播放面板**的用户才会下载这 76.8KB。
- 因脚本改为异步到位，加了 `bgRef` / `isPlayRef` 两个 ref 镜像，创建 Ripple 后补一次 `setCover` 与 `animate()`，避免首帧封面丢失、圆盘不动效。
- 产物核验：`grep -c ripple dist/index.html` = **0**；`"/ripple.js"` 字符串已落在 PlayerLayout 的异步 chunk（`dist/8642.*.async.js`）里。

**登录页视频**（P1-17 剩余部分）：

- 发现 `autoPlay loop` **缺 `muted`** —— 浏览器会直接拦掉带声自动播放，也就是说雨幕背景在多数浏览器上根本不播，却仍按默认 `preload="auto"` 下载整段 8.3MB。已补 `muted`（既修好自动播放，也是移动端硬性要求）。
- ⚠️ **仍需你本机处理**：环境里没有 `ffmpeg`，无法在此转码。参考命令：
  `ffmpeg -i rain.mp4 -vf scale=854:-2 -c:v libx264 -crf 30 -an -movflags +faststart rain.min.mp4`
  （去音轨 + 降码率，这类循环纹理通常能压到 1MB 内），或直接换 CDN 上的小尺寸循环 webp。

**首屏累计收益**（对比最初基线）：

| | 基线 | 现在 |
|---|---|---|
| `umi.css` | 87.0 KB | **39.3 KB** |
| `layouts__index.async.js` | 310.3 KB | **235.1 KB** |
| 每页注入的 `ripple.js` | 76.8 KB | **0**（改随面板加载） |
| `dist` 总体积 | 13 MB | **12 MB** |

即一个新访客在没打开播放面板前，比改之前少下载约 **200 KB** 代码与样式，另外仓库与产物少掉 **83 KB + 96 KB** 死资源和 2.2MB 无引用图。

### 2026-12-16 第五批：持久化与死代码清理（P0-9 / P1-5 / P1-12 / P1-19 / P1-20）

| 编号 | 改动 | 验证 |
|---|---|---|
| P0-9 | 移除 `src/global.ts` 的 `Number.prototype.toFixed` 覆写；顺带删掉因此变成孤儿的 3 个 import（`antd message`、`help/localStorage`、`help/index`——它们会把整个 Utils 拉进首屏） | `grep "toFixed() digits argument" dist/*.js` 无命中 |
| P1-5 | `topStore` / `userStore` / `personalRecommendationStore` 补 `partialize`（只排除瞬时 loading，数据字段全保留，不改缓存语义）；`songListStore` 的 partialize 里**去掉 `loading`**（原本连 loading 一起存 → 刷新后拿到残留 `loading:true` 且无在途请求复位，页面永久转圈） | tsc 通过；构建 exit 0 |
| P1-12 | `store/history.ts` 删除两个调试订阅与模块加载期取快照的 `historyList` 导出（那是个永久空数组的假引用）；新增 `pushHistory()` 按 pathname 去重 + 上限 50；同步改 `app.ts`、`Header/index.tsx` 的导入 | tsc 通过 |
| P1-19 | `vercel.json` 加分两条缓存规则：**仅**对形如 `umi.9aa02123.js` 的 8 位 hash 产物 `immutable` 一年；`ripple.js`、`login/rain.mp4` 这类文件名不变的 public 资源只给 1 天 + `stale-while-revalidate`，避免换文件后用户端滞留一年 | 需在 Vercel 预发环境用 `curl -I` 复核响应头 |
| P1-20 | `.umirc.ts` 清掉从未生效的 gzip 死引用（`CompressionWebpackPlugin` / `lessToJs` / `fs` / `path` / `prodGzipList`），并把「gzip 其实没开、换自建 Nginx 怎么加回来」写进注释；删除 `src/pages/document.js`（0 行有效代码）、`themeConfig.ts`、`loader/`、`/test` 路由与页面目录 | `ls dist/p__test*` 已无该 chunk |

**依赖清理（P1-20 剩余部分）刻意没做**：`better-scroll` 根包、`js-cookie`、`react-loading-skeleton` 等确实该移除，但工作区 `pnpm-lock.yaml` 已有近 1.5 万行未提交改动，此时跑安装会把锁文件搅得无法 review。等你那批依赖变更提交后一条命令即可：

```
pnpm remove better-scroll js-cookie @types/js-cookie react-loading-skeleton @alitajs/hd postcss-plugin-px2rem less-vars-to-js compression-webpack-plugin
```

**当前首屏**：`umi.js` 688.1 KB · `umi.css` 39.3 KB · `layouts__index` 235.1 KB · dist 12 MB。
**累计**：22 条已完成 + 3 条部分完成，剩 13 条。

### 2026-12-16 第六批：XSS 消除 + 列表渲染（P0-5 部分 / P1-7 部分 / P1-9 完成）

**P0-5 注入面已清零**：

- `src/components/WithEmoji.tsx`、`src/components/HighlightMentions.tsx` 由「字符串 replace 出 HTML + `dangerouslySetInnerHTML`」改为**正则切分后渲染 React 节点**，任何 HTML 都会被 React 当纯文本转义。原实现只替换 `[表情]` / `@提及`，**其余他人正文原样进 innerHTML**，一条 `<img src=x onerror=...>` 即可在本域执行脚本。
- 顺带修掉 `HighlightMentions` 的「派生值放 useState+useEffect」问题（每次 text 变化多一次渲染），改用 `useMemo`；`text` 为空时不再抛（调用点传的是 `info?.msg`）。
- 核验：`grep -rn "dangerouslySetInnerHTML|innerHTML" src` 现在**只命中注释文字**，代码里已无注入点。
- ⚠️ 仍待你确认的一半：`src/store/login.ts` 的 persist 会把 `emaliPassword`（明文）与 `phonePaswordMd5` 落盘，加 `partialize` 后「记住密码」自动回填会失效（只剩记住账号）。已先加好 `useLoginStore.reset()` 供登录失效时清理。

**P1-9 完成**：新增 `Utils.itemInfo(item)`，用 **WeakMap 按行对象缓存** `JSON.parse(item.json)` 的结果，替换 `attention`(3 处) 与 `care/dynamic`(3 处) 渲染函数里的直接解析。

- 收益：rc-virtual-list 滚动时同一行会被反复渲染，原先每帧重复解析同一份大 JSON；
- 额外修掉一个崩溃：脏 `json` 过去会在渲染期抛异常 → 整页白屏，现在 try/catch 返回 null；
- 选 WeakMap 而不是改数据管道：不用动 `getData` 的拼接逻辑，也不给 item 增加字段，随列表回收自动释放，回归面最小。

**P1-7 部分完成**：

- `src/components/Comment/index.tsx` 两处 `key={index}` → `key={item.commentId}`；`CommentItem` 用 `memo` 导出（评论可达数百条，翻页/父级重渲染时不再整表 reconcile）。顺带删掉 `CommentItem` 内部那个无效的 `key={data.commentId}`（写在组件自己根元素上对列表协调毫无作用）。
- `src/pages/album/index.tsx` 的 `songList.map` 整表**一个 key 都没有** → 补 `key={item.id}`。
- `ListTable` 加 `memo`（父页 `playList` 订阅了 `playHistory`/`playRecord`，每切一首歌整张千曲表都要 reconcile；`data` 传的是 store 里的稳定数组引用，浅比较能命中）。它本身已有 `key={item.id}`。
- 未做：**把 ListTable / album 表套进 VirtualList** —— 这是结构性改动（表格布局、滚动容器、高度计算都要重做），必须肉眼验证视觉效果，不适合盲改。

**验证**：`npx tsc --noEmit` 本批 9 个文件 0 错误；`npx max build` 成功产出。

### 2026-12-16 第七批：歌词子树与选择器（P1-8 完成）

- `src/layouts/PlayerLayout.tsx`：把歌词列表从组件体内联 JSX 抽成 `memo` 的 `LyricList` 子组件（props 只有 `lyric` 与 `activeLyric`）。PlayerLayout 订阅了 `songObj / simiSongList / simiPlayList / loading / isPlay / showPlayer` 等十几个字段，原先任一变化都要 `[...lyric.values()].map` 重建上百个 span；DOM 结构保持不变，`#_lyricScroll` 容器与 BScroll 初始化不受影响。
- `src/store/player.ts`：`useActiveLyric` 是选择器，store 每 set 一次就执行一次（播放进度 300ms 一次），旧实现每次都 `[...lyric.keys()]` + `filter` 建两个中间数组。改为**按 Map 引用缓存展开结果**（换歌才重算）+ 从后往前扫，不再产生中间数组。
  语义等价性：`keys.filter(t => t <= played).at(-1)` 取的是「插入顺序中最后一个满足项」，与「从后往前扫到的第一个满足项」是同一个元素，**不依赖 keys 是否升序**，所以 LRC 文件行序异常时行为也与原来一致。
- 验证：tsc 0 错误，`max build` 成功。

### 尚未开始的条目（10 条）

按建议顺序，接下来是：

1. **P1-7 剩余** —— album 表套 VirtualList（ListTable 已于第八批完成；album 表仍需视觉验证表格布局与滚动容器）。
2. **P0-5 剩余** —— login store `partialize` 不持久化密码（⚠️ **需产品确认**，会让「记住密码」自动回填失效）。
3. **P1-17 剩余** —— `rain.mp4` 8.3MB 转码（环境无 ffmpeg，命令已给）。
4. ~~**P1-20 剩余** —— 死依赖 `pnpm remove`~~ 第八批已完成（lockfile 已提交，第五批的顾虑消除）。
5. **P1-21（若你后续加）/ P2 全部** —— 类型单一源 `src/types/music.ts`、请求层合并（`api/index.ts` 收敛进 `help/server.ts`）、`createFetchSlice` store 工厂、`Utils` 拆分、92 处 catch 统一错误处理、命名与仓库卫生。

### 2026-12-17 第八批：播放热路径 + 订阅粒度 + 虚拟化收尾 + 死依赖清理

**验证**：`npx tsc --noEmit -p tsconfig.json` 全量 0 错误；`npx max build` exit 0；改动文件已按仓库 prettier 配置格式化。

**产物对比**（第七批后 → 本批后，同机实测）：

| 指标 | 改前 | 改后 | 变化 |
|---|---|---|---|
| `umi.js` 原始 | 776 KB | 716 KB | −60 KB（moment 移除） |
| `umi.js` gzip | 254 KB | 235 KB | −19 KB |
| `umi.css` | 39.3 KB | 32 KB | −7 KB |
| `empty.png` | 164 KB | 28 KB | 1024px→200px（显示 100px 的 2x） |
| `home.png` | 148 KB | 24 KB | 1130px→240px（显示 120px 的 2x） |

**运行时改动**（本批核心，按收益排序）：

1. **切歌串行瀑布 → 并行 + url 即起播**（`store/player.ts` getSongInfo）：checkMusic 后 detail/url `Promise.all`，url 到手即 `isPlay:true`；歌词、相似推荐异步补，不阻塞起播与 loading。set 从约 10 次合并为 3 次。顺带修掉「入口去重守卫在序列号自增之后 → 双击同一首歌 loading 永久卡死」的隐患（P0-6 旧实现已存在）。
2. **播放队列抽屉**（`layouts/PlayHistoryLayout.tsx`）：关闭时卸载行区域（原为 translate 移出屏幕、上千行 DOM/订阅常驻，每切歌全量 map 两遍）；打开走 rc-virtual-list；行抽 memo + 布尔 selector，切歌只重渲染新旧两行。
3. **歌单歌曲表虚拟化**（`pages/playList/components/ListTable.tsx`，P1-7 剩余的结构性改动）：行高固定 38px，套 rc-virtual-list（写法对齐 search-detail/Single）；父页删除 playHistory/playRecord 订阅（改 `getState()`），items useMemo。
4. **Like/PlayStatus 布尔 selector**（`components/Like.tsx`、`PlayStatus.tsx`、`store/playlistDetail.ts`）：点赞从全表 O(N×L) includes 降为 O(1) likeSet.has、只动翻转行；点赞改乐观更新 + 按 id 回滚 + likelist 校准序列号（防快速连续点赞时旧快照覆盖），删除「点赞后全量重拉整张歌单」。
5. **歌单详情缓存恢复**（`store/playlistDetail.ts` getDetail）：被注释的缓存读取恢复 + 5min TTL + 同 id 在途去重（排行榜预取与页面进入不再重复拉数 MB JSON）。
6. **歌词订阅下沉**（`layouts/Footer.tsx` ActiveLyricText、`PlayerLayout.tsx` LyricSection）：歌词每 2-5s 换行不再带动整条底栏/播放面板重渲染；音量拖拽本地接管、松手才写 store（原逐像素 setVolum）。
7. **persist 浅比较跳过**（`help/storage.ts`）：持久化子集各字段引用未变（如仅播放进度在动）整次跳过 stringify+写盘；playHistory 落盘副本截断 500 条（内存队列不截断，保证播放完整）。
8. **频道数据 TTL**（`store/{personalRecommendation,mv,top,songList}.ts`）：5min 内路由往返不重拉（时间戳不持久化，刷新页面仍重拉）；personalRecommendation 加账号切换防护（uid 变化强制重拉）；songList init 三串行改并行；mv TTL 按地区关联防切 tab 误命中。
9. **chunkArray 约 10 处包 useMemo**；mv-all/latest-music/artists-detail 滚动加载补 loadingRef 同步守卫 + 函数式追加 + throttle(200)（对齐 search-detail 已修好的写法）。
10. **图片压缩参数**：singer-list 百张原图→`?param=200y200`+lazy+补 key；收藏者头像、歌单广场模糊背景、搜索视频封面补压缩参数。
11. **布局订阅**：Header 改布尔 selector + 去掉 useLocation + 子组件 memo；TagsView selectedTag 直接派生（修同父菜单切换高亮陈旧）；layouts effect 依赖改原始值；usePlayRecord 删 effect 镜像改 useMemo 派生。
12. **QrLogin**：800 过期停轮询（原只有 803 停）；刷新按钮重走 getQrKey→CreateQr→CheckQr（refreshDeps 链）生成新码（原 run() 只重查旧 key 永远救不活）。
13. **网络层**：useApp 启动 account/userDetail 并行；Comment 热评/新评并行 + 默认页 50→20；全局 timeout 100s→15s。
14. **死依赖移除**（lockfile 已提交，第五批顾虑消除）：`better-scroll`、`js-cookie`、`@types/js-cookie`、`react-loading-skeleton`、`@alitajs/hd`、`postcss-plugin-px2rem`、`less-vars-to-js`、`compression-webpack-plugin`。
15. **顺手清理**：删除 HEAD 里就存在的死导入 `api/songList.ts` 的 `cssExports`（SelectTag 组件从未被 git 跟踪、该导入全文件未使用，阻塞全量 tsc）；`.umirc.ts` 加 `moment2dayjs:{preset:"none"}`（antd6 已原生 dayjs，preset:"antd" 的 11 个 antd4 遗留插件无需注入，alias 与 locale resolveKey 切换两个核心收益保留）。

**需人工视觉验证**（静态审查无法定论）：
- ListTable 虚拟高度 `LIST_HEIGHT_OFFSET=366` 为估算（头部随标签/简介浮动）：列表底边与滚动容器是否齐平、有无双滚动条/底部空白；分别验证有/无标签、展开简介、矮视口。
- 播放队列行高 40px、开合动画（关闭滑出的是空壳）、切歌高亮迁移、resize 自适应。
- 歌词自动滚动到当前行（BScroll 依赖 `#_lyricScroll`，DOM 结构已保持）。
- 音量松手生效、拖到 0 松手后静音图标翻转。

**已知取舍**：
- playHistory 落盘截断 500：刷新后队列恢复最近 500 首，当前会话内存队列完整。
- 音量静音图标在松手时才翻转（原逐像素实时切），静音/恢复按钮行为不变。
- TTL 5min：登出→登录走整页刷新天然安全；已登录 A 直接登录 B（SPA 跳转）已由 uid 防护强制重拉。
- `importLocales` 选项当前 umi locale 插件不支持（schema 仅 default/useLocalStorage/baseNavigator/title/antd/baseSeparator），未加。




