/* 简体→繁体 字形映射（无词组用词替换）。
 * 生成方式见 scripts/gen-zhtw.mjs 顶部说明；测试与脚本共用同一份数据，
 * 避免「脚本转了、断言按另一套表判」这种自说自话。
 *
 * chars   —— 单字层（336 对），含台湾正字「為/啟」。
 *           Beta.360 补收「蓝/黄/兰/饱」——新主题「蓝调黄昏·莫兰迪」与描述「低饱和」
 *           带来 4 个字典此前未出现的用字；补表前量化过 1962 条既有词条，零影响。
 *           Beta.361 补收「铁/雾/针/浓/滩」——新主题「拿铁」与森林/拿铁/碧水描述
 *           （晨雾、松针、浓醇、浅滩）带来 5 个此前未出现的用字；补表前实测 18 域
 *           1953 条既有 zh-CN 词条含这些字者为 0，补表零影响。
 *           Beta.399 补收「顺」——「自定义导航」的「恢复默认顺序」首次用到这个字。
 *           缺它时繁体侧写的是「恢復默認順序」（人工改对），而机械转写只给出
 *           「恢復默認顺序」，i18n 契约当场报「偏差 1 条」。补表后两边重新一致。
 *           Beta.422 补收「险 / 风」——色盲模式文案「危险」首次让该字进入字形断言的
 *           比对路径；此前繁体侧「风险」长期写成简体「风险」，与机械转写互为掩护
 *           （两边都错却自洽）。补表后同步把 4 处繁体「风险」转写为「風險」，
 *           并补「风→風」补齐同一词条里的另一个漏转字（全仓仅此 3 处用到「风」）。
 *           Beta.423 补收「莱」——新主题「克莱因蓝」首次用到该字；补表前实测全仓既有
 *           词条零影响（仅本次新文案 2 处用到），补表后「克萊因」逐字形转写到位。
 *           Beta.461 补收「优→優 / 宽→寬 / 懒→懶 / 极→極 / 肤→膚」——立「繁体直从简体机械转写」规矩时
 *           量化发现这 5 字简体专用形未入表：tools 域 47 处 drift 与 post/shell 域 7 条「两边都错却自洽」
 *           的漏转（如繁体侧写成简体「宽/皮肤」）根因即此。补表前量化影响 14 条词条，均为应转未转的漏转，
 *           补表后机械转写即得正确繁体（寬度/皮膚/極優/懶加載），无一是误伤本就正确的繁体。
 *           Beta.540 补收「况→況」——MCP 面板分区标题「连接概况」首次用到该字；补表前量化全仓 zh-CN 仅 4 条含「况」
 *           （2 条为本次新文案，2 条为既有「情况下」长期漏转成繁体侧简体），补表后 4 条全部正确转写，零误伤。
 * phrases —— 一简对多繁的歧义字按词定形：复制→複製 但 恢复→恢復；合并→合併 但 并且→並且
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 单字表补收「险→險 / 风→風」，修复繁体「风险」长期漏转（与机械转写互为掩护）
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.423 · 单字表补收「莱→萊」，修复「克莱因蓝」繁体漏转
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.461 · 单字表补收 5 个简体专用形（优宽懒极肤），清偿 tools 域 drift 与 post/shell 域自洽漏转的根因
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 知识图谱新增文案缺字「谱→譜」补入单字表（存量零命中，量化零误伤） */
export const S2T_CHARS =
  '万萬与與专專业業东東丢丟两兩严嚴韩韓岛島个個为為么麼义義习習于於云雲产產仅僅从從们們会會传傳伪僞体體余餘侧側储儲维維尔爾关關内內册冊写寫军軍冲衝净淨准準减減几幾凭憑击擊划劃则則刚剛创創删刪别別务務动動势勢区區协協单單占佔卫衛历歷压壓参參双雙发發变變叠疊台臺叶葉号號后後吗嗎启啟员員响響团團围圍国國图圖场場坏壞块塊墙牆声聲壳殼处處备備复復头頭夹夾学學宁寧实實审審对對导導将將尽盡层層属屬带帶并並广廣库庫应應废廢开開异異弃棄张張弹彈强強归歸当當录錄彻徹径徑忆憶态態总總悬懸惯慣户戶托託执執扩擴扫掃抛拋护護报報担擔拦攔拨撥择擇挂掛损損换換据據携攜数數断斷无無旧舊时時显顯暂暫机機杀殺权權条條来來构構标標栈棧栏欄样樣档檔检檢横橫欢歡没沒浅淺测測浏瀏润潤渐漸温溫滤濾灾災点點热熱状狀独獨环環现現电電畅暢盖蓋盘盤码碼确確离離种種积積称稱稳穩筛篩签簽简簡类類粤粵紧緊约約级級纯純纹紋线線组組细細织織终終经經绑綁结結绕繞绘繪给給络絡绝絕统統继繼绪緒续續绿綠缀綴缓緩编編缩縮网網联聯脑腦脚腳节節范範荐薦获獲补補装裝见見观觀规規视視览覽触觸计計认認议議记記许許论論设設访訪证證识識诉訴诊診词詞译譯试試话話询詢该該详詳语語误誤说說请請读讀调調谨謹贝貝败敗账賬质質费費资資趋趨车車转轉轮輪软軟载載较較辅輔辑輯输輸边邊缘緣达達迁遷过過运運还還这這进進连連适適选選递遞逻邏遗遺遥遙邮郵邻鄰采採里裡钟鐘钥鑰钮鈕链鏈销銷锁鎖错錯键鍵镜鏡长長门門闪閃闭閉问問间間阅閱队隊阶階际際随隨隐隱静靜页頁颜顏顶頂项項须須预預频頻题題额額馈饋驱驅驻駐验驗齐齊贴貼注註志誌干幹蓝藍黄黃兰蘭饱飽铁鐵雾霧针針浓濃滩灘顺順险險风風莱萊优優宽寬懒懶极極肤膚况況谱譜';

