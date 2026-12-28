import { service } from '@/help/server'
import { ILyrics, IPrivilegeItem, ISongUrl, ISongsItem, MusicData, MusicLevelEnum, Playlist } from '@/store/player'


enum FetchEnum {
  songUrl = '/song/url',
  songUrlV1 = '/song/url/v1',
  checkMusic = '/check/music',
  songDetail = '/song/detail',
  lyric = '/lyric',
  lyricNew = '/lyric/new',
  simiSong = '/simi/song',
  simiPlaylist = '/simi/playlist',
  musicDetail = '/music/detail'
}


/** 歌曲增强信息：喜欢数（likedCount）等。评论数另走 /comment/hot 的 total */
interface IMusicDetailRes {
  code: number
  data?: {
    id?: number
    likedCount?: number
    commentCount?: number
  }
}
export const getMusicDetail = (data: { id: number | string }) => {
  return service<IMusicDetailRes>(FetchEnum.musicDetail, data)
}


export const getSongUrl = (data: { id: number, level: MusicLevelEnum }) => {
  return service<ISongUrl[]>(FetchEnum.songUrlV1, data)
}

export const checkMusic = (data: { id: number, }) => {
  return service<{
    code: number,
    message: string,
    success: boolean
  }>(FetchEnum.checkMusic, data)
}

interface ISongDetailRes {
  songs: ISongsItem[]; // 歌曲列表
  privileges: IPrivilegeItem[]; // 权限列表
  code: number; // 响应状态码，200表示成功
}
export const getSongDetail = (data: { ids: number, }) => {
  return service<ISongDetailRes>(FetchEnum.songDetail, data)
}
export const getLyric = (data: { id: number, }) => {
  return service<ILyrics>(FetchEnum.lyric, data)
}

/** 逐字歌词。只取 yrc 字段，行歌词与译文仍走 /lyric，避免改动已验证的链路 */
export const getLyricNew = (data: { id: number, }) => {
  return service<ILyrics>(FetchEnum.lyricNew, data)
}



interface ISimiSongRes {
  songs: MusicData[],
  code: number
}

export const getSimiSong = (data: { id: number, }) => {
  return service<ISimiSongRes>(FetchEnum.simiSong, data)
}

interface ISimiPlaylistRes {
  playlists: Playlist[],
  code: number
}
export const getSimiPlaylist = (data: { id: number, }) => {
  return service<ISimiPlaylistRes>(FetchEnum.simiPlaylist, data)
}