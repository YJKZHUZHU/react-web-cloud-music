/** @format */

export {default as Artists} from "./Artists"

export {default as SongTags} from "./SongTags"

export {default as PlayIcon} from "./PlayIcon"

export {default as SimiItem} from "./SimiItem"

export {default as HotComment} from "./HotComment"

export {default as NewComment} from "./NewComment"

export {default as VideoIcon} from "./VideoIcon"

export {default as QrLogin} from "./QrLogin"

export {default as Card} from "./Card"

export {default as HighlightText} from "./HighlightText"

export {default as People} from "./People"

export {default as Comment} from "./Comment"

export {default as CommentItem} from "./CommentItem"

export {default as WithEmoji} from "./WithEmoji"

export {default as Image} from "./Image"

export {default as PlayStatus} from "./PlayStatus"

export {default as Tag} from "./Tag"

export {default as HighlightMentions} from "./HighlightMentions"

export {default as PlayVideoIcon} from "./PlayVideoIcon"

export {default as Empty} from "./Empty"

export {default as Layout} from "./Layout"

export {default as ImageCard} from "./ImageCard/index"

export {default as Like} from "./Like"

export {default as ThemeSettings} from "./ThemeSettings"

export {default as ThemeIcon} from "./ThemeIcon"

export {ThemeProvider} from "./ThemeProvider"

interface IUser {
  locationInfo: any
  liveInfo: any
  anonym: number
  avatarUrl: string
  authStatus: number
  experts: any
  vipRights: any
  userId: number
  userType: number
  nickname: string
  vipType: number
  remarkName: any
  expertTags: any
}

interface IBeReplied {
  //追加评论
  user: IUser
  beRepliedCommentId: number
  content: string
  status: number
  expressionUrl: any
}
export interface IComments {
  user: {
    locationInfo: any
    liveInfo: any
    anonym: number
    avatarUrl: string
    authStatus: number
    experts: any
    vipRights: any
    userId: number
    userType: number
    nickname: string
    vipType: number
    remarkName: any
    expertTags: any
  }
  beReplied: IBeReplied[]
  pendantData: {
    id: number
    imageUrl: string
  }
  showFloorComment: null
  status: number
  commentId: number
  content: string
  time: number
  likedCount: number
  expressionUrl: any
  commentLocationType: number
  parentCommentId: number
  decoration: any
  repliedMark: any
  liked: boolean
}

export type CommentType = 0 | 1 | 2 | 3 | 4 | 5 | 6 // 0: 歌曲 1: mv 2: 歌单 3: 专辑 4: 电台 5: 视频 6: 动态

export interface ICommentsProps {
  type: CommentType
  id: string | number
}
