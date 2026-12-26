/* =========================================================
   《国际歌》音频版本清单
   ---------------------------------------------------------
   以后加新版本（唐朝乐队、法语版、历史录音等），
   把音频放进 assets/audio/，再往下面数组里加一项即可：

   { id: 'tang', title: '国际歌（唐朝乐队）', note: '摇滚改编版', src: 'assets/audio/tang.mp3' }

   id 唯一、不要重复；title 用于列表标题，note 是列表里的灰色小字；
   src 可以是站内相对路径，也可以是外链。
   ========================================================= */
window.TRACKS = [
  {
    id: 'default',
    title: '国际歌',
    note: '1871 年的今天，巴黎公社 · Hi-Res',
    src: 'assets/audio/guojige.m4a'
  },
  {
    id: 'tang',
    title: '国际歌（唐朝乐队）',
    note: '摇滚改编版 · Hi-Res',
    src: 'assets/audio/guojige-tang.m4a'
  },
  {
    id: 'fr',
    title: '国际歌（法语版）',
    note: 'L’Internationale · 1871 年巴黎公社',
    src: 'assets/audio/internationale-fr.m4a'
  }
];
