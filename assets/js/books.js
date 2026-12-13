/* =========================================================
   经典文库 · 书目数据（全站唯一的清单文件）
   ---------------------------------------------------------
   要加书、删书、换书源，只改这一个文件即可，不必动 HTML。

   字段说明
     key   专区地址用的短名，如 #/mao
     name  中文姓名      en  西文名      char  卡片水印单字
     life  生卒年        tag  一句话身份
     desc  专区导语
     books 书目数组：
        t  书名
        a  作者（合著时写“马克思、恩格斯”）
        y  年份
        l  链接数组，每项：
             f  类型：'在线' 全文网页 / 'EPUB' 电子书下载 / '馆藏' 官方馆藏检索
             s  来源 key（见下方 sources）
             u  地址
             n  备注，如“英文原版”

   收录原则
     只收三类地址：①官方公开全文（求是网、共产党员网）
     ②公有领域电子书（Project Gutenberg，可自由下载）
     ③官方馆藏检索入口（国家哲学社会科学文献中心、人民网）
     不收录任何未授权扫描件或盗版书库链接。
   ========================================================= */
window.LIBRARY = {
  sources: {
    qs:     { name: '求是网 · 理论著作', url: 'https://www.qstheory.cn/zl/llzz/' },
    cpc:    { name: '共产党员网', url: 'https://www.12371.cn/' },
    gut:    { name: 'Project Gutenberg', url: 'https://www.gutenberg.org/' },
    ncpssd: { name: '国家哲学社会科学文献中心', url: 'https://www.ncpssd.org/' }
  },

  figures: [
    {
      key: 'marx', name: '马克思', en: 'Karl Marx', char: '马',
      life: '1818—1883', tag: '科学社会主义创始人',
      desc: '从《1844年经济学哲学手稿》到《资本论》，一个人用四十年把资本主义的运作方式拆开给人看。',
      books: [
        { t: '共产党宣言', a: '马克思、恩格斯', y: 1848,
          l: [ { f: '在线', s: 'cpc', u: 'https://www.12371.cn/special/gcdxy/' },
               { f: 'EPUB', s: 'gut', u: 'https://www.gutenberg.org/cache/epub/61/pg61.epub', n: '英文原版' } ] },
        { t: '资本论 第一卷', a: '马克思', y: 1867,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '1844年经济学哲学手稿', a: '马克思', y: 1932,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '关于费尔巴哈的提纲', a: '马克思', y: 1845,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '德意志意识形态', a: '马克思、恩格斯', y: 1846,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '哲学的贫困', a: '马克思', y: 1847,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '路易·波拿巴的雾月十八日', a: '马克思', y: 1852,
          l: [ { f: 'EPUB', s: 'gut', u: 'https://www.gutenberg.org/cache/epub/1346/pg1346.epub', n: '英文原版' } ] },
        { t: '《政治经济学批判》序言', a: '马克思', y: 1859,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '法兰西内战', a: '马克思', y: 1871,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '哥达纲领批判', a: '马克思', y: 1875,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] }
      ]
    },

    {
      key: 'engels', name: '恩格斯', en: 'Friedrich Engels', char: '恩',
      life: '1820—1895', tag: '马克思主义的整理者与传播者',
      desc: '《反杜林论》第一次把马克思主义的三个组成部分完整摊开；《自然辩证法》把哲学带进了实验室。',
      books: [
        { t: '英国工人阶级状况', a: '恩格斯', y: 1845,
          l: [ { f: 'EPUB', s: 'gut', u: 'https://www.gutenberg.org/cache/epub/17306/pg17306.epub', n: '英文原版' } ] },
        { t: '共产党宣言', a: '马克思、恩格斯', y: 1848,
          l: [ { f: '在线', s: 'cpc', u: 'https://www.12371.cn/special/gcdxy/' } ] },
        { t: '反杜林论', a: '恩格斯', y: 1878,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '社会主义从空想到科学的发展', a: '恩格斯', y: 1880,
          l: [ { f: 'EPUB', s: 'gut', u: 'https://www.gutenberg.org/cache/epub/39257/pg39257.epub', n: '英文原版' } ] },
        { t: '家庭、私有制和国家的起源', a: '恩格斯', y: 1884,
          l: [ { f: 'EPUB', s: 'gut', u: 'https://www.gutenberg.org/cache/epub/33111/pg33111.epub', n: '英文原版' } ] },
        { t: '路德维希·费尔巴哈和德国古典哲学的终结', a: '恩格斯', y: 1886,
          l: [ { f: 'EPUB', s: 'gut', u: 'https://www.gutenberg.org/cache/epub/27814/pg27814.epub', n: '英文原版' } ] },
        { t: '自然辩证法', a: '恩格斯', y: 1925,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] }
      ]
    },

    {
      key: 'lenin', name: '列宁', en: 'Vladimir Lenin', char: '列',
      life: '1870—1924', tag: '帝国主义时代的马克思主义者',
      desc: '从《怎么办？》的组织学说，到《帝国主义是资本主义的最高阶段》的经济分析，再到《国家与革命》，他把理论变成了一个国家的诞生。',
      books: [
        { t: '怎么办？', a: '列宁', y: 1902,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '进一步，退两步', a: '列宁', y: 1904,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '马克思主义和修正主义', a: '列宁', y: 1908,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '唯物主义和经验批判主义', a: '列宁', y: 1909,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '帝国主义是资本主义的最高阶段', a: '列宁', y: 1916,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '国家与革命', a: '列宁', y: 1917,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '共产主义运动中的“左派”幼稚病', a: '列宁', y: 1920,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '论我国革命', a: '列宁', y: 1923,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] }
      ]
    },

    {
      key: 'stalin', name: '斯大林', en: 'Joseph Stalin', char: '斯',
      life: '1878—1953', tag: '苏联社会主义建设时期的领导人',
      desc: '《论列宁主义基础》把列宁的学说系统化；晚年的《苏联社会主义经济问题》留下了计划经济的一份自我总结。',
      books: [
        { t: '论列宁主义基础', a: '斯大林', y: 1924,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '论辩证唯物主义和历史唯物主义', a: '斯大林', y: 1938,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '论苏联伟大卫国战争', a: '斯大林', y: 1946,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '马克思主义和语言学问题', a: '斯大林', y: 1950,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '苏联社会主义经济问题', a: '斯大林', y: 1952,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] }
      ]
    },

    {
      key: 'mao', name: '毛泽东', en: 'Mao Zedong', char: '毛',
      life: '1893—1976', tag: '马克思主义中国化的开创者',
      desc: '《毛泽东选集》第一卷可在求是网读到完整全文；其余各卷与单篇著作，通过国家哲学社会科学文献中心的馆藏检索查找。',
      books: [
        { t: '毛泽东选集 第一卷', a: '毛泽东', y: 1951,
          l: [ { f: '在线', s: 'qs', u: 'https://www.qstheory.cn/books/2019-07/31/c_1119448591.htm', n: '全卷连载' } ] },
        { t: '毛泽东选集 第二卷', a: '毛泽东', y: 1952,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '毛泽东选集 第三卷', a: '毛泽东', y: 1953,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '毛泽东选集 第四卷', a: '毛泽东', y: 1960,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '实践论', a: '毛泽东', y: 1937,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '矛盾论', a: '毛泽东', y: 1937,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '论持久战', a: '毛泽东', y: 1938,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '新民主主义论', a: '毛泽东', y: 1940,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '为人民服务', a: '毛泽东', y: 1944,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] },
        { t: '论人民民主专政', a: '毛泽东', y: 1949,
          l: [ { f: '馆藏', s: 'ncpssd', u: 'https://www.ncpssd.org/' } ] }
      ]
    }
  ]
};