export const S2T_PHRASES = {
  复制: '複製',
  重复: '重複',
  复写: '複寫',
  复合: '複合',
  复本: '複本',
  复刻: '複刻',
  复数: '複數',
  恢复: '恢復',
  答复: '答復',
  批复: '批復',
  回复: '回覆',
  复原: '復原',
  修复: '修復',
  复兴: '復興',
  备注: '備註',
  注释: '註釋',
  注册: '註冊',
  标注: '標註',
  批注: '批註',
  注销: '註銷',
  注记: '註記',
  合并: '合併',
  并入: '併入',
  吞并: '吞併',
  兼并: '兼併',
  并案: '併案',
  并且: '並且',
  并排: '並排',
  并发: '並發',
  并行: '並行',
  并非: '並非',
  一并: '一併',
  钟头: '鐘頭',
  时钟: '時鐘',
  闹钟: '鬧鐘',
  钟表: '鐘錶',
  /* Beta.384：多标签页引入「标签」一词。单字层把「签」写成「簽」，
     但「标签」的繁体固定作「標籤」（竹字头），「簽」是签发/签名那一支。
     一简对多繁的歧义字走词表定形 —— 与「复制/恢复」同一套机制，
     不在 12 个语言文件里各写一遍「標籤」，否则以后新增文案又会错回去。 */
  标签: '標籤',
  书签: '書籤'
};

export const S2T = new Map();
for (let i = 0; i + 1 < S2T_CHARS.length; i += 2) S2T.set(S2T_CHARS[i], S2T_CHARS[i + 1]);

const PHRASES = Object.entries(S2T_PHRASES).sort((a, b) => b[0].length - a[0].length);

/** 简体串 → 繁体串（只转字形，不改用词）
 *
 * 不能用「逐个词组做 split/join」：位置的先后会让长词被短词抢先切碎
 * （「恢复写入」里的「复写」会先命中「複寫」，剩下「恢複寫入」）。
 * 改为从左到右扫描，每个位置取**最长**的匹配词，没有再退化为单字。
 */
export function toTw(s) {
  const chars = [...s];
  const maxLen = Math.max(...PHRASES.map(([k]) => [...k].length), 1);
  let i = 0;
  let out = '';
  while (i < chars.length) {
    let hit = null;
    for (let n = Math.min(maxLen, chars.length - i); n >= 1; n--) {
      const seg = chars.slice(i, i + n).join('');
      const t = S2T_PHRASES[seg];
      if (t) {
        hit = { t, n };
        break;
      }
    }
    if (hit) {
      out += hit.t;
      i += hit.n;
    } else {
      out += S2T.get(chars[i]) || chars[i];
      i += 1;
    }
  }
  return out;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.461 · 新规则「繁体直从简体机械转写」的单一权威源：语言域清单从磁盘 parts/*.zh-CN.js 派生，新增语言域自动纳入同步 / 单测 / 打包校验三处，根治「三份手抄 16 域清单各自漏掉 tools 域」的补丁式反模式。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** 语言域清单（单一权威源）：从 src/i18n/parts/*.zh-CN.js 现场派生。
 *  绝不手抄 —— 新增一个语言域只要在 parts 下放 {域}.zh-CN.js + {域}.zh-TW.js + {域}.en.js，
 *  gen-zhtw / i18n-completeness / check-dist-i18n 三处同时自动纳入，不可能再漏域。 */
export function listDomains() {
  const parts = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'i18n', 'parts');
  return fs
    .readdirSync(parts)
    .filter((f) => f.endsWith('.zh-CN.js'))
    .map((f) => f.slice(0, -'.zh-CN.js'.length))
    .sort();
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.461 · 同步目标覆盖两侧 i18n 目录：src/i18n/parts（渲染进程）与 electron/i18n/parts（主进程 sys/menu）。此前 gen-zhtw 只扫 src 侧，导致 electron 侧 sys 域「皮肤」漏转逃过同步、被 standardize 逐字转字形断言当场抓出（Beta.461 实测 2 条）。一处派生，两侧通吃。 */
export function listI18nTargets() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const dirs = [path.join(root, 'src', 'i18n', 'parts'), path.join(root, 'electron', 'i18n', 'parts')];
  return dirs.flatMap((dir) =>
    fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.zh-CN.js'))
      .map((f) => ({ dir, domain: f.slice(0, -'.zh-CN.js'.length) }))
  );
}
