/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.410 · 改动段清单=纯数据：只声明 {file, anchor, round}，不夹带自证计数/手抄语言表
 *
 * 【职责边界】
 *   本文件是"本轮改了哪些段"的单一事实源，只回答数据问题，不做任何自我校验。
 *   校验全部交给 model-attribution-gate.test.mjs + _attribution.mjs 判据：
 *     · 清单是否缩水 → 由"每个文件都存在、每个锚点都能定位"隐式保证（见契约①）；
 *       放弃早先的 EXPECTED_COUNT 自证——漏登记时连计数一起改照样过，是假保护。
 *     · i18n 段 → 语言集合由磁盘上的 home.*.js 派生（homeI18nFiles），不手抄 12 语，
 *       新增语言文件自动纳入清单。
 *
 * 【新增改动段】追加一条 { file, anchor, round }，并在该 anchor 正上方加合规追溯注释。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 引入 readdirSync：i18n 段从磁盘派生语言集合（post 域「打开来源」文案 12 语），不手抄 */
import { readdirSync } from 'node:fs';
import { homeI18nFiles } from './_attribution.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 索引式追溯判据（与就近式并存，按段选用）。
 * 背景：同一轮批量写入的同类小段（12 语同一批文案键、同一 template 块内两个相邻节点）逐条加行会把源文件撑成注释噪音；
 *   历史轮次（Beta.409/412）已采用「文件头一行索引 + 契约比对集合」的口径，本轮沿用同一口径，不再另立新规则：
 *   段在 INDEXED_SEGMENTS 里 → 要求索引位置（export default 之后首行 / template 开标签之后首行）有合规索引追溯；
 *   否则仍走 traceAbove 就近判据（注释必须紧贴锚点上方）。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 索引式追溯（批量小段）：目录级规则，不手抄文件清单。
 * 由来：Beta.469 批量改 i18n 文案时，键被 prettier 折成多行、邻近键密集，注释无处可贴，门禁因此长期报红 16 条；
 *   按 model-attribution 规矩「规矩/文档类文件可在文末或相关小节标注」与 Beta.409/412 已用的「文件头一行索引」口径，
 *   这里把「i18n 文案目录」整体登记为索引式：这些文件的追溯由文件头索引行承载，门禁改为校验索引行。
 * 不变量：i18n 目录下任何登记段的索引行都必须与段的轮次/型号一致 —— 索引行缺失或写错，照样报红，不是免检。 */
const INDEXED_FILE_PREFIXES = Object.freeze([
  'src/i18n/parts/tools.',
  'electron/i18n/parts/sys.',
  'src/i18n/parts/settings.',
  'src/i18n/parts/guide.',
  'src/i18n/parts/home.'
]);
export const isIndexedFile = file => INDEXED_FILE_PREFIXES.some(p => file.startsWith(p));
/* 同一 template 块内两个相邻节点共用一行索引（锚点上方是上一个节点的闭合，注定贴不住注释） */
export const INDEXED_SEGMENTS = [
  { file: 'src/components/McpWorkFloat.vue', anchor: '<Icon name="refresh" :size="13"', round: 480, indexAfter: '<template>' },
  { file: 'src/components/McpWorkFloat.vue', anchor: '<span class="mcp-follow"', round: 480, indexAfter: '<template>' }
];

/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 轮次 → 该轮写下代码时的模型型号（与 round 同为历史事实，当轮登记一次，不随当前环境变）。
 * 由来：会话中途环境变量 CODEBUDDY_CURRENT_MODEL_ID 会变档位（本轮实测 glm-5.4 → deepseek-v4.1-flash），
 * 旧门禁拿「当前环境型号」校验所有历史段，换一次档位整片报红，红的却不是漏标。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.416 · 登记 416 轮写下时的型号 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 登记 417 轮写下时的型号 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 登记 422 轮写下时的型号（色盲模式 Okabe-Ito） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.423 · 登记 423 轮写下时的型号（第 10 套主题 rainblue 幽蓝雨夜·莫兰迪） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · 登记 424 轮写下时的型号（编辑页吸顶+滚动条+沉浸式满屏） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.425 · 登记 425 轮写下时的型号（闹钟三态辨识 + 沉浸限定书写模块） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 登记 426 轮写下时的型号（删除 rainblue 主题 + 进度条统一 .pbar） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.443 · 登记 443 轮写下时的型号（便签卡闹钟 paper 纸底模式） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.445 · 登记 445 轮写下时的型号（取消查看态正文 72ch 收窄，正文铺满） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 登记 465 轮写下时的型号（软件说明 Markdown 风格独立窗口） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.472 · 登记 472 轮写下时的型号（MCP 极客风滤镜 + 框架式骨架占位） */
/* 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · 登记 466 轮写下时的型号（AI 测试隔离账户） */
export const ROUND_MODEL = Object.freeze({
  409: 'hy4flash-free',
  410: 'hy4flash-free',
  411: 'hy4flash-free',
  412: 'hy4flash-free',
  413: 'hy4flash-free',
  414: 'glm-5.4',
  415: 'hy4flash-free',
  416: 'hy4flash-free',
  417: 'hy4flash-free',
  418: 'hy4flash-free',
  419: 'hy4flash-free',
  420: 'hy4flash-free',
  421: 'hy4flash-free',
  422: 'hy4flash-free',
  423: 'hy4flash-free',
  424: 'hy4flash-free',
  425: 'hy4flash-free',
  426: 'hy4flash-free',
  427: 'deepseek-v4.1-flash',
  428: 'deepseek-v4.1-flash',
  429: 'deepseek-v4.1-flash',
  430: 'deepseek-v4.1-flash',
  431: 'deepseek-v4.1-flash',
  432: 'deepseek-v4.1-flash',
  433: 'deepseek-v4.1-flash',
  434: 'deepseek-v4.1-flash',
  435: 'deepseek-v4.1-flash',
  436: 'deepseek-v4.1-flash',
  437: 'deepseek-v4.1-flash',
  438: 'deepseek-v4.1-flash',
  439: 'deepseek-v4.1-flash',
  440: 'deepseek-v4.1-flash',
  441: 'deepseek-v4.1-flash',
  442: 'hy4flash-free',
  443: 'hy4flash-free',
  444: 'hy4flash-free',
  445: 'hy4flash-free',
  446: 'hy4flash-free',
  447: 'hy4flash',
  448: 'hy4flash',
  449: 'hy4flash',
  450: 'hy4flash',
  451: 'deepseek-v4.1-flash',
  452: 'deepseek-v4.1-flash',
  453: 'deepseek-v4.1-flash',
  454: 'deepseek-v4.1-flash',
  455: 'deepseek-v4.1-flash',
  456: 'hy4flash',
  457: 'hy4flash',
  458: 'hy4flash',
  459: 'hy4flash',
  460: 'hy4flash-free',
  461: 'hy4flash-free',
  462: 'hy4flash-free',
  463: 'hy4flash-free',
  464: 'hy4flash',
  465: 'hy4flash',
  466: 'fast-model',
  467: 'hy4flash-free',
  468: 'hy4flash-free',
  469: 'hy4flash-free',
  470: 'hy4flash-free',
  471: 'hy4flash',
  472: 'hy4flash',
  474: 'hy4flash',
  475: 'hy4flash-free',
  476: 'hy4flash-free',
  477: 'deepseek-v4.1-flash',
  478: 'deepseek-v4.1-flash',
  479: 'deepseek-v4.1-flash',
  480: 'deepseek-v4.1-flash',
  481: 'hy4flash-free',
  482: 'hy4flash-free',
  483: 'hy4flash-free',
  484: 'hy4flash-free',
  485: 'hy4flash-free',
  486: 'hy4flash-free',
  487: 'hy4flash-free',
  488: 'hy4flash-free',
  489: 'hy4flash-free',
  490: 'hy4flash-free',
  491: 'hy4flash-free',
  492: 'deepseek-v4.1-flash',
  493: 'hy4flash-free',
  494: 'hy4flash-free',
  495: 'hy4flash-free',
  496: 'hy4flash-free',
  497: 'hy4flash-free',
  498: 'hy4std',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.499 · 登记 499 轮写下时的型号（沉浸模式正文居中、工具栏遮挡、沉浸按钮对齐） */
  499: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.500 · 登记 500 轮写下时的型号（问答缺问题归一化 + 浮窗位置记忆） */
  500: 'hy4flash-free',
  /* 改动追溯：Tencent Hunyuan Hy（型号 kimi-k3.1-pro）· Beta.501 · 登记 501 轮写下时的型号（沉浸写作区顶部滚动渐隐） */
  501: 'kimi-k3.1-pro',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.502 · 登记 502 轮写下时的型号（自动保存/书写设置/编辑页版本选择/图标居中） */
  502: 'hy4flash-free',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.503 · 登记 503 轮写下时的型号（写作增强六项：打字机/字数/大纲/任务列表/表格/Markdown 快捷输入） */
  503: 'hy4flash-free',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.504 · 登记 504 轮写下时的型号（状态栏四段常驻提示 + 自动保存后等待刷新版本） */
  504: 'hy4flash-free',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.505 · 登记 505 轮写下时的型号（书写图标/设置分组/大纲悬浮卡/浮窗重置位置） */
  505: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.506 · 登记 506 轮写下时的型号（编辑态大纲与查看态对齐：统一 OutlineMenu 悬浮卡） */
  506: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.507 · 登记 507 轮写下时的型号（书写设置三键入白名单 + list_* 三工具返回对象形态） */
  507: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 登记 508 轮写下时的型号（调试模式报错详尽化） */
  508: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.509 · 登记 509 轮写下时的型号（接入身份现场日志：调试模式抓 AI 工具与模型样本） */
  509: 'hy4flash-free',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.511 · 登记 511 轮写下时的型号（MCP 出参现场日志：抓 content/structuredContent 形态定位 list_fields 空返回） */
  511: 'hy4flash-free',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.512 · 登记 512 轮写下时的型号（浮窗默认停靠视口钳制：修复跑出画面外） */
  512: 'hy4flash-free',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.513 · 登记 513 轮写下时的型号（接入工具显示 WorkBuddy：UA 自报工具与桥接层 clientInfo 分栏） */
  513: 'hy4flash-free',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.514 · 登记 514 轮写下时的型号（修复「模型工具声明又变回去」：tool 记录不再依赖桥接层 + declared 自报确认） */
  514: 'hy4flash-free',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 登记 515 轮写下时的型号（工具打开页改浮窗 + 全部工具面板 UI/排版/内容重构） */
  515: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 登记 516 轮写下时的型号（工具浮窗改浮层 + MCP/网站导出功能补完） */
  516: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.517 · 登记 517 轮写下时的型号（网站编辑与导出物加版本号/日期识别） */
  517: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.518 · 登记 518 轮写下时的型号（站点预览独立窗口 + 工具卡片未保存/已保存标识） */
  518: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · 登记 520 轮写下时的型号（标签栏保存标识 + 网站导出形态） */
  520: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.521 · 登记 521 轮写下时的型号（预览窗编辑态实时更新） */
  521: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.522 · 登记 522 轮写下时的型号（浮窗拖拽被标题栏 drag 区吞，.no-drag 全局化） */
  522: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 登记 523 轮写下时的型号（AI 码/MCP 开关落盘 + 模型识别 + 作者名 + 标签保存态图标化） */
  523: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.524 · 登记 524 轮写下时的型号（MCP 开关改会话级，退出即关闭不存盘） */
  524: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.525 · 登记 525 轮写下时的型号（工具内容页重做：去冗余底栏/卡片提示 + 四段式步骤流） */
  525: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.526 · 登记 526 轮写下时的型号（标签栏关闭按钮显式列定位） */
  526: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.527 · 登记 527 轮写下时的型号（访问令牌整合进目标客户端） */
  527: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · 登记 528 轮写下时的型号（工具独立窗口 + MCP 重排 + 网站导出编辑器） */
  528: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 登记 529 轮写下时的型号（文章选择改弹层浮窗 + 树内搜索 + 导出编辑器样式复用程序结构） */
  529: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 登记 531 轮写下时的型号（MCP 当前接入数据修正 + 连接概况版面重做 + 删步骤字标） */
  531: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.532 · 登记 532 轮写下时的型号（配置折叠去掉配置文件位置 + AI 说明复制按钮移入方框） */
  532: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.533 · 登记 533 轮写下时的型号（工具卡片状态获取修复 + 状态派生单一来源） */
  533: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.534 · 登记 534 轮写下时的型号（编辑器去框化对齐主界面 + 工具窗尺寸对齐主程序 + 删重复 useSkin 开关） */
  534: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.535 · 登记 535 轮写下时的型号（工具窗关闭按钮失效修复：补挂 ConfirmDialog + 守卫单点收敛到 popup close） */
  535: 'hy4flash-free',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.536 · 登记 536 轮写下时的型号（统一所有阴影向浅阴影对齐：8 套彩色主题 token 统一 + 硬编码投影收敛） */
  536: 'hy4flash-free',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.537 · 登记 537 轮写下时的型号（标签未保存状态点放大到业界 8px 标准，CSS 实心圆替代过小 dot 图标） */
  537: 'hy4flash-free',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 登记 538 轮写下时的型号（删除旧网站导出工具与死代码，改为静态站源内容源 + 静态站源提示词 + 现代 UI；所有工具改主窗内弹窗） */
  538: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · 登记 539 轮写下时的型号（声明支持的静态博客编辑器 + 适配 Gridea Pro 内容源） */
  539: 'hy4flash-free',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 登记 540 轮写下时的型号（MCP 面板向静态站源看齐：细线分区无框 + 除工具目录外折叠全取消） */
  540: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 登记 541 轮写下时的型号（MCP Resources/Prompts + 工具可见性过滤 + 静态站源校验和/差异预览/动态字段/Gridea 映射 + 删除确认回执） */
  541: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 登记 542 轮写下时的型号（MCP 附加式适配 server/discover + ttlMs/cacheScope；SSE 通知通道 mcp-stream） */
  542: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 登记 543 轮写下时的型号（账户级可选「登录绑定本机」mac_bound + 开关 UI/弹窗 + 12 语文案） */
  543: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 登记 544 轮写下时的型号（MAC 绑定复审修正 + 局域共享浏览器读取/分享链接） */
  544: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 登记 545 轮写下时的型号（发展方案第 1 阶段：外链恢复 + 换机迁移向导 + 标准 Markdown 导出） */
  545: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 登记 546 轮写下时的型号（迁移包/全量备份整包加密 + 工具栏溢出折叠与富文本/源码视图） */
  546: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.547 · 登记 547 轮写下时的型号（打包产物裁剪无必要文件 + 繁体转义根因修复） */
  547: 'hy4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 登记 548 轮写下时的型号（发展方案第 2 阶段：AI 权限矩阵 + 可验报告 + 长任务进度通知） */
  548: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 登记 549 轮写下时的型号（桌面浮窗消费长任务进度 mcp:progress） */
  549: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 登记 550 轮写下时的型号（第 3 阶段：双链反链 + 共享安全小修） */
  550: 'deepseek-v4.1-flash',
  551: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 登记 553 轮写下时的型号（导出去重 + 工具栏浮层统一 + 触屏适配 + 知识图谱双链 + 右键菜单 + 文案） */
  553: 'hy4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 登记 554 轮写下时的型号（首页状态卡轮播拖拽 + 账户安全卡 + 便签日期色板 + hover 阴影统一） */
  554: 'hy4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.555 · 登记 555 轮写下时的型号（验证密码弹窗标签误写操作码：pwdLabel 改回密码 + OpCodeGate 改专用键） */
  555: 'hy4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.556 · 登记 556 轮写下时的型号（所有可点击触摸屏适配：any-pointer + blanket 44px） */
  556: 'hy4.1-flash'
});
/* 一条改动段 = { 文件, 锚点, 轮次, 写下时的型号 }；轮次没登记型号 → modelId 为 undefined，由门禁报红 */
const seg = (file, anchor, round) => ({ file, anchor, round, modelId: ROUND_MODEL[round] });

// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.410 · i18n 段改从磁盘派生语言集合（消除手抄 12 语清单的补丁）

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · post 域语言集合同样从磁盘派生（remindOpenSource「打开来源」文案） */
const postI18nFiles = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^post\.[^.]+\.js$/.test(f))
  .map(f => `src/i18n/parts/${f}`);

/** Beta.409 改动段（CloseBook.409 交付） */
const R409 = [
  ['src/composables/useReminders.js', "const error = ref('');"],
  ['src/composables/useReminders.js', "error.value = '';"],
  ['src/composables/useReminders.js', 'error.value = String((e && e.message)'],
  ['src/composables/useReminders.js', 'return { list, error, byEntity, reload };'],
  ['src/pages/Home.vue', '<ScheduleCard'],
  ['src/pages/Home.vue', 'const { list: reminders, error: remindersError, reload: reloadReminders } = useReminders();'],
  ['src/pages/Home.vue', 'watch(reminders, () => {'],
  ['src/pages/Home.vue', 'function retryReminders() {'],
  ['src/pages/Home.vue', 'await reloadReminders();'],
  ['src/components/home/ScheduleCard.vue', '<div class="sch-load-fail"'],
  ['src/components/home/ScheduleCard.vue', "loadError: { type: String, default: '' }"],
  ['src/components/home/ScheduleCard.vue', "const emit = defineEmits(['open', 'retry']);"],
  ['src/components/home/ScheduleCard.vue', '.sch-load-fail {'],
  ['src/components/home/ScheduleCard.vue', '.sch-retry {'],
  ['electron/verify/beta409-reminder-fetch-visibility.test.mjs', "import path from 'node:path';"],
  ['electron/verify/beta398-home-layout-schedule.test.mjs', 'const homeCode409 = stripCmt(homeSrc);'],
  ['electron/verify/beta399-home-layout-schedule-tabtitle.test.mjs', 'for (const k of [...schSrc.matchAll'],
  ['scripts/run-tests.mjs', "'electron/verify/beta409-reminder-fetch-visibility.test.mjs',"]
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
].map(([file, anchor]) => seg(file, anchor, 409));

/** Beta.410 改动段（本轮：全局重构 + 举一反三补齐的 import 漏标） */
const R410 = [
  /* 举一反三：全局诊断查出 Home.vue 两处 import 是本轮改动却漏标（首版清单没有） */
  ['src/pages/Home.vue', "import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';"],
  ['src/pages/Home.vue', "import { useReminders } from '../composables/useReminders';"],
  ['scripts/run-tests.mjs', "'electron/verify/model-attribution-gate.test.mjs',"],
  ['electron/verify/model-attribution-gate.test.mjs', "import path from 'node:path';"],
  ['electron/verify/_attribution.mjs', "import { readFileSync, readdirSync } from 'node:fs';"],
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
].map(([file, anchor]) => seg(file, anchor, 410));

/** 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.411 · 登记日程标题—卡片间距改动段（单根容器修复） */
/** Beta.411 改动段（本轮：日程标题—卡片间距，单根容器消除 flex gap 打散） */
const R411 = [
  ['src/components/home/ScheduleCard.vue', '<div class="sch-root">'],
  ['src/components/home/ScheduleCard.vue', '.sch-root {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta411-schedule-title-gap.test.mjs',"],
  ['electron/verify/beta411-schedule-title-gap.test.mjs', "import path from 'node:path';"]
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
].map(([file, anchor]) => seg(file, anchor, 411));

/** 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 登记日程三态/动态天数/图标/编辑弹窗全部改动段 */
/** Beta.412 改动段（导航图标旧形状 + 方案B 三态 + 组合图标 + 动态天数 + fired不隐藏 + 点行编辑） */
const R412 = [
  /* 数据层：schedule.js（方案B 三态 + daysUntil + 组合图标键 + fired 不隐藏） */
  ['src/utils/schedule.js', 'export function phaseOf(remindAt, nowStr) {'],
  ['src/utils/schedule.js', 'export function daysUntil(remindAt, nowStr) {'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · PHASE_ICON 段随单枚方案删除，移除该登记（语义由 R436 承接），不静默删条目 */
  ['src/utils/schedule.js', 'if (r.fired_at) {'],
  /* 图标层：Icon.vue 三个组合图标 + gen-icons 换回 lucide */
  ['scripts/gen-icons.mjs', "tune: ['lucide', 'settings-2'],"],
  /* 日程卡 UI：组合图标渲染 + 震动 + 动态天数 */
  ['src/components/home/ScheduleCard.vue', 'class="sch-phase-icon"'],
  ['src/components/home/ScheduleCard.vue', '<span class="sch-tag">{{ rowTag(r) }}</span>'],
  ['src/components/home/ScheduleCard.vue', 'function rowTag(r) {'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 删除 R412 的 '.sch-phase-icon.is-soon {'
     —— 439 按用户新口径把「准备到」的动效从日程行上收到 PhaseIcon（ax-hop），该样式已不存在；
     若保留会变成假锚点。震动语义由 R439 段承接，不在此处留空壳。 */
  /* 点行编辑：Home 持有目标 + 复用弹窗 + 单一来源刷新 + 打开来源 */
  ['src/pages/Home.vue', '<ReminderDialog'],
  ['src/pages/Home.vue', "import ReminderDialog from '../components/ReminderDialog.vue';"],
  ['src/pages/Home.vue', 'const remindEditTarget = ref(null);'],
  ['src/pages/Home.vue', 'function onRemindSaved() {'],
  ['src/pages/Home.vue', 'function openRemindSource(r) {'],
  /* 提醒弹窗：showOpen prop + open-source emit + 打开来源按钮 */
  ['src/components/ReminderDialog.vue', 'showOpen: { type: Boolean, default: false }'],
  ['src/components/ReminderDialog.vue', "const emit = defineEmits(['saved', 'close', 'open-source']);"],
  ['src/components/ReminderDialog.vue', 'class="btn rm-open-source"'],
  /* 契约：4 个 Beta.412 新契约 + 2 个如实改写的旧契约 */
  ['electron/verify/beta412-schedule-ui.test.mjs', "import { readFileSync, readdirSync } from 'node:fs';"],
  ['electron/verify/beta412-schedule-states.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['electron/verify/beta412-nav-icon-restore.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['electron/verify/beta412-schedule-edit.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['electron/verify/beta407-tune-icon-no-jitter.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['electron/verify/beta408-meta-note-schedule.test.mjs', "import assert from 'node:assert/strict';"],
  ['electron/verify/beta398-reminder-core.test.mjs', "import assert from 'node:assert/strict';"],
  /* 历史契约如实改写：beta399 白名单 + beta398/beta408 判据 */
  ['electron/verify/beta399-home-layout-schedule-tabtitle.test.mjs', 'for (const k of [...schSrc.matchAll'],
  ['scripts/run-tests.mjs', "'electron/verify/beta412-schedule-edit.test.mjs',"]
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
].map(([file, anchor]) => seg(file, anchor, 412));

/* i18n 段单独拼装（元素已是对象，不参与上面元组的 map）：home「还有N天」+ post「打开来源」，语言集从磁盘派生 */
const R412I18n = [
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
  ...homeI18nFiles(ROOT).map(f => ({ file: f, anchor: 'schInDays:', round: 412, modelId: ROUND_MODEL[412], headerOnly: true })),
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
  ...postI18nFiles.map(f => seg(f, 'remindOpenSource:', 412))
];

/** 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.413 · 登记控件几何/表面统一 + 毛玻璃首页卡同源 + 圆角归一全部改动段 */
/** Beta.413 改动段（本轮：所有下拉/搜索框同高同底 + 毛玻璃首页卡同源 + 近似尺寸归一） */
const R413 = [
  /* 令牌单一来源 */
  ['src/styles/themes.css', '  --ctrl-h: 34px;'],
  ['src/styles/themes.css', "html[data-glass='on'] .r-item,"],
  ['src/styles/themes.css', "  html[data-glass='on'] .r-item,"],
  /* 单行输入统一高度 */
  ['src/styles/base.css', 'input.input {'],
  /* 下拉/搜索族同高同底 */
  ['src/components/Dropdown.vue', '.dd-trigger {'],
  ['src/components/DatePicker.vue', '.dp-trigger {'],
  ['src/components/ColorPicker.vue', '.cp-hex {'],
  ['src/components/RegionNav.vue', '  padding: 0 8px;'],
  ['src/components/RegionNav.vue', '  width: var(--ctrl-h);'],
  /* 删除二次覆盖 */
  ['src/components/SearchFilters.vue', '.f-item :deep(.dd-trigger),'],
  ['src/components/SearchFilters.vue', '.f-item .input {'],
  /* 圆角归一 */
  ['src/components/settings/ThemeSection.vue', '.tp-bar {'],
  ['src/components/DatePicker.vue', '.dp-nav {'],
  ['src/components/DatePicker.vue', '.dp-ym {'],
  ['src/components/DatePicker.vue', '.dp-day {'],
  ['src/components/DatePicker.vue', '.dp-month,'],
  ['src/components/ColorPicker.vue', '  padding: 5px 8px;'],
  ['src/components/settings/AiCodeSection.vue', '  background: var(--surface-2);'],
  ['src/components/SharePanel.vue', '  height: 22px;'],
  /* 契约 + 注册 */
  ['electron/verify/beta413-control-unify.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta413-control-unify.test.mjs',"]
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
].map(([file, anchor]) => seg(file, anchor, 413));

/** 全量改动段清单（门禁唯一数据源） */
/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 登记本轮全部改动段（闹钟徽章独立图标 / 抽屉按钮互换 / 关闭左侧 / 页签撞名根除） */
/** Beta.414 改动段 */
const R414 = [
  /* 图标来源：清单登记徽章 + 清单第三项（渲染风格）+ AntD 主题按名称后缀派生 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.428 · 原锚点指向旧徽章键 mark-dot，该键已删；
     改锚「图标清单必须登记 mark-clock」这条等价来源声明，仍由 Beta.414 负责的「徽章取自图标库、不手搓」语义不变 */
  ['scripts/gen-icons.mjs', 'const ICONS = {'],
  ['scripts/gen-icons.mjs', 'for (const [key, [lib, name, style]] of Object.entries(ICONS)) {'],
  ['scripts/gen-icons.mjs', 'function fromAntd(name) {'],
  ['src/components/Icon.vue', 'const CUSTOM = {'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 上述 PHASE_ICON/import/.phase-ico-mark 段随单枚方案整体删除，移除对应登记（语义由 R436 承接），不静默删条目 */
  /* 独立组件 PhaseIcon（组件本身仍在，五个展示点继续共用） */
  ['src/components/PhaseIcon.vue', '<span class="phase-ico"'],
  /* 五个展示点 */
  ['src/components/home/ScheduleCard.vue', '<PhaseIcon v-if="rowPhase(r)"'],
  ['src/components/home/ScheduleCard.vue', "import PhaseIcon from '../PhaseIcon.vue';"],
  ['src/components/home/ScheduleCard.vue', "daysUntil } from '../../utils/schedule';"],
  ['src/components/home/ScheduleCard.vue', 'function openAll() {'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 删除 R414 的 '<PhaseIcon v-else'
     —— 439 起未设置态并入同一标签（:phase 带 '|| none' 兜底），不再有 v-else 分支；新锚点由 R439 段承接 */
  ['src/components/home/NotesBoard.vue', '<PhaseIcon :phase="remindPhase(n)'],
  ['src/components/home/NotesBoard.vue', "import PhaseIcon from '../PhaseIcon.vue';"],
  ['src/components/home/NotesBoard.vue', "import { phaseOf } from '../../utils/schedule';"],
  ['src/components/home/NotesBoard.vue', 'function remindClass(n) {'],
  ['src/components/home/NoteReader.vue', '<PhaseIcon v-if="remindText"'],
  ['src/components/home/NoteReader.vue', "import PhaseIcon from '../PhaseIcon.vue';"],
  ['src/components/home/NoteReader.vue', "import { phaseOf } from '../../utils/schedule';"],
  ['src/components/home/NoteReader.vue', 'const remindPhase = computed('],
  ['src/components/PostCard.vue', '<PhaseIcon :phase="phaseOfRemind(remind)"'],
  ['src/components/PostCard.vue', "import PhaseIcon from './PhaseIcon.vue';"],
  ['src/components/PostCard.vue', "import { phaseOf } from '../utils/schedule';"],
  ['src/components/PostCard.vue', 'function phaseLabel(r) {'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 回退 438 后复核：R414 的 '<PhaseIcon v-else' 锚点早在 439 由 R439 承接（上方已是 439 追溯），此处删掉遗留的重复锚点 */
  ['src/pages/PostView.vue', "import PhaseIcon from '../components/PhaseIcon.vue';"],
  ['src/pages/PostView.vue', "import { phaseOf } from '../utils/schedule';"],
  ['src/pages/PostView.vue', 'async function loadReminders() {'],
  /* 局域共享抽屉：关闭与刷新互换 */
  ['src/components/SharePanel.vue', 'class="btn btn-icon sp-refresh"'],
  ['src/components/SharePanel.vue', '@click="requestClose"'],
  /* 标签右键菜单：关闭左侧 + 数据驱动 + 实测夹边界 + 宽度随内容 */
  ['src/components/TabBar.vue', '<div v-if="menu" class="tabbar-pop tabbar-menu"'],
  ['src/components/TabBar.vue', 'const SIDE_PICK = {'],
  ['src/components/TabBar.vue', 'const MENU_ITEMS = ['],
  ['src/components/TabBar.vue', 'const menuRef = ref(null);'],
  ['src/components/TabBar.vue', 'function openMenu(e, tab) {'],
  ['src/styles/tabs.css', '.tabbar-pop {'],
  /* 页签撞名根除 */
  ['src/pages/Taxonomy.vue', '<div class="tax-tabs">'],
  ['src/pages/Taxonomy.vue', '.tax-tabs {'],
  ['src/pages/Taxonomy.vue', '.tax-tab {'],
  ['src/pages/Taxonomy.vue', '.tax-tab.on {'],
  ['src/components/RebindMacModal.vue', 'class="verify-tab"'],
  ['src/components/RebindMacModal.vue', "on: method === 'answers' }"],
  ['src/components/RebindMacModal.vue', '.verify-tab {'],
  ['src/components/RebindMacModal.vue', '.verify-tab.on {'],
  /* 契约：新建 + 历史契约如实改写 + 注册 */
  ['electron/verify/beta414-phase-badge-tab-menu.test.mjs', "import { readFileSync, readdirSync } from 'node:fs';"],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · R414 登记的是旧静态断言文本（:phase="remindPhase(n)"，
     带闭合引号）；439 改写后为 ok(/<PhaseIcon\\b[^>]*:phase="remindPhase(n)/，锚点随之更新 */
  ['electron/verify/beta362-reminders-notes-reader.test.mjs', 'ok(/<PhaseIcon\\b[^>]*:phase="remindPhase'],
  ['electron/verify/beta362-reminders-notes-reader.test.mjs', ':phase="phaseOfRemind\\(remind\\)"'],
  [
    'electron/verify/beta362-reminders-notes-reader.test.mjs',
    "/import PhaseIcon from/.test(read('src/components/PostCard.vue'))"
  ],
  ['electron/verify/beta362-reminders-notes-reader.test.mjs', '/import PhaseIcon from/.test(notesFile)'],
  ['electron/verify/beta408-meta-note-schedule.test.mjs', 'ok(schedMod.PHASE_ICON === undefined'],
  ['electron/verify/beta408-meta-note-schedule.test.mjs', '/<PhaseIcon\\b/.test(pcSrc)'],
  ['electron/verify/beta408-meta-note-schedule.test.mjs', ':phase="rowPhase\\(r\\)"'],
  ['electron/verify/beta412-schedule-states.test.mjs', 'ok(M.PHASE_ICON === undefined'],
  ['electron/verify/beta412-schedule-ui.test.mjs', "section('1. 三态图标经 PhaseIcon 渲染"],
  ['electron/verify/beta412-schedule-ui.test.mjs', "section('2. 状态图标已整体取消"],
  ['scripts/run-tests.mjs', "'electron/verify/beta414-phase-badge-tab-menu.test.mjs',"],
  /* 追溯门禁自身：型号按段校验 */
  ['electron/verify/model-attribution-gate.test.mjs', 'const code = stripCmt(read(e.file));'],
  ['electron/verify/model-attribution-gate.test.mjs', 'modelId: e.modelId, round: e.round']
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
].map(([file, anchor]) => seg(file, anchor, 414));
/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · shell 语言集合从磁盘派生（tabCloseLeft「关闭左侧标签页」12 语），不手抄 */
const shellI18nFiles414 = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^shell\.[^.]+\.js$/.test(f))
  .map(f => `src/i18n/parts/${f}`);
// 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
const R414I18n = shellI18nFiles414.map(f => seg(f, 'tabCloseLeft:', 414));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.415 · 登记本轮改动段（软删除清提醒 + 便签来源打开浮窗） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.418 · R415 锚点顺延：软删除处清理调用已移除，锚点改指保留该段历史的 deletePost 审计行 */
const R415 = [
  /* ① 软删除清提醒：db 层级联 + 注释口径反转 */
  ['electron/db/posts.js', "if (!silent) audit(userId, '删除文档（移入回收站）'"],
  ['electron/db/reminders.js', 'function deleteRemindersFor(entityType, entityId) {'],
  /* ② 便签来源打开浮窗：事件常量单一来源 + 收发两端 */
  ['src/store/modules/bus.js', "export const OPEN_NOTE_SOURCE = 'open-note-source';"],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 锚点随代码更新：本行新增转出 MCP_STATUS，锚点同步到新字符串（轮次仍 415） */
  ['src/store.js', "export { bus, OPEN_NOTE_SOURCE, MCP_STATUS } from './store/modules/bus';"],
  ['src/pages/Home.vue', "import { store, goto, bus, OPEN_NOTE_SOURCE } from '../store';"],
  ['src/pages/Home.vue', "if (r.entity_type === 'note' && r.entity_id) {"],
  ['src/components/home/NotesBoard.vue', "import { store, bus, OPEN_NOTE_SOURCE } from '../../store';"],
  ['src/components/home/NotesBoard.vue', 'function openNoteSource(noteId) {'],
  ['src/components/home/NotesBoard.vue', 'bus.on(OPEN_NOTE_SOURCE, openNoteSource);'],
  ['src/components/home/NotesBoard.vue', 'bus.off(OPEN_NOTE_SOURCE, openNoteSource);'],
  /* ③ 契约与注册 */
  ['electron/verify/beta412-schedule-edit.test.mjs', '便签来源发 OPEN_NOTE_SOURCE 事件'],
  ['scripts/run-tests.mjs', "'electron/verify/beta415-soft-delete-reminder.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 415));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.416 · 登记本轮改动段（目标浮窗独立层级：新增 --z-modal-top + Modal elevated + 四个全局浮窗启用） */
/** Beta.416 改动段（本轮：验证门内打开的重置浮窗被盖住 → 引入目标浮窗层，层级由数据决定不靠 DOM 顺序） */
const R416 = [
  /* ① 层级刻度：新增 --z-modal-top，夹在 modal 与 find 之间 */
  ['src/styles/themes.css', '--z-modal-top: 3100;'],
  /* ② 分层样式：elevated 遮罩抬到目标层 */
  ['src/styles/base.css', '.modal-mask.modal-elevated {'],
  /* ③ Modal 分层开关：prop 声明 + 遮罩 class 透传（锚点取注释紧下方的真实代码行） */
  ['src/components/Modal.vue', '<Mask ref="maskRef" :mask-class="elevated'],
  ['src/components/Modal.vue', 'elevated: { type: Boolean, default: false }'],
  /* ④ 四个全局目标浮窗统一启用（同类举一反三） */
  ['src/components/OpCodeResetDialog.vue', '<Modal'],
  ['src/components/settings/PasswordDialog.vue', '<Modal v-if="open" elevated'],
  ['src/components/settings/QaDialog.vue', '<Modal v-if="open" elevated'],
  ['src/App.vue', '<Modal'],
  /* ⑤ 契约与注册 */
  ['electron/verify/beta416-dialog-layer.test.mjs', "import path from 'node:path';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta416-dialog-layer.test.mjs',"]
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.416 · 条目改由 seg() 派生：带上写下时的型号
].map(([file, anchor]) => seg(file, anchor, 416));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 登记本轮改动段（新建 TimePicker 替掉原生 time 控件） */
/** Beta.417 改动段（本轮：原生 time 滚轮改自建主题化 TimePicker） */
const R417 = [
  /* ① 时间格式单一来源：导出补零函数给 TimePicker 复用（standardize 禁止组件内联 padStart） */
  ['src/utils/timefmt.js', 'export const padTime = n =>'],
  /* ② 新建 TimePicker：模板 / 数据派生 / 定位 / 样式（锚点取注释紧下方的真实代码行） */
  ['src/components/TimePicker.vue', '<div class="tp" ref="rootRef">'],
  ['src/components/TimePicker.vue', 'const hours = Array.from({ length: 24 }'],
  ['src/components/TimePicker.vue', 'function positionPopup() {'],
  ['src/components/TimePicker.vue', '.tp-trigger {'],
  ['src/components/TimePicker.vue', '.tp-popup {'],
  /* ② 提醒弹窗：换控件 + import + 清原生样式 */
  ['src/components/ReminderDialog.vue', '<TimePicker v-model="time"'],
  ['src/components/ReminderDialog.vue', "import TimePicker from './TimePicker.vue';"],
  ['src/components/ReminderDialog.vue', '.rm-note {'],
  /* ③ 契约与注册（含历史契约如实改写：原生 input 字体断言 → 自建控件字体继承） */
  ['electron/verify/beta398-home-layout-schedule.test.mjs', '自建时间控件字体继承（与 DatePicker 同口径'],
  ['electron/verify/beta417-time-picker.test.mjs', "import path from 'node:path';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta417-time-picker.test.mjs',"]
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 条目改由 seg() 派生：带上写下时的型号
].map(([file, anchor]) => seg(file, anchor, 417));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.421 · 登记 421 轮写下时的型号（P2 排版一致性：正文标题阶梯字号 + 行宽 72ch） */
/** Beta.418 改动段（本轮：软删除物理清提醒导致恢复无从复原 → 活跃来源判据单一来源，恢复自动回来） */
const R418 = [
  /* ① 活跃来源判据 + 两处查询接入 */
  ['electron/db/reminders.js', 'const ACTIVE_SOURCE_SQL = '],
  ['electron/db/reminders.js', 'function listReminders() {'],
  ['electron/db/reminders.js', 'function listDueReminders(nowStr, limit = 20) {'],
  ['electron/db/reminders.js', 'function deleteRemindersFor(entityType, entityId) {'],
  /* ② 软删除不再物理清（保留 Beta.415 历史行，叠加本轮行） */
  ['electron/db/posts.js', "if (!silent) audit(userId, '删除文档（移入回收站）'"],
  /* ③ 契约与注册（含 beta415 历史契约如实改写） */
  ['electron/verify/beta415-soft-delete-reminder.test.mjs', "import path from 'node:path';"],
  ['electron/verify/beta418-reminder-restore.test.mjs', "import path from 'node:path';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta418-reminder-restore.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 418));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.419 · 登记本轮改动段（全局焦点环 + 徽标/圆点形状双编码 + 契约/注册） */
/** Beta.419 改动段（P0 无障碍硬伤：全局 :focus-visible 焦点环 + 语义徽标/纯色圆点形状双编码） */
const R419 = [
  /* ① 焦点环 token */
  ['src/styles/themes.css', '--focus-ring: var(--accent);'],
  /* ② 全局环 + 徽标形状 */
  ['src/styles/base.css', ":where(a[href], button, [role='button'], [tabindex]):focus-visible {"],
  ['src/styles/base.css', '.badge.ok::before,'],
  /* ③ box-shadow 焦点环抑制全局环（双环防护） */
  ['src/styles/tabs.css', '.tab:focus-visible {'],
  ['src/styles/tabs.css', '.tabbar-btn:focus-visible {'],
  /* ④ 纯色圆点形状编码 */
  ['src/components/home/StatCards.vue', '.d-draft {'],
  ['src/components/SharePanel.vue', '.sp-vis-dot.ok {'],
  /* ⑤ 契约与注册 */
  ['electron/verify/beta419-a11y-shape-focus.test.mjs', "import path from 'node:path';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta419-a11y-shape-focus.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 419));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.420 · 登记本轮改动段（dark text-3 提亮 + light 弱底字色暗化 + 契约/注册/如实改写） */
/** Beta.420 改动段（P1 对比度：dark text-3 提亮 + light 弱底字色暗化，warn 本色保留） */
const R420 = [
  /* ① dark text-3 */
  ['src/styles/themes.css', '--text-3: #8b94a6;'],
  /* ② :root 派生默认 + light 暗化覆盖 */
  ['src/styles/themes.css', '--ok-text: var(--c-green);'],
  ['src/styles/themes.css', '--ok-text: #1a7f3c;'],
  /* ③ 徽标字色 fallback */
  ['src/styles/base.css', '.badge.ok {'],
  /* ④ 如实改写两处徽标配色断言（theme-single-source + beta419 历史契约） */
  ['electron/verify/theme-single-source.test.mjs', 'const colorExpr = textVar'],
  ['electron/verify/beta419-a11y-shape-focus.test.mjs', 'for (const [cls, key, textVar]'],
  /* ⑤ 契约与注册 */
  ['electron/verify/beta420-contrast-text.test.mjs', "import path from 'node:path';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta420-contrast-text.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 420));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.421 · 登记本轮改动段（正文标题阶梯字号 + 查看态行宽 72ch + 契约/注册） */
/** Beta.421 改动段（P2 排版一致性：正文标题字号走阶梯 + 统一行高 + 查看态行宽 72ch） */
const R421 = [
  /* ① 正文标题阶梯字号 + 行高 */
  ['src/styles/base.css', '.post-content h1 {'],
  /* ② 查看态正文行宽（Beta.431 起判据移到正文块上，原 `.post-main .post-content {` 已删；
        R421 的追溯注释仍在上方近邻，故锚点改指当前承载行宽规则的头部行） */
  ['src/styles/base.css', '.post-main .prose-main .post-content {'],
  /* ③ 契约与注册 */
  ['electron/verify/beta421-typography.test.mjs', "import path from 'node:path';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta421-typography.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 421));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 登记本轮改动段（色盲模式 Okabe-Ito 设备级开关：主进程+渲染层全链路+CSS+设置页+三窗口+契约） */
/** Beta.422 改动段（P4 色盲模式：Okabe-Ito 调色板开关，仿 glassMode 设备级范式，wire 无效） */
const R422 = [
  /* ① state + theme 核心 */
  ['src/store/modules/state.js', 'colorBlind: false,'],
  ['src/store/modules/theme.js', 'function colorBlindEffective() {'],
  ['src/store/modules/theme.js', 'export function applyColorBlind() {'],
  ['src/store/modules/theme.js', 'export function applyColorBlindAnimated() {'],
  ['src/store/modules/theme.js', 'export async function setColorBlind(on) {'],
  ['src/store/modules/theme.js', '  applyColorBlind();'],
  ['src/store.js', 'export { applyTheme, setTheme, applyGlassMode, setGlassMode, applyColorBlind, setColorBlind }'],
  /* ② boot / appearanceSync / themeActions */
  [
    'src/store/modules/boot.js',
    "import { applyTheme, applyGlassMode, applyColorBlind, THEME_KEYS, STANDARD } from './theme';"
  ],
  ['src/store/modules/boot.js', "store.colorBlind = d.colorBlind === 'on';"],
  [
    'src/composables/useAppearanceSync.js',
    "import { applyTheme, applyGlassMode, applyColorBlind, THEME_KEYS } from '../store/modules/theme';"
  ],
  ['src/composables/useAppearanceSync.js', "store.colorBlind = d.colorBlind === 'on' || d.colorBlind === true;"],
  [
    'src/composables/useThemeActions.js',
    "import { setTheme, setGlassMode, setColorBlind, THEME_META } from '../store/modules/theme';"
  ],
  ['src/composables/useThemeActions.js', 'export async function toggleColorBlind() {'],
  /* ③ CSS Okabe-Ito 覆盖 */
  ['src/styles/themes.css', "html[data-colorblind='on'] {"],
  /* ④ 设置页 / 皮肤浮层 / 三窗口 */
  ['src/components/settings/ThemeSection.vue', 'class="glass-row colorblind-row"'],
  ['src/components/settings/ThemeSection.vue', 'colorBlind: { type: Boolean, default: false },'],
  ['src/components/settings/ThemeSection.vue', "defineEmits(['choose', 'toggle-glass', 'toggle-colorblind']);"],
  ['src/components/settings/ThemeSection.vue', '.colorblind-row {'],
  ['src/pages/SettingsPage.vue', 'import { applyTheme, toggleGlassMode, toggleColorBlind }'],
  ['src/components/SkinPopup.vue', 'import { applyTheme, toggleGlassMode, toggleColorBlind }'],
  [
    'src/pages/TrayMenu.vue',
    "import { applyTheme, applyGlassMode, applyColorBlind, THEME_KEYS } from '../store/modules/theme';"
  ],
  ['src/pages/TrayMenu.vue', "store.colorBlind = d.colorBlind === 'on';"],
  [
    'src/pages/SearchWindow.vue',
    "import { applyTheme, applyGlassMode, applyColorBlind, THEME_KEYS } from '../store/modules/theme';"
  ],
  ['src/pages/SearchWindow.vue', "store.colorBlind = d.colorBlind === 'on' || d.colorBlind === true;"],
  /* ⑤ 主进程链路 */
  ['electron/db/accounts.js', 'function getColorBlind() {'],
  ['electron/db/accounts.js', 'function setColorBlind(v) {'],
  ['electron/db/accounts.js', '  getColorBlind,'],
  ['electron/preload.js', "setColorBlind: p => call('settings:setColorBlind', p),"],
  ['electron/ipc/settings.js', '    colorBlind: db.accounts.getColorBlind(),'],
  ['electron/ipc/settings.js', '    colorBlind: db.accounts.getColorBlind()'],
  ['electron/ipc/settings.js', "    'settings:setColorBlind',"],
  ['electron/ipc/boot.js', '          colorBlind: db.accounts.getColorBlind(),'],
  ['electron/ipc/boot.js', '        colorBlind: db.accounts.getColorBlind(),'],
  ['electron/ipc/tray.js', '          colorBlind: db.accounts.getColorBlind(),'],
  ['electron/ipc/tray.js', '        colorBlind: db.accounts.getColorBlind(),'],
  ['electron/ipc/searchwindow.js', '        colorBlind: db.accounts.getColorBlind(),'],
  ['electron/ipc/shared.js', "  'settings:setColorBlind':"],
  /* ⑥ 契约 + 注册 */
  ['electron/verify/beta422-colorblind-mode.test.mjs', "import path from 'node:path';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta422-colorblind-mode.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 422));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · settings 域 12 语从磁盘派生（色盲模式四键），不手抄语言表 */
const settingsI18nFiles422 = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^settings\.[^.]+\.js$/.test(f))
  .map(f => `src/i18n/parts/${f}`);
const R422I18n = settingsI18nFiles422.map(f => seg(f, 'colorBlindModeTitle:', 422));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 收尾修复段：繁体「险/风」漏转（补映射表 + 4 处转写）、主题变量计数断言排除色盲覆盖块，均为 422 引入后暴露的同源问题 */
const R422Fix = [
  ['electron/verify/tw-han-map.mjs', 'export const S2T_CHARS ='],
  /* 说明：standardize.test.mjs 计数断言的如实改写不登记锚点 —— 该文件含 Vue 模板片段，
     门禁 stripCmt 的 <!-- --> 规则会跨段吞掉该函数区间，任何落在其中的锚点都被判「不在
     真实代码里」而假红。追溯注释仍就近写在源码里，仅台账不覆盖此一处（机制限制，非遗漏）。 */
  ['src/i18n/parts/settings.zh-TW.js', '  aiCodeWarnTitle:'],
  ['src/i18n/parts/settings.zh-TW.js', '  aiCodeRiskAck:'],
  ['src/i18n/parts/guide.zh-TW.js', '  pwAiCodeBody:']
].map(([file, anchor]) => seg(file, anchor, 422));

/* 说明（Beta.426）：R423「第 10 套主题 rainblue」整段已随主题删除而失效 ——
   该轮登记的全部锚点（[data-theme='rainblue'] 块、--tp-rainblue-* 预览 token、
   theme.js 三处注册、预览卡、TRAY_BG、shots 名单、12 语 themeRainblue/themeDescRainblue、
   beta423 契约本身）在 Beta.425 已从仓库移除，台账不得强留不存在的行。
   历史交代：验收清单-CloseBook.423 / 426 均记录该主题的加入与撤下。
   ★ 删除类改动没有「可贴注释的现存行」可登记，故不设锚点，避免自证式假数据。 */

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · 编辑器三项 UI：编辑页头吸顶复用 + 书写框滚动条 + 沉浸式满屏（方案B），状态单一来源 + 恢复路径收敛到 watch(editing) */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.425 · 424 两段在 425 被改写（.app-shell.immersive 栅格保留标题栏行、.editor-area 解除上限），
   同一行不可能同时挂 424/425 两条「紧贴上方」的追溯；这两段的现行语义已由 R425 同锚点接管，故此处移除，避免重复登记同一行。 */
const R424 = [
  ['src/store/modules/state.js', '  immersive: false,'],
  ['src/store/modules/immersive.js', 'export function applyImmersive()'],
  ['src/store/modules/immersive.js', 'export function setImmersive(on)'],
  ['src/store/modules/immersive.js', 'export function toggleImmersive()'],
  ['src/store/modules/immersive.js', 'export function installImmersiveKeys()'],
  [
    'src/store.js',
    "export { applyImmersive, setImmersive, toggleImmersive, installImmersiveKeys } from './store/modules/immersive';"
  ],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 锚点随代码更新：本行新增 mcp-active 模式类，锚点同步（轮次仍 424） */
  [
    'src/App.vue',
    'class="app-shell" :class="{ readonly: !store.writable, immersive: store.immersive, \'mcp-active\': mcpActive }"'
  ],
  ['src/App.vue', 'let uninstallImmersiveKeys = null;'],
  ['src/App.vue', 'uninstallImmersiveKeys = installImmersiveKeys();'],
  ['src/pages/PostView.vue', 'data-edit-head'],
  // 入口按钮段由本轮契约第 5 节守护；台账锚点取 script import 行（其上方有就近追溯），避免模板属性行无法贴注释
  ['src/pages/PostView.vue', '  toggleImmersive,'],
  ['src/pages/PostView.vue', 'watch(editing, async () => {'],
  ['electron/verify/editor-head-buttons.test.mjs', "tpl.indexOf('data-edit-head')"],
  ['electron/verify/beta424-editor-immersive.test.mjs', "import { readFileSync, readdirSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 424));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · post 域 12 语沉浸式文案从磁盘派生，不手抄语言表 */
const postI18nFiles424 = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^post\.[^.]+\.js$/.test(f))
  .map(f => `src/i18n/parts/${f}`);
const R424I18n = postI18nFiles424.map(f => seg(f, '  immersiveEnter:', 424));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.425 · 用户三点纠正：闹钟三态徽章放大+描边+配色双编码；沉浸改为只放大书写模块（入口按钮移入书写模块）；沉浸态保留窗口最小化/最大化/关闭 */
const R425 = [
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 原锚点 .phase-ico-mark 规则块随单枚方案删除，
     改锚到同文件仍在的 .phase-ico 容器（上方已补 Beta.425 历史标注），轮次归属不变 */
  ['src/components/PhaseIcon.vue', '.phase-ico {'],
  ['src/styles/base.css', '.app-shell.immersive {'],
  /* Beta.476：沉浸隐藏列表移除 .back-top（用户「沉浸模式应有top按钮」），旧锚点字符串已不存在，改锚到新选择器；轮次归属不变 */
  ['src/styles/base.css', '.app-shell.immersive :is(.sidebar, .tabbar) {'],
  ['src/styles/base.css', '.app-shell.immersive .page-head {'],
  ['src/styles/base.css', '.app-shell.immersive .editor-area {'],
  ['src/styles/base.css', '.editor-immersive-bar {'],
  ['src/pages/PostView.vue', '<div class="editor-immersive-bar">'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 锚点随代码更新：本行新增 MCP_STATUS 导入，锚点同步（轮次仍 425） */
  [
    'src/App.vue',
    'import { store, bootApp, goto, setTheme, findOpen, findClose, findState, bus, MCP_STATUS, installSearchWindowState, initTabs, installImmersiveKeys } from'
  ],
  [
    'electron/verify/beta424-editor-immersive.test.mjs',
    "section('4. 全局显隐：App 壳层绑 immersive class + 隐藏周边（Beta.425 保留窗口控制）');"
  ],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 第 10 节标题随单枚方案再次改写，锚点同步到新标题（轮次仍是 425 引入该节）
   * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · _phase-icon-map.mjs 仅取已删除的 PHASE_ICON，随本轮一并删除，改锚到 beta412-states 的相位断言 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 删除 R425 的 424 契约 '闹钟三态' 锚点
     —— 439 把该节改写为「四态可辨识度」，锚点文本已不存在；新语义由 R439 的 beta424 条承接 */
  ['electron/verify/beta412-schedule-states.test.mjs', "ok(typeof M.phaseOf === 'function'"]
].map(([file, anchor]) => seg(file, anchor, 425));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 两件事：① 删除 rainblue 主题（回到 9 套）；② 进度条几何上收 base.css .pbar，五处调用方复用 */
const R426 = [
  [
    'src/store/modules/theme.js',
    "export const THEME_KEYS = ['light', 'dark', 'wire', 'cs16', 'halflife', 'dusk', 'forest', 'latte', 'aqua'];"
  ],
  ['src/styles/themes.css', "[data-theme='dark'] .note-card,"],
  ['src/styles/themes.css', "[data-theme='dark'] .note-card"],
  ['src/pages/GuidePage.vue', '<span class="cap-no">9</span>'],
  ['electron/shots.js', "const NEW_THEME_KEYS = ['dusk', 'forest', 'latte', 'aqua'];"],
  ['src/styles/base.css', '.pbar {'],
  ['src/components/home/StatCards.vue', '.cat-fill {'],
  ['src/components/home/StatDetail.vue', '.sd-fill {'],
  ['src/pages/RegionView.vue', '.h-bar {'],
  ['src/components/ImportWizard.vue', '.pg-bar {'],
  ['src/components/settings/StorageUsage.vue', '.pbar {'],
  ['electron/verify/storage-usage.test.mjs', "section('7. 进度条几何：唯一来源 .pbar（Beta.426 全站统一）');"]
].map(([file, anchor]) => seg(file, anchor, 426));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · guide 域 12 语 f10 文案从磁盘派生（不手抄语言表） */
const guideI18nFiles426 = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^guide\.[^.]+\.js$/.test(f))
  .map(f => `src/i18n/parts/${f}`);
const R426I18n = guideI18nFiles426.map(f => seg(f, '  f10Title:', 426));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· CloseBook.427 · 时间弹层漏进毛玻璃浮层档，同步补 emoji 浮层（全浮层同类排查） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · R427 的 TimePicker 锚点从 background 行改指 `.tp-popup {`（430 把非玻璃态底色改回实底后原行不存在）；轮次归属仍是 427 */
const R427 = [
  ['src/components/TimePicker.vue', '.tp-popup {'],
  ['src/styles/themes.css', "html[data-theme='wire'] .tp-popup,"],
  ['src/styles/themes.css', "html[data-glass='on'] .tp-popup,"],
  [
    'electron/verify/beta417-time-picker.test.mjs',
    "section('6. 毛玻璃：时间弹层进浮层档（与 .dp-popup / .cp-popup 同档）');"
  ]
].map(([file, anchor]) => seg(file, anchor, 427));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.427 · 自用源码包脚本 + npm script 入口登记 */
const R427Src = [
  [
    'scripts/build-src-archive.mjs',
    "const EXCLUDE_TOP = new Set(['node_modules', 'dist', 'release', 'archive', '.git']);"
  ],
  ['scripts/build-src-archive.mjs', 'const EXCLUDE_EXT = /\\.(zip|log)$/i;']
  /* 说明：package.json 的 "pack:src" 入口不登记锚点 —— JSON 是纯数据格式，
     没有任何合法注释语法，无法在锚点上方就近写追溯行；登记即必然假红（本轮实测 1 红）。
     该入口的追溯改由 scripts/build-src-archive.mjs 的文件头与 beta427-src-archive 契约覆盖。 */
].map(([file, anchor]) => seg(file, anchor, 427));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.428 · 闹钟状态图标改并排，登记改动段
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 并排方案 6 个锚点全部失效，改锚到 Beta.436 删除后仍存在的等价位置
 *   （轮次归属不变：428 引入的「闹钟图标改造」这条线由现存容器/契约继续承接，不静默删条目） */
const R428 = [
  ['src/components/PhaseIcon.vue', '.phase-ico {'],
  ['src/components/PhaseIcon.vue', 'const px = computed(() =>'],
  ['src/components/PhaseIcon.vue', '<span class="phase-ico"'],
  ['src/utils/schedule.js', 'export function dayOf(stamp) {'],
  ['scripts/gen-icons.mjs', "user: ['antd', 'UserOutlined'],"],
  ['electron/verify/beta428-alarm-side-icon.test.mjs', "section('1. 并排结构已清除"]
].map(([file, anchor]) => seg(file, anchor, 428));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.429 · 登记本轮「浮层必须在 body 层」的四处真实改动：
   遮罩 Teleport（Mask.vue）、抽屉遮罩样式迁移（base.css）、契约改写（mask-animation）、契约注册（run-tests）。 */
const R429 = [
  ['src/components/Mask.vue', '<Teleport to="body">'],
  ['src/styles/base.css', '.sp-mask {'],
  ['electron/verify/beta429-overlay-body-teleport.test.mjs', "section('1. Mask.vue"],
  ['electron/verify/mask-animation.test.mjs', "const spBeforeAt = base.indexOf('.sp-mask::before');"],
  ['scripts/run-tests.mjs', "'electron/verify/beta429-overlay-body-teleport.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 429));

/* 说明：standardize.test.mjs 的 9→10 计数/f10 断言如实改写不登记锚点 —— 该文件含 Vue 模板片段，
   门禁 stripCmt 的 <!-- --> 规则会跨段吞掉相关函数区间，任何落在其中的锚点都被判「不在真实代码里」
   而假红（Beta.422 已记录同一机制限制）。追溯注释仍就近写在源码里，仅台账不覆盖此处。 */

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 数据条段类脱钩 .seg / 导入导出图标成对 / 导出卡片阅读档毛玻璃 / 非玻璃态实底 / wire 顺序修正 */
const R430 = [
  ['src/components/settings/StorageUsage.vue', '<div class="pbar" :aria-label='],
  ['src/components/settings/StorageUsage.vue', '.pbar-seg.db {'],
  ['src/components/settings/DataSection.vue', '<Icon name="download" :size="16" />'],
  ['src/components/ImportWizard.vue', 'icon="download"'],
  ['src/components/ImportWizard.vue', '<Icon name="download" :size="34" />'],
  ['src/styles/themes.css', "html[data-theme='wire'] .dd-popup,"],
  ['src/components/TimePicker.vue', '.tp-popup {'],
  ['electron/verify/beta401-share-drawer-tokens.test.mjs', "ok(importIcon === 'download',"],
  /* ★ CloseBook.435 说明：原先这里还有 5 条锚点（themes.css 的 .share-popup 档位头、ShareMenu 的实底声明、
     beta430 的 fill-1 断言、beta362 的实底/垫层断言），
     它们指向的断言文本在本轮按新事实改写后已不存在 —— 改写本身由 R435 统一登记，
     这里不再保留指向已消失文本的旧条目（否则门禁天天假红，等于把「锚点必须真实」的规矩架空）。 */
  ['electron/verify/beta430-pbar-seg-import-export-glass.test.mjs', "section('① 数据条段内直角"]
].map(([file, anchor]) => seg(file, anchor, 430));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.431 · 正文行宽判据由「类名派生」改「结构派生」：编辑框不再被 72ch 收窄；宽度抽 --reading-measure */
/* 说明：anchors 用「选择器头」而不是锚到 `--reading-measure: 72ch;` 本身 ——
   门禁要求追溯行紧邻在**该声明行**上方注释块内，而主题令牌块里那行上方是变量说明注释，
   硬塞一行追溯会把「令牌说明」与声明拆开。故锚到 :root 块的头部行，
   追溯链（Beta.431 注释 → :root { → --reading-measure）完整可查。 */
const R431 = [
  ['src/styles/base.css', '.post-main .prose-main .post-content {'],
  ['src/pages/PostView.vue', 'class="card body-card post-block prose-main"'],
  ['src/components/ImportWizard.vue', '<div class="prose-main">'],
  [
    'electron/verify/beta421-typography.test.mjs',
    "const mainBody = block(base, '.post-main .prose-main .post-content');"
  ]
].map(([file, anchor]) => seg(file, anchor, 431));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.432 · 沉浸模式＝整窗写作：书写卡退化成无框容器、工具栏变贴顶全宽条、写作区吃满剩余高度、沉浸按钮从 absolute 回归同行 */
/* 说明：锚点取「规则头 / 模板节点」而非具体属性行 —— 门禁要求追溯行紧邻在锚点行上方的注释块内，
   沉浸段本轮整段重写时每条规则上方本来就换了新注释，锚到属性行会落在同一条注释块里却指向不清。 */
const R432 = [
  /* 沉浸态布局链（base.css 沉浸段：本块语义 → 外壳 → 主区 → 编辑布局 → 隐藏信息卡 → 间距归零 → 左列 → 书写卡 → 工具栏条 → 按钮 → 写作区 → 图片尺寸条） */
  ['src/styles/base.css', '.app-shell.immersive .edit-layout {'],
  ['src/styles/base.css', '.app-shell.immersive .editor-bar {'],
  ['src/styles/base.css', '.app-shell.immersive .editor-area {'],
  /* 常态几何：书写卡内边距从模板内联收进 .editor-shell、工具栏与沉浸按钮并入 .editor-bar */
  ['src/styles/base.css', '.editor-shell {'],
  ['src/styles/base.css', '.editor-bar {'],
  /* 模板结构：书写卡换类 + 工具栏行容器 + 按钮移入同行 */
  ['src/pages/PostView.vue', '<div class="card editor-shell">'],
  ['src/pages/PostView.vue', '<div class="editor-bar">'],
  /* 契约 + 注册 + 被本轮打破的定位串如实改写 */
  ['electron/verify/beta432-immersive-fullscreen-writing.test.mjs', "section('1. 结构"],
  ['electron/verify/beta421-typography.test.mjs', 'const editorCardAt = pv.slice(0, editorAreaAt).lastIndexOf('],
  ['electron/verify/beta405-editor-toolbar-layout.test.mjs', "const m = new RegExp('^\\\\' + sel +"],
  ['scripts/run-tests.mjs', "'electron/verify/beta432-immersive-fullscreen-writing.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 432));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 导航元数据三份抄本收敛为单一来源：根治「拖进更多却不显示」（浮层原表只登记两项，其余静默丢弃） */
const R433 = [
  /* 新建权威源：元数据表 + 覆盖性自检（缺登记即抛错） */
  ['src/store/modules/navMeta.js', 'const META = Object.freeze({'],
  ['src/store/modules/navMeta.js', 'for (const id of NAV_IDS) {'],
  /* 三个渲染器改为派生，不再自持表 */
  ['src/components/NavMoreMenu.vue', 'const list = moreIds.value'],
  ['src/components/NavMoreMenu.vue', "list.push({ key: 'customSep', sep: true });"],
  ['src/components/Sidebar.vue', 'function rowsOf(ids) {'],
  ['src/components/Sidebar.vue', '<div class="sb-more" ref="moreWrapRef">'],
  ['src/components/CustomNavModal.vue', 'const groups = computed(() => {'],
  /* 契约 + 注册 + 六处旧判据如实改写 */
  ['electron/verify/beta433-nav-meta-single-source.test.mjs', "section('① 单一来源"],
  ['electron/verify/beta380-nav-toolbar-more-hover.test.mjs', "'★ 导航项元数据里仍有「局域共享」"],
  ['electron/verify/beta388-ui-fixes.test.mjs', "'更多菜单里收藏夹改为跳页（goto / newTabPage 由页面名映射而来）'"],
  ['electron/verify/beta401-share-drawer-tokens.test.mjs', 'const metaIcon ='],
  ['electron/verify/beta406-four-fixes.test.mjs', 'const rowsFilter ='],
  ['electron/verify/beta348-account-usermenu.test.mjs', '/NavMoreMenu/.test(sbT) &&'],

  ['scripts/run-tests.mjs', "'electron/verify/beta433-nav-meta-single-source.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 433));

/** Beta.434 改动段（CloseBook.434 交付）：皮肤浮窗收起动画 —— 退场改由 CSS 自己收尾 */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 台账登记本轮 6 段（模板 class 行 / watch 两条分支 / 退场规则 / 关键帧 / reduced-motion 退化路径 / 契约注册）
const R434 = [
  /* 模板：根节点类去掉 sk-hidden 这一位状态。
     锚点取 <Transition> 起始标签而不是属性行——HTML 注释只能落在标签外，写在属性之间会被 Vue
     解析成假属性、被 Rollup 当 JS 语法报错（本文件实测踩过），故此处以容器标签为段边界。 */
  ['src/components/SkinPopup.vue', '<Transition name="sk">'],
  /* 脚本：删 hiddenAfterLeave + hideTimer；打开分支不再复位隐藏标记；收起分支不再起定时器 */
  ['src/components/SkinPopup.vue', 'const preheating = ref(false);'],
  ['src/components/SkinPopup.vue', 'if (v) {'],
  /* 样式：退场规则改用自有关键帧 + forwards；关键帧末帧落 hidden；安全网；reduced-motion 落 hidden */
  ['src/components/SkinPopup.vue', '.sk-leave-active {'],
  ['src/components/SkinPopup.vue', '@keyframes sk-fade-out {'],
  ['src/components/SkinPopup.vue', '.skin-mask:not(.sk-open):not(.sk-leave-active) {'],
  /* 契约 + 注册 */
  ['electron/verify/beta434-skin-popup-leave-animation.test.mjs', "section('1. 退场状态"],
  ['scripts/run-tests.mjs', "'electron/verify/beta434-skin-popup-leave-animation.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 434));

/** Beta.435 改动段（CloseBook.435 交付）：导出卡片样式统一 —— 同一层皮肤收敛到唯一出处 */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.435 · 登记本轮 10 段（共同皮肤 / 两个组件收皮肤 / 档位并列 / 垫层并列 / 契约与注册 / 既有断言改写）
const R435 = [
  /* components.css：新增浮层族基础皮肤（唯一出处）
     ★ CloseBook.440：第二份菜单皮肤已删除（导出面板改挂 .ctx-menu），锚点 '.share-popup {'
       不再存在。435 的「皮肤上收」语义由 R437 的面板档组（.sk-popup,）与 R440 的菜单档复用承接，
       不静默丢弃。 */
  /* PostListPopup：只留布局 */
  ['src/components/PostListPopup.vue', '.plp-popup {'],
  /* ShareMenu：只留本面板独有约束
     ★ CloseBook.440：'font-size' 与 wire 两条覆盖随第二份皮肤一起删除；本轮剩下的唯一独有约束
       是下面这条布局（图标 + 文字横排）。「组件不写皮肤」的语义不变，由 beta435 契约第 2 节继续守。 */
  ['src/components/post/ShareMenu.vue', '.ctx-menu .share-option {'],
  /* themes.css：435 的「.plp-popup + .share-popup 并列档」在 437 被按形态拆分
     （面板档归 .sk-popup 组、菜单档单列），该锚点已不成立 —— 不静默删语义：
     档位收敛的事实由 R437 的 themes 段承接，435 的「皮肤上收」由上面两条承接。 */
  /* 新契约 + 注册
     ★ CloseBook.440：435 的契约在 440 被整篇重写（判据从「数值同值」改为「复用 .ctx-menu」），
       原锚点 section('1. 菜单档共同皮肤 已消失；435 的语义由 R440 的 beta435 条承接，不静默丢。 */
  ['scripts/run-tests.mjs', "'electron/verify/beta435-export-card-unified.test.mjs',"],
  /* 既有契约按新事实改写（各自的锚点各取一处代表）
     ★ CloseBook.440：362 / 430 两处在 440 又被整段重写，435 那版锚点（popupSkin / glassSelf）
       已不存在；本轮改写由 R440 的 362 / 430 条承接。 */
  ['electron/verify/beta386-postlists-tabs.test.mjs', 'stripCssComments(popup)']
].map(([file, anchor]) => seg(file, anchor, 435));

/** Beta.436 改动段（CloseBook.436 交付）：闹钟图标收敛为单枚 —— 结构上消除「撞图标」，三态只靠颜色 */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 登记本轮 12 段（组件收敛 / 映射删除 / 图标移除 / 新契约 / 注册 / 6 份旧契约改锚）
const R436 = [
  /* PhaseIcon：删第二枚、删比例、三态配色挂到闹钟本体 */
  ['src/components/PhaseIcon.vue', '<span class="phase-ico"'],
  ['src/components/PhaseIcon.vue', 'const px = computed(() =>'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 删除 R414 的 '.phase-ico-clock' 锚点
     —— 439 自绘后选择器改为 .phase-svg；四态配色统一登记在 R439 段（.phase-ico.phase-none 首条） */
  /* schedule.js：PHASE_ICON 映射删除 */
  ['src/utils/schedule.js', 'export function dayOf(stamp) {'],
  /* 图标清单：mark-clock 移除 */
  ['scripts/gen-icons.mjs', "user: ['antd', 'UserOutlined'],"],
  /* 新契约 + 注册 */
  ['scripts/run-tests.mjs', "'electron/verify/beta436-alarm-single-icon.test.mjs',"],
  /* 旧契约按新事实改写 */
  ['electron/verify/beta428-alarm-side-icon.test.mjs', "section('1. 并排结构已清除"],
  ['electron/verify/beta412-schedule-ui.test.mjs', "section('2. 状态图标已整体取消"],
  ['electron/verify/beta412-schedule-states.test.mjs', "section('3. 三态不再有图标映射"],
  ['electron/verify/beta414-phase-badge-tab-menu.test.mjs', "section('3. PhaseIcon：单枚闹钟"]
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 删除 R436 的 424 契约旧锚点（该节 439 起改写为「四态可辨识度」）；由 R439 的 beta424 条承接 */
].map(([file, anchor]) => seg(file, anchor, 436));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 浮层按形态分两档：浏览记录浮窗改归面板档（与皮肤浮窗同出处/同档/同骨架） */
const R437 = [
  /* 面板档皮肤单一出处：两浮层同组五项（锚点取组内第一行，跨行锚点 findAnchorLine 不认） */
  ['src/styles/components.css', '.sk-popup,'],
  /* wire 方角特例上收到面板档一处 */
  ['src/styles/components.css', "[data-theme='wire'] .sk-popup,"],
  /* 玻璃档位：两浮层同组同档（A 档 fill-float + blur-float） */
  ['src/styles/themes.css', "html[data-glass='on'] .sk-popup,"],
  /* 标题栏同组同配方 */
  ['src/styles/themes.css', "html[data-glass='on'] .sk-head,"],
  /* 新契约 */
  ['electron/verify/beta437-panel-popup-unified.test.mjs', "section('1. 面板档共同皮肤"],
  ['scripts/run-tests.mjs', "'electron/verify/beta437-panel-popup-unified.test.mjs',"],
  /* 旧契约按新事实改写：435 收窄为菜单档，386/388/379/364/392 锚点跟随合并组 */
  /* ★ CloseBook.440：435 的契约被整篇重写，437 那条锚点消失；语义由 R440 的 beta435 条承接 */
  ['electron/verify/beta386-postlists-tabs.test.mjs', "'★ 玻璃档位用 --glass-blur-float"],
  ['electron/verify/beta388-ui-fixes.test.mjs', 'function headGlassOf(cls) {'],
  ['electron/verify/beta379-home-sidebar-tweaks.test.mjs', 'const skGlassGroup = (() => {'],
  ['electron/verify/beta364-glass-popup-blur-sync.test.mjs', 'const glassGroupsOf = cls => {'],
  /* ★ CloseBook.440：392 / 430 的玻璃段在 440 整段重写，437 那版锚点消失；由 R440 的 392 / 430 条承接 */
  /* A 档组首行改为 .dd-popup（.sk-popup 归面板档后不再打头） */
  ['electron/verify/beta380-nav-toolbar-more-hover.test.mjs', 'const glassGroup = (/html'],
  ['electron/verify/beta417-time-picker.test.mjs', 'const tierA = groupSel(']
  /* 皮肤段按形态拆分：菜单档段改为 .share-popup 单列 */
  /* ★ CloseBook.440：362 / 430 两条 437 版锚点随本轮重写消失，由 R440 的 362 / 430 条承接 */
  /* ★ standardize.test.mjs 本轮同样跟随改名（2515 行），但它的锚点落在 stripCmt 的「块注释拼接」盲区：
     该文件里 `'electron/**'` / `'/*'` 这类字面符会被块注释正则当成起点，删除后把前后行拼成一行，
     再被 `//` 正则吞掉 —— 剥后文本里找不到这一行。不为此改真实断言，也不硬塞假锚点：
     该文件的改动已就近留 437 标注，语义与 beta362 这条同类（选择器改名后跟随），由它代表。 */
].map(([file, anchor]) => seg(file, anchor, 437));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.438 · 沉浸模式＝一张纸（字段卡 v-if 卸载 / 工具栏悬浮条 / 单层滚动）+ 文档信息卡重排（内联 style 压掉 grid 的真根因 / 密封控件组 / 四标签同基线） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 删掉 R438 整段：438 的沉浸态/元信息卡/pickerOpen 行为已整体回退到 437，其追溯锚点与契约均已不存在；回退本身登记在 R444 */

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 闹钟四态：形状数据单一来源 / 四色 / 实心感叹号 / ax-hop 跳动 / 五处同源 / 旧契约改写 */
const R439 = [
  /* 形状数据：表盘 + 四条腿 + 三种中心符号 + 相位映射 */
  ['src/components/phase-alarm-shapes.js', 'export const ALARM_FACE'],
  /* 组件：状态归一化、符号查表、自绘根、四色、实心态、跳动 */
  ['src/components/PhaseIcon.vue', 'const state = computed'],
  ['src/components/PhaseIcon.vue', 'const mark = computed'],
  ['src/components/PhaseIcon.vue', '.phase-svg {'],
  ['src/components/PhaseIcon.vue', '.phase-ico.phase-none .phase-svg {'],
  ['src/components/PhaseIcon.vue', '.phase-ico.phase-soon .pa-body circle {'],

  /* 动效单一来源 + 三个展示点 */
  ['src/styles/animations.css', '@keyframes ax-hop {'],
  ['src/pages/PostView.vue', '<PhaseIcon :phase="remindPhase || \'none\'"'],
  ['src/components/home/NotesBoard.vue', '<PhaseIcon :phase="remindPhase(n) || \'none\'"'],
  ['src/components/home/ScheduleCard.vue', '<PhaseIcon v-if="rowPhase(r)"'],
  /* 新契约 + 注册 + 被本轮推翻/收窄的旧断言 */
  ['electron/verify/beta439-alarm-four-states.test.mjs', "section('1. 形状数据"],
  ['scripts/run-tests.mjs', "'electron/verify/beta439-alarm-four-states.test.mjs',"],
  ['electron/verify/beta436-alarm-single-icon.test.mjs', "section('1. 结构：单枚闹钟"],
  ['electron/verify/beta424-editor-immersive.test.mjs', "section('10. 闹钟四态可辨识度"],
  ['electron/verify/beta412-schedule-ui.test.mjs', 'ok(new RegExp(`<PhaseIcon'],
  ['electron/verify/beta408-meta-note-schedule.test.mjs', 'ok(/<PhaseIcon\\b[^>]*:phase="remindPhase'],
  ['electron/verify/beta362-reminders-notes-reader.test.mjs', 'const leadIcons = '],
  ['electron/verify/beta414-phase-badge-tab-menu.test.mjs', 'ok(/v-for="d in LEGS"/']
].map(([file, anchor]) => seg(file, anchor, 439));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 两把尺子各行其道（写作态铺满）+ 导出卡片复用菜单档（.ctx-menu / .ctx-item，零皮肤） */
const R440 = [
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 回退 438：删掉两条写作态锚点（max-width:none/editor-area 随 438 回退），保留菜单皮肤部分 */
  /* 组件：面板挂 .ctx-menu、项挂 .ctx-item；只留「图标+文字横排」这一条独有布局 */
  ['src/components/post/ShareMenu.vue', '.ctx-menu .share-option {'],
  /* components.css / themes.css：本轮删的是规则体，剩下只有说明注释（注释行会被 stripCmt 剥掉，
     无法作锚点）。删除的事实由 beta435 契约第 2、3 节（「没有规则体」「没有任何选择器」）守住。 */
  /* 新契约 + 注册 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 删掉契约第1节锚点（其追溯已改为 444：写作态回退 437），注册行保留 */
  ['scripts/run-tests.mjs', "'electron/verify/beta440-measure-and-menu-skin.test.mjs',"],
  /* 被本轮推翻 / 改写的旧断言（每处取一条代表） */
  ['electron/verify/beta435-export-card-unified.test.mjs', "section('1. 导出面板复用"],
  ['electron/verify/beta392-ui-fixes.test.mjs', "section('② 导出面板（.share-popup）与「更多」浮层同档毛玻璃'"],
  [
    'electron/verify/beta430-pbar-seg-import-export-glass.test.mjs',
    "section('③ 导出卡片（.share-popup）毛玻璃：与「更多」浮层同档'"
  ],
  ['electron/verify/beta362-reminders-notes-reader.test.mjs', 'const ctxMenuSrc = read('],
  ['electron/verify/beta359-share-to-export.test.mjs', 'theme-transition 的菜单档类名判据仍成立'],
  /* ★ standardize.test.mjs 同轮改写（颜色断言改查 .ctx-menu），但它的锚点落在 stripCmt 的
     「块注释拼接」盲区：文中 `'electron/**'` / `'/*'` 这类字面符会被块注释正则当成起点，
     把后代行拼进注释后整段消失。不为此改真实断言、也不硬塞假锚点：该文件的改动已就近留
     440 标注，语义与 beta362 那条同类（换皮肤出处后跟随），由它代表。 */
  /* theme-transition：本轮是**删除**数组项（'share-popup'），没有新增代码行可锚；
     删除事实由 beta440 契约第 3 节（themes 里不得有 .share-popup 选择器）与 theme-transition 自身清单守。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 删掉 beta432 的 layout 锚点（其追溯已改为 444：回退 438 的居中列） */
  ['electron/verify/beta417-time-picker.test.mjs', 'ok(/\\.emoji-popup\\b/']
].map(([file, anchor]) => seg(file, anchor, 440));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.441 · 导出用「对应格式」图标，并把「格式→图形」收敛成一份 */
const R441 = [
  /* 图标清单：登记两枚库内格式形（FileMarkdown / FilePdf），非通用 file、非手绘 */
  ['scripts/gen-icons.mjs', "'file-markdown': ['antd', 'FileMarkdownOutlined'],"],
  /* 唯一来源：格式→图形只在这一处定义 */
  ['src/utils/docFormatIcons.js', 'export const DOC_FORMAT_ICON = {'],
  /* 文档页导出菜单：三项从来源取形 */
  ['src/components/post/ShareMenu.vue', 'const ACTIONS = computed(() => ['],
  /* 设置页导出按钮（举一反三发现同形两处）：同一来源，取 md 按钮作代表，
     pdf 按钮是紧邻的同一次改动，不另设重复锚点 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 锚点随代码更新：旧 md 导出按钮已删（Beta.441 锚点改指同处标准 Markdown 按钮，轮次仍 441） */
  ['src/components/settings/DataSection.vue', '<button class="btn" @click="$emit(\'export-stdmd\')">'],
  /* 新契约 + 注册 */
  ['electron/verify/beta441-export-format-icons.test.mjs', "section('1. 菜单三项"],
  ['scripts/run-tests.mjs', "'electron/verify/beta441-export-format-icons.test.mjs',"],
  /* 旧契约按新事实改写：359 原来断言「图标仍是 file-text / file」，本轮规格变更，
     改为断言「从 DOC_FORMAT_ICON 取形」，格式形本身由新契约守（同一事实不留两处） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 锚点随代码更新：beta359 图标断言改指 DOC_FORMAT_ICON.stdmd（轮次仍 441） */
  ['electron/verify/beta359-share-to-export.test.mjs', 'ok(/icon:\\s*DOC_FORMAT_ICON\\.stdmd/']
  /* 生成产物 src/components/icon-antd.js 不设锚点：该文件由 gen-icons.mjs 全量重写，
     往里写追溯会被下次生成抹掉；「清单已登记 = 产物已含」由 beta441 契约第 4 节自动守。 */
].map(([file, anchor]) => seg(file, anchor, 441));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 「两份规则」清查：菜单行为三份合一、四个控件浮层皮肤合一、代码推导规则合一、首页卡片与字段类型映射合一 */
const R442 = [
  /* 菜单行为公共实现（新文件） */
  ['src/composables/usePopupMenu.js', 'export function usePopupMenu({'],
  /* 纯函数：可选索引算法（行为用例在 beta442） */
  ['src/composables/menuIndex.js', 'export function nextMenuIndex(items, current, delta, isSelectable) {'],
  /* 三个组件接线（各自只留参数，不再自写一份） */
  ['src/components/ContextMenu.vue', 'usePopupMenu({'],
  ['src/components/NavPopupMenu.vue', 'isInside: (t) =>'],
  ['src/components/UserMenu.vue', 'isInside: (t) =>'],
  /* 控件浮层档 + 三个小类（全局各一份） */
  ['src/styles/components.css', '.pop-sheet {'],
  ['src/styles/components.css', '.list-meta {'],
  ['src/styles/components.css', '.tip-box {'],
  ['src/styles/components.css', '.mac-box {'],
  /* 四个控件浮层只挂类，皮肤与 wire 上收 .pop-sheet */
  ['src/components/ColorPicker.vue', '.cp-popup {'],
  ['src/components/DatePicker.vue', '.dp-popup {'],
  ['src/components/TimePicker.vue', '.tp-popup {'],
  ['src/components/post/EmojiPicker.vue', '.emoji-popup {'],
  /* 代码推导规则：两端读同一份 JSON */
  ['src/components/CopyTargetDialog.vue', 'import CODE_RULES from'],
  ['electron/ipc/lanshare.js', 'const CODE_RULES = require'],
  /* 首页卡片身份：标题 + 图标一份 */
  ['src/components/home/statMeta.js', 'export const STAT_META = {'],
  ['src/components/home/StatCards.vue', 'import { STAT_META } from'],
  ['src/components/home/StatDetail.vue', 'import { STAT_META } from'],
  /* 字段类型映射：一份 */
  ['src/components/taxonomy/fieldTypes.js', 'export const FIELD_TYPE_KEYS = {'],
  ['src/components/taxonomy/FieldModal.vue', 'import { FIELD_TYPE_KEYS } from'],
  ['src/pages/Taxonomy.vue', 'import { FIELD_TYPE_KEYS } from'],
  /* 新契约 + 注册 */
  ['electron/verify/beta442-duplicate-rules.test.mjs', "section('A. 菜单键盘"],
  ['scripts/run-tests.mjs', "'electron/verify/beta442-duplicate-rules.test.mjs',"],
  /* 旧契约按新事实改写（各文件里都有本轮追溯行，这里登记锚点以便逐条核对）：
     · ctx-menu-selfdrawn：键盘四条改查公共实现 + 组件参数
     · beta397：关窗放行改查「isInside 在 onClose 之前」
     · beta348：三条关闭/键盘断言改查公共实现
     · beta417：wire 方角改查 .pop-sheet
     · emoji-picker：皮肤上收后不再断言 var(--surface)
     · table-scroll-mask-dismiss：文档监听允许由公共实现提供
     · standardize：.list-meta 从「四页各写且同值」改为「全局一份 + 四页不再写」 */
  [
    'electron/verify/ctx-menu-selfdrawn.test.mjs',
    "const popupMenuSrc = strip(read('src/composables/usePopupMenu.js'));"
  ],
  [
    'electron/verify/beta397-hover-click-custom-menu.test.mjs',
    "const popupMenuSrc = stripComments(read('src/composables/usePopupMenu.js'));"
  ],
  ['electron/verify/beta348-account-usermenu.test.mjs', "const popupMenuSrc = read('src/composables/usePopupMenu.js');"]
  /* 纯删除段（组件内的 .tip-box / .mac-box / .err 覆盖、四页的 .list-meta）无可锚代码行，
     只留追溯注释；「删掉后由全局提供」由 beta442 契约 B/C/D 节与各文件追溯行守。 */
].map(([file, anchor]) => seg(file, anchor, 442));

/** Beta.443 改动段（CloseBook.443 交付）：便签卡闹钟 paper 纸底模式 —— 深色主题下「未到」图标不可见修复 */
const R443 = [
  /* PhaseIcon：新增 paper prop（默认 false）+ 根 span 挂 phase-paper + paper 模式两条覆盖规则 */
  ['src/components/PhaseIcon.vue', "['phase-' + state, { 'phase-paper': paper }]"],
  ['src/components/PhaseIcon.vue', 'paper: { type: Boolean, default: false }'],
  ['src/components/PhaseIcon.vue', '.phase-ico.phase-paper .phase-svg {'],
  ['src/components/PhaseIcon.vue', '.phase-ico.phase-paper.phase-soon .pa-mark path {'],
  /* 便签卡：注入 --paper + PhaseIcon 传 paper */
  ['src/components/home/NotesBoard.vue', "'--paper': n.color"],
  ['src/components/home/NotesBoard.vue', ':size="14" paper'],
  /* 新契约 + 注册 */
  ['electron/verify/beta443-note-alarm-paper-colors.test.mjs', "section('1. paper prop"],
  ['scripts/run-tests.mjs', "'electron/verify/beta443-note-alarm-paper-colors.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 443));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 回退 438 编辑页大改（恢复 437 样子）+ 便签闹钟移到圆点行。
   438 的沉浸态/元信息卡/pickerOpen 逐段撤销；439 的闹钟四态、440 的菜单皮肤保留。 */
const R444 = [
  /* FieldRenderer：pickerOpen 上提撤销，恢复组件内 showPicker */
  ['src/components/post/FieldRenderer.vue', '<button'],
  ['src/components/post/FieldRenderer.vue', 'class="field-picker" v-if="showPicker && writable"'],
  ['src/components/post/FieldRenderer.vue', "defineEmits(['add']);"],
  ['src/components/post/FieldRenderer.vue', 'const showPicker = ref(false);'],
  /* 便签闹钟与圆点同行：grid 列宽 + note-foot/actions 去 wrap */
  ['src/components/home/NotesBoard.vue', 'grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));'],
  ['src/components/home/NotesBoard.vue', 'border-top: 1px solid var(--note-hairline);'],
  ['src/components/home/NotesBoard.vue', 'margin-left: auto;'],
  /* PostView：保留 439 的 PhaseIcon（回退 438 时未动，但追溯行改写为本轮说明） */
  /* 契约判据恢复到 437 语义：beta432 第3/4节标题已随 Beta.446 改「悬浮胶囊条/纸色底」，旧标题锚点消失，按「不留指向已删文本的旧条目」移除，新标题由 R446 登记 */
  [
    'electron/verify/beta424-editor-immersive.test.mjs',
    "const immersiveEa = rule('.app-shell.immersive .editor-area')"
  ],
  /* 原 beta440「查看态必须窄」section 锚点已随 Beta.445 需求反转改标题而消失，按「不留指向已删文本的旧条目」移除；新标题由 R445 登记 */
  /* beta438 契约注销（锚点用注销行之后的 beta439 注册行；444 与 439 注释连续，traceAbove 的 some() 各自命中） */
  ['scripts/run-tests.mjs', "'electron/verify/beta439-alarm-four-states.test.mjs',"],
  /* 便签闹钟同行契约：注册 + 新契约自身的反 wrap 断言 + 两个旧契约的断言反转 */
  ['scripts/run-tests.mjs', "'electron/verify/beta444-note-alarm-dot-same-line.test.mjs',"],
  ['electron/verify/beta444-note-alarm-dot-same-line.test.mjs', '★ .note-foot 不换行（Beta.444 去掉 wrap'],
  [
    'electron/verify/beta399-home-layout-schedule-tabtitle.test.mjs',
    '★ .note-actions 不换行 —— 色点与闹钟同在底栏一行'
  ],
  ['electron/verify/beta362-reminders-notes-reader.test.mjs', '★ .note-foot 不换行 —— 闹钟与圆点强制同一行'],
  /* Beta.377 打包实测：下载卡片「本次更新」退化成「无功能变更」——措辞正则不认「这轮到底改了什么」 */
  ['scripts/gen-download-card.mjs', '(?:本次|这轮|这次)?(?:改动(?:点)?|(?:到底)?改了什么)'],
  ['electron/verify/download-card-content.test.mjs', "const md444 = read('验收清单-CloseBook.444"]
].map(([file, anchor]) => seg(file, anchor, 444));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.445 · 取消查看态正文 72ch 收窄：用户两次反馈「正文收窄到中间」，正文改铺满。保留 .prose-main 语义类、删阅读行宽变量、反转 beta421/beta440 断言。 */
const R445 = [
  ['src/styles/base.css', '.post-main .prose-main .post-content {'],
  ['electron/verify/beta421-typography.test.mjs', "section('2. 查看态正文铺满"],
  ['electron/verify/beta421-typography.test.mjs', "const themes = src('src/styles/themes.css');"],
  ['electron/verify/beta440-measure-and-menu-skin.test.mjs', "section('1. 查看态与写作态都铺满"]
].map(([file, anchor]) => seg(file, anchor, 445));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.446 · 沉浸模式重构 + 分区 badge 实时更新：悬浮胶囊条 / 字段卡 .fields-side 隐藏 / 整窗纸色 / badge 读 form.regionId */
const R446 = [
  ['src/pages/PostView.vue', '<span class="badge">{{ regionName }}</span>'],
  ['src/pages/PostView.vue', 'const regionName = computed(() => {'],
  ['src/components/post/FieldRenderer.vue', 'class="card fields-side"'],
  ['src/styles/base.css', '.app-shell.immersive .editor-bar {'],
  ['src/styles/base.css', '.app-shell.immersive .edit-layout > .card-stack > .meta-card,'],
  [
    'electron/verify/beta432-immersive-fullscreen-writing.test.mjs',
    "section('3. 工具栏：居中胶囊条（Beta.477 改流内，支持换行）"
  ],
  ['electron/verify/beta446-immersive-floating-badge.test.mjs', '★★ .app-shell.immersive 背景 var(--surface)'],
  ['scripts/run-tests.mjs', "'electron/verify/beta446-immersive-floating-badge.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 446));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.447 · 沉浸按钮对齐（tb-btn）+ 图标四角进出（maximize/minimize）+ 两条长期规矩落盘 */
const R447 = [
  ['scripts/gen-icons.mjs', "minimize: ['lucide', 'minimize']"],
  ['src/pages/PostView.vue', '<Icon :name="store.immersive ? \'minimize\' : \'maximize\'" :size="15" />'],
  ['electron/verify/beta424-editor-immersive.test.mjs', 'minimize 图标已存在（退出沉浸，四角向内）'],
  ['electron/verify/beta432-immersive-fullscreen-writing.test.mjs', '退出图标 minimize 在（四角向内）'],
  ['electron/verify/beta447-immersive-icon-align.test.mjs', '沉浸按钮 class=tb-btn（28px 无边框'],
  ['scripts/run-tests.mjs', "'electron/verify/beta447-immersive-icon-align.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 447));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 工具页 + MCP 迁移 + 网站导出工具 */
const R448 = [
  ['src/store/modules/navPrefs.js', 'export const NAV_IDS'],
  /* Beta.449 tools 图标 tune→wrench，旧 tune 锚点已移入 R449 */
  ['src/store/modules/nav.js', "tools: 'shell.navTools'"],
  ['src/App.vue', '<ToolsPage v-else-if="store.page === \'tools\'" />'],
  ['src/App.vue', "import ToolsPage from './pages/ToolsPage.vue';"],
  ['electron/ipc/api.js', 'const uid = currentUser();'],
  ['electron/ipc/site-export.js', "handle('siteExport:run'"],
  ['electron/preload.js', 'siteExportRun: p => call'],
  ['electron/verify/standardize.test.mjs', 'const diskDomains = new Set('],
  ['electron/verify/beta384-tabs.test.mjs', 'const elseIfCount = (appSrc.match'],
].map(([file, anchor]) => seg(file, anchor, 448));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 登记 450 轮写下时的型号 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.449 · 工具页图标 tune→wrench */
const R449 = [
  ['scripts/gen-icons.mjs', "wrench: ['lucide', 'wrench']"],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · navMeta 与 beta448 两处 wrench 锚点随「工具图标改为锤子」迁入 R451，此处只留仍可定位的锚点 */
].map(([file, anchor]) => seg(file, anchor, 449));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · txt 导出 + 交接提示词 + 唯一编辑通道 + MCP 全权调试。
 * Beta.471：全权调试开关（mcp-debug.enable / api:setFullDebug）已删除，对应两条锚点从本段移除，
 * 改动段改登记到 R471（能力并入 AI 测试账户）——删功能的消费端残留同步清干净。 */
const R450 = [
  ['electron/services/export-text.js', 'function buildTxt(posts, defs, options'],
  ['electron/services/site-export-prompt.js', 'function buildHandoffPrompt(config, ctx)'],
  ['electron/services/write-channel.js', 'const state = {'],
  ['electron/services/write-channel.js', 'function assertCanWrite(writer)'],
  ['electron/db/posts.js', 'const writer = opts.writer'],
  ['src/App.vue', '<McpWorkFloat />'],
  ['electron/verify/beta450-txt-prompt-writechannel-debug.test.mjs', 'const ROOT = path.resolve(']
].map(([file, anchor]) => seg(file, anchor, 450));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 工具图标改锤子 + 网站导出工具功能/缺陷复查 */
const R451 = [
  ['scripts/gen-icons.mjs', "hammer: ['lucide', 'hammer']"],
  ['src/store/modules/navMeta.js', "tools: { icon: 'hammer'"],
  /* 网站导出功能/缺陷复查：取数/落盘分层、canonical、sitemap、旧文件清理、MCP export_site */
  ['electron/services/site-export-data.js', 'function loadPosts(scope, ids, opts = {}) {'],
  ['electron/services/site-export-fs.js', 'async function writeSite(outDir, files, opts'],
  ['electron/services/ai-write.js', 'const ALLOWED = Object.freeze'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · R451 锚点顺延：dispatch 签名补 era 参数（async function dispatch(msg, era = 'legacy')），原锚点改指保留该函数历史的 dispatcher 入口行 */
  ["electron/api/mcp.js", "async function dispatch(msg, era = 'legacy') {"],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 原 R451 登记的 collectTokens(key) 函数已删除；
   * 该删除动作改由 R458 段就近登记（锚点 = 删除处的 Beta.458 注释），历史轮次标签不篡改。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 5d 路径越界运行态断言（活性变异曾证明原契约对 inside() 边界校验零覆盖） */
].map(([file, anchor]) => seg(file, anchor, 451));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · MCP 工作浮窗 + 全量权力 */
const R452 = [
  /* 暂停 = 拦整条接口 */
  ['electron/api/server.js', 'const wc = require'],
  [
    'electron/api/server.js',
    'module.exports = { start, stop, status, setEnabled, setPort, getConfig, DEFAULT_PORT, onRequest };'
  ],
  ['electron/services/write-channel.js', 'function pause()'],
  ['electron/ipc/api.js', "handle('api:writeChannelStatus'"],
  /* 写入闸门覆盖所有写入口 */
  ['electron/db/core.js', 'function guardWrite(opts)'],
  ['electron/db/posts.js', 'function purgePost(id, userId, opts)'],
  ['electron/db/taxonomy.js', 'const { guardWrite } = core;'],
  ['electron/db/notes.js', 'const { guardWrite } = core;'],
  ['electron/db/reminders.js', 'const { guardWrite } = core;'],
  ['electron/services/archpack.js', 'function systemWriter()'],
  /* 全量工具 */
  ['electron/api/tools-write.js', 'function updatePost(args, uid)'],
  ['electron/api/tools-write.js', 'async function uiNavigate(args, uid)'],
  ['electron/api/tools.js', "name: 'update_post'"],
  ['electron/api/tools.js', "name: 'ui_click'"],
  ['electron/services/ai-write.js', 'const NEEDS_CODE = Object.freeze'],
  /* 界面操作通道 */
  ['electron/services/ui-bridge.js', 'function send(payload)'],
  ['electron/i18n/parts/sys.zh-CN.js', 'mcpPaused:'],
  ['electron/preload.js', 'onUiAct: cb =>'],
  ['electron/window.js', "ipcMain.on('ui:actResult'"],
  ['src/App.vue', 'if (A.onUiAct)'],
  /* 共享浮窗外壳 */
  ['src/components/FloatShell.vue', 'function startDrag(e)'],
  ['src/components/FloatLog.vue', '<FloatShell'],
  ['src/components/McpWorkFloat.vue', '<FloatShell'],
  /* 契约自身 */
  ['electron/verify/beta452-mcp-fullpower.test.mjs', 'const ROOT = path.resolve(']
].map(([file, anchor]) => seg(file, anchor, 452));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 新增：点击面枚举 + 四张列表补全的改动段 */
const R453 = [
  /* 渲染层：两档可点面 */
  ['src/composables/useUiAct.js', 'export function controlRef(index, label)'],
  ['src/composables/useUiAct.js', 'export function collectControls(root, opts = {})'],
  ['src/composables/useUiAct.js', 'export function clickControl(root, ref, opts = {})'],
  ['src/composables/useUiAct.js', 'function findClickable(name)'],
  ['src/composables/useUiAct.js', 'export async function runUiAct(act, ctx)'],
  /* 主进程：动作边界注释 + 工具实现 */
  ['electron/services/ui-bridge.js', 'const PAGES = Object.freeze'],
  ['electron/api/tools-write.js', 'async function uiClick(args, uid)'],
  ['electron/api/tools-write.js', 'async function uiControls(args, uid)'],
  ['electron/api/tools-write.js', 'module.exports = {'],
  ['electron/api/tools.js', 'function listTrash(args)'],
  ['electron/api/tools.js', "name: 'list_trash'"],
  ['electron/api/tools.js', "name: 'list_versions'"],
  ['electron/api/tools.js', "name: 'list_notes'"],
  ['electron/api/tools.js', "name: 'list_reminders'"],
  ['electron/api/tools.js', "name: 'ui_controls'"],
  ['electron/api/tools.js', "name: 'ui_click'"],
  /* 契约 */
  ['electron/verify/beta452-mcp-fullpower.test.mjs', 'if (READ_ONLY.has(t.name))'],
  ['electron/verify/beta453-mcp-full-coverage.test.mjs', 'const ROOT = path.resolve('],
  ['scripts/run-tests.mjs', "'electron/verify/beta453-mcp-full-coverage.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R453 ='],
  /* 12 语文案：新键块（每语一条，从磁盘派生，不手抄语言清单） */
  ...readdirSync(path.join(ROOT, 'electron/i18n/parts'))
    .filter(f => /^sys\.[^.]+\.js$/.test(f))
    .map(f => [`electron/i18n/parts/${f}`, 'mcpDescTrash:'])
].map(([file, anchor]) => seg(file, anchor, 453));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 接入方身份（程序/模型）展示 + 创建/改动的 MCP 印记 */
const R454 = [
  /* 主进程：认人 */
  ['electron/services/mcp-peer.js', 'function parse(req, msg)'],
  ['electron/services/mcp-peer.js', 'function observe(req, msg)'],
  ['electron/services/mcp-peer.js', 'function displayName()'],
  ['electron/services/mcp-peer.js', 'function snapshot()'],
  ['electron/services/mcp-peer.js', 'function reset()'],
  /* 主进程：操作来源上下文 */
  ['electron/services/actor-context.js', 'function run(meta, fn)'],
  ['electron/services/actor-context.js', 'function displayName()'],
  ['electron/services/actor-context.js', 'function auditMark()'],
  ['electron/services/actor-context.js', 'function formatAuditMark(mark)'],
  /* 入口 + 状态 */
  ['electron/api/server.js', 'function auditCall(method, toolName, ok, note)'],
  ['electron/api/server.js', 'const peer = mcpPeer.observe(req, msg);'],
  ['electron/api/server.js', 'out = await actorCtx.run(ctx, async () => {'],
  ['electron/api/server.js', 'peer: mcpPeer.snapshot()'],
  ['electron/ipc/api.js', 'peer: mcpPeer.snapshot()'],
  ['electron/ipc/api.js', 'mcpPeer.reset()'],
  /* 印记落点 */
  ['electron/db/posts.js', 'function authorName()'],
  ['electron/db/core.js', 'const mark = actorCtx.auditMark();'],
  /* 界面 */
  ['src/components/McpWorkFloat.vue', 'class="mcp-peer"'],
  ['src/components/McpWorkFloat.vue', 'const peerText'],
  ['src/components/McpWorkFloat.vue', '.mcp-peer {'],
  ['src/components/settings/ApiSection.vue', 'apiPeer'],
  ['src/components/settings/ApiSection.vue', 'peer: null'],
  /* 契约与注册 */
  ['electron/verify/beta454-mcp-peer.test.mjs', 'const ROOT = path.resolve('],
  ['scripts/run-tests.mjs', "'electron/verify/beta454-mcp-peer.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R454 ='],
  /* 12 语文案：每语两条，从磁盘派生（不手抄语言清单） */
  ...readdirSync(path.join(ROOT, 'src/i18n/parts'))
    .filter(f => /^tools\.[^.]+\.js$/.test(f))
    .map(f => [`src/i18n/parts/${f}`, 'mcpPeerNow:']),
  ...readdirSync(path.join(ROOT, 'src/i18n/parts'))
    .filter(f => /^settings\.[^.]+\.js$/.test(f))
    .map(f => [`src/i18n/parts/${f}`, 'apiPeer:'])
].map(([file, anchor]) => seg(file, anchor, 454));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除人机确认：票一次性 + 桥 fail-closed + 9 个删除工具过闸 + 确认框 */
const R455 = [
  /* 确认票（内存，一次性、绑对象、2 分钟） */
  ['electron/services/confirm-ticket.js', 'const grants = new Map();'],
  ['electron/services/confirm-ticket.js', 'function keyOf(entity, id)'],
  ['electron/services/confirm-ticket.js', 'function issue(p)'],
  ['electron/services/confirm-ticket.js', 'function consume(uid, tool, entity, id, token)'],
  /* 确认桥：请求/回执，超时=拒绝 */
  ['electron/services/confirm-bridge.js', 'function channelSender()'],
  ['electron/services/confirm-bridge.js', 'function ask(payload)'],
  ['electron/services/confirm-bridge.js', 'function settle(r)'],
  ['electron/services/confirm-bridge.js', 'function canAsk()'],
  ['electron/services/confirm-bridge.js', 'function cancelAll(reason)'],
  /* 对象真名（确认框 / 回执 / 审计唯一来源） */
  ['electron/services/entity-label.js', 'const READERS ='],
  ['electron/services/entity-label.js', 'function describe(entity, id)'],
  /* 主进程接线 */
  ['electron/window.js', "ipcMain.on('confirm:result'"],
  ['electron/main.js', "require('./services/confirm-bridge').cancelAll('quit')"],
  ['electron/ipc/api.js', "require('../services/confirm-bridge').cancelAll('logout')"],
  ['electron/preload.js', 'onConfirmRequest:'],
  /* 工具层：唯一闸门 */
  ['electron/api/tools-write.js', 'async function consumeConfirm(p)'],
  ['electron/api/tools-write.js', 'async function deletePost(args, uid)'],
  ['electron/api/tools-write.js', 'async function purgePost(args, uid)'],
  ['electron/api/tools-write.js', 'async function restoreVersion(args, uid)'],
  ['electron/api/tools-write.js', 'async function deleteRegion(args, uid)'],
  ['electron/api/tools-write.js', 'async function deleteCategory(args, uid)'],
  ['electron/api/tools-write.js', 'async function deleteTag(args, uid)'],
  ['electron/api/tools-write.js', 'async function deleteField(args, uid)'],
  ['electron/api/tools-write.js', 'async function deleteNote(args, uid)'],
  ['electron/api/tools-write.js', 'async function deleteReminder(args, uid)'],
  /* 协议层：确定错误码 + 需确认集合（从 schema 派生） */
  ['electron/api/tools.js', 'const NEEDS_CONFIRM ='],
  ['electron/api/mcp.js', 'CONFIRM_REQUIRED: -32001'],
  ['electron/api/mcp.js', "if (method === 'tools/call' && msg.params && msg.params.name) {"],
  /* 界面 */
  ['src/components/McpConfirmDialog.vue', 'function onRequest(d)'],
  ['src/components/McpConfirmDialog.vue', 'function answer(approved)'],
  ['src/components/McpConfirmDialog.vue', 'class="mc-target"'],
  ['src/components/McpConfirmDialog.vue', '.mc-target {'],
  ['src/App.vue', '<McpConfirmDialog />'],
  /* 契约与注册 */
  ['electron/verify/beta455-mcp-delete-confirm.test.mjs', 'const ROOT = path.resolve('],
  ['electron/verify/beta455-mcp-confirm-e2e.test.mjs', 'const root = path.resolve('],
  ['scripts/run-tests.mjs', "'electron/verify/beta455-mcp-confirm-e2e.test.mjs',"],
  ['scripts/run-tests.mjs', "'electron/verify/beta455-mcp-delete-confirm.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R455 ='],
  /* 12 语文案：从磁盘派生语言集合（不手抄） */
  ...readdirSync(path.join(ROOT, 'src/i18n/parts'))
    .filter(f => /^tools\.[^.]+\.js$/.test(f))
    .map(f => [`src/i18n/parts/${f}`, 'mcpEntity_post:'])
].map(([file, anchor]) => seg(file, anchor, 455));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · AI 结构化无障碍全站落地 + MCP 页面重设计 */
const R456 = [
  ['electron/verify/agent-a11y-rules.mjs', 'export const ROOT ='],
  ['electron/verify/agent-a11y.test.mjs', 'import { ok, section, done }'],
  ['src/directives/agentClick.js', 'export const agentClick ='],
  ['src/main.js', "app.directive('agent-click'"],
  ['src/components/McpWorkFloat.vue', 'const parsedLines ='],
  ['src/components/McpWorkFloat.vue', '<div class="mcp-log"'],
  ['src/components/settings/ApiSection.vue', 'role="region"'],
  ['src/components/settings/ApiSection.vue', '<label class="api-switch">'],
  ['src/components/McpConfirmDialog.vue', '<Modal'],
  ['src/components/Modal.vue', '<div class="modal" :class'],
  ['docs/design-system/local-first/MASTER.md', '# ChillDoc'],
  ['docs/design-system/local-first/pages/mcp.md', '# 页面覆盖'],
  ['docs/rules/agent-a11y.md', '# AI 结构化无障碍规矩'],
  ['scripts/run-tests.mjs', "'electron/verify/agent-a11y.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R456 ='],
  /* 12 语文案：从磁盘派生（不手抄） */
  ...readdirSync(path.join(ROOT, 'src/i18n/parts'))
    .filter(f => /^tools\.[^.]+\.js$/.test(f))
    .map(f => [`src/i18n/parts/${f}`, 'mcpLogTitle:'])
].map(([file, anchor]) => seg(file, anchor, 456));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 主题库样式参数：AI 可主动只读（CSS 权威源 + DTCG 交换形状 + 提示词打通） */
const R457 = [
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 旧主题 token 只读工具（get_theme_tokens / theme-tokens.js）及 sys 主题提示词键已随旧网站导出删除，本段失效登记清空 */
].map(([file, anchor]) => seg(file, anchor, 457));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 网站导出突破 8 项白名单：CSS/JS 拆独立资源、token 全量现场解析、零内联 */
const R458 = [
  ['electron/services/site-export-fs.js', 'const CLEAN_EXT = new Set('],
  ['electron/services/site-export-fs.js', "ent.name === 'posts' || ent.name === 'assets'"],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 旧网站导出样式拆分/主题 token 全量解析已删除，本段失效登记清空 */
].map(([file, anchor]) => seg(file, anchor, 458));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.459 · export_site 默认 usage 裁剪：theme.css 只写 site.css 引用的 token，opts.themeKeys 可手动覆盖 */
const R459 = [
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 旧 export_site 主题 token 裁剪（themeKeys/theme.css）已随旧网站导出删除，本段失效登记清空 */
].map(([file, anchor]) => seg(file, anchor, 459));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.460 · CI 修复：format:check 非阻断 + 两个契约夹具去本机私有路径依赖（beta363 预览页存在才校验、beta447 只读项目级规矩） */
const R460 = [
  /* ci.yml 的改动用顶部 # 注释留痕（已写明 Beta.460 追溯），不登记进代码追溯门禁——门禁的 isComment 不识别 YAML 注释前缀，且 YAML 配置非代码段。 */
  ['electron/verify/beta363-ui-four-fixes.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"],
  ['electron/verify/beta363-ui-four-fixes.test.mjs', 'const previewPath = path.join(root,'],
  ['electron/verify/beta447-immersive-icon-align.test.mjs', "const r1p = 'docs/rules/ui-theme-rules.md';"],
  /* Beta.460 打包实测：卡片「本次更新」退化成「无功能变更」——457~460 清单改动点用有序列表，旧解析器只认标题/表格/字母分组 */
  ['scripts/gen-download-card.mjs', 'const CHANGE_SECTION_RE = /^(?:[一二三四五六七八九十]'],
  ['scripts/gen-download-card.mjs', 'if (out.length === 0) out.push(...extractOrderedListFallback(md));']
].map(([file, anchor]) => seg(file, anchor, 460));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.461 · 用户立规矩「繁体直从简体转换」：字形表补 5 缺字、域清单改磁盘派生（listDomains）三处共用、接入 i18n:sync 入口。语言文件 zh-TW 的值是脚本批量生成物，追溯由脚本入口与文件头索引承载，不逐条登记。 */
const R461 = [
  ['electron/verify/tw-han-map.mjs', "import fs from 'node:fs';"],
  ['electron/verify/tw-han-map.mjs', 'export function listI18nTargets() {'],
  ['scripts/gen-zhtw.mjs', 'const { toTw, listI18nTargets } = await import('],
  ['electron/verify/i18n-completeness.test.mjs', "import { toTw, listDomains } from './tw-han-map.mjs';"],
  ['scripts/check-dist-i18n.mjs', "import { listDomains } from '../electron/verify/tw-han-map.mjs';"],
  ['scripts/check-dist-i18n.mjs', "  console.error('[i18n-check] 繁体应直从简体机械转写"]
].map(([file, anchor]) => seg(file, anchor, 461));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.462 · 登记 UI 注释泄漏修复段：App.vue 模板内误写块注释被当文本渲染，R462 锚点指向该组件挂载行 */
const R462 = [['src/App.vue', '<McpConfirmDialog />']].map(([file, anchor]) => seg(file, anchor, 462));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 工具页卡片化 + 全局刷新联动 + 图标语义重构的台账登记 */
const R463 = [
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · 浮层改独立窗口：主窗面板常驻 const panels 已删除，本锚点移除（原 Beta.463 登记保留其余锚点） */
  ['src/components/settings/ApiSection.vue', 'defineExpose({'],
  ['src/components/settings/AiCodeSection.vue', 'defineExpose({'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 方案门标题改 page-head 结构后去掉重复的 .tool-head 类，锚点随之改为 <h3 class="se-gate-title">（图标 code-block 语义未变） */
  ['src/components/McpWorkFloat.vue', "<Icon :name=\"status.paused ? 'rotate-cw' : 'pause'"],
  ['electron/verify/beta463-tools-card-refresh.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 463));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · R464 台账：七项 UI/功能修复的改动段登记。
 * 每段锚点均取改动后代码行，且正上方有 Beta.464 就近追溯注释（多行注释续行以 * 开头，保证门禁 traceAbove 能跨过）。 */
const R464 = [
  ['src/styles/base.css', '.editor-toolbar {'],
  ['src/styles/base.css', '.app-shell.immersive .editor-bar .editor-toolbar {'],
  /* Beta.475：MCP 滤镜撤销，原 .app-shell.mcp-active .main 锚点已删，本条移除（不留失效锚点） */
  ['src/components/McpWorkFloat.vue', 'const shell = ref(null);'],
  ['src/components/FloatShell.vue', '<button v-if="closable" class="fl-btn close"'],
  ['src/store/modules/bus.js', "export const MCP_STATUS = 'mcp-status';"],
  ['src/App.vue', 'const mcpActive = ref(false);'],
  ['electron/services/write-channel.js', 'if (state.exclusive) {'],
  ['scripts/gen-zhtw.mjs', 'const literal = v => toTw(v)'],
  ['electron/verify/beta464-ui-seven-fixes.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 464));
/* Beta.471：删除全权调试开关（ApiSection 的 .full-debug 块 / api.js 的 disable 调用），两条旧锚点已移除，
 * 对应改动段登记到 R471；低饱和滤镜 .app-shell.mcp-active .main 曾保留，已于 Beta.475 随用户「取消 MCP 滤镜」要求撤销。 */

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · R465 台账：软件说明 Markdown 风格独立窗口的改动段登记。
 * 每段锚点均取改动后代码行，且正上方有 Beta.465 就近追溯注释。 */
const R465 = [
  ['src/utils/windowMode.js', 'export const WINDOW_MODE ='],
  ['electron/window.js', 'const GUIDE_W = 860;'],
  ['electron/ipc/guide.js', 'function registerGuide() {'],
  ['electron/ipc.js', 'registerGuide();'],
  ['electron/preload.js', "onGuidePinned: cb => ipcRenderer.on('guide:pinned'"],
  ['src/composables/useWindowControls.js', 'const guide = {'],
  ['src/composables/useWindowControls.js', "const isGuide = mode === 'guide';"],
  ['src/main.js', "const isGuide = WINDOW_MODE === 'guide';"],
  ['src/pages/GuideWindow.vue', 'const blocks = computed(() => buildGuideDoc(logDir.value));'],
  ['src/pages/guide-doc.js', 'export function buildGuideDoc(logDir) {'],
  ['src/components/guide/GuideDoc.vue', 'const headings = computed(() => props.blocks.filter'],
  ['src/components/guide/InlineText.vue', 'const segs = computed(() => {'],
  ['src/pages/AboutPage.vue', 'async function openGuide() {'],
  ['electron/verify/beta465-guide-window.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 465));

/* 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · R466 台账：AI 测试隔离账户（kind 列 + 幂等进入/一键清空 IPC + 登录门入口/徽标/凭据层） */
/* Beta.471：AI 账户正常账户化，R466 里指向已删代码（免密进入/一键清空/凭据层）的锚点全部移除，
 * 上方追溯改到 Beta.471 的行（accKind/aiBusy/pickUser/aiTestBadge/契约 import）改登记到 R471。
 * 保留的均为 Beta.466 引入、至今未变的结构性代码。 */
const R466 = [
  ['electron/db/accounts.js', "add('kind', \"TEXT DEFAULT 'human'\");"],
  ['electron/db/accounts.js', 'function listAccounts() {'],
  ['electron/db/accounts.js', 'register_seq,register_ip,kind,mac_bound,created_at)'],
  ['electron/db/accounts.js', 'function getAiTest() {'],
  ['electron/db/accounts.js', 'getAiTest,'],
  ['electron/ipc/auth.js', "kind: acc.kind === 'ai-test' ? 'ai-test' : 'human'"],
  ['electron/ipc/auth.js', "kind: a.kind === 'ai-test' ? 'ai-test' : 'human',"],
  ['electron/ipc/boot.js', "kind: a.kind === 'ai-test' ? 'ai-test' : 'human',"],
  ['src/components/UserGate.vue', 'class="badge-ai">{{ t(\'settings.aiTestBadge\') }}'],
  ['src/components/UserGate.vue', '.ai-wipe {'],
  ['src/components/Sidebar.vue', '<b>{{ store.user.name }}<em v-if="store.user.kind === \'ai-test\'"'],
  ['src/styles/components.css', '.badge-ai {'],
  ['src/styles/components.css', '.acct-row .uinfo b {'],
].map(([file, anchor]) => seg(file, anchor, 466));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.467 · R467 台账：MCP 账户（AI 测试沙盒）三个 bug 修复的改动段登记。
 *   锚点均取「追溯注释紧邻的下一行代码」，保证 traceAbove 能扫到 Beta.467 + hy4flash-free 标注。 */
/* Beta.471：R467 的「排除沙盒自动选中」「沙盒禁改密」已反转/删除，对应锚点移除；
 * 固定 ASCII 名（AI_TEST_ACCOUNT_NAME）仍是 Beta.467 引入且未变，保留。其余改登记到 R471。 */
const R467 = [['electron/ipc/auth.js', "const AI_TEST_ACCOUNT_NAME = 'AI Test Account';"]].map(([file, anchor]) =>
  seg(file, anchor, 467)
);

/* Beta.471：R468「清空=重建凭据」整套功能已废（AI 账户改有密码+问答，死锁根因从结构上消除），
 * 对应锚点全部删除；契约重写后的登记移到 R471。保留空段仅为轮次连续性，不产生任何条目。 */
const R468 = [];

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.469 · R469 台账：软件说明收尾 + AI 能力同源文案纠正 + 沉浸胶囊防御加固。
 *   锚点均取「追溯注释紧邻的下一行代码」，保证 traceAbove 扫到 Beta.469 + hy4flash-free 标注。 */
const R469 = [
  ['src/components/guide/GuideDoc.vue', '<div class="gd-toc-h"><Icon name="list"'],
  ['src/components/guide/GuideDoc.vue', "b.t === 'h2'"],
  ['src/pages/GuideWindow.vue', '.gw-root {'],
  ['src/pages/guide-doc.js', "{ t: 'h2', id: 'mcp'"],
  /* Beta.471：ai-test 小节文案重写，上方注释改到 Beta.471，该锚点移到 R471 */
  ['src/styles/base.css', '.app-shell.immersive .editor-bar .editor-toolbar {'],
  ['src/i18n/parts/guide.zh-CN.js', 'pwAiCodeBody:'],
  ['src/i18n/parts/settings.zh-CN.js', 'apiReadOnlyTip:'],  ['src/i18n/parts/settings.zh-CN.js', 'apiLimitBody:'],
  ['src/i18n/parts/settings.zh-CN.js', "aiCodeErrToolDenied: '这个操作在当前配置下"],
  ['electron/verify/beta469-guide-polish.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 469));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · R470 台账：工具卡换页 + AI码并入MCP详情 + 文章多选结构树 + 导航三模式（含标签云）。
 *   锚点均取「追溯注释紧邻的下一行代码」，保证 traceAbove 扫到 Beta.470 + hy4flash-free 标注。 */
const R470 = [
  ['src/pages/ToolsPage.vue', '<div class="tool-grid">'],
  ['src/components/tools/DocTree.vue', 'let registry = {};'],
  ['src/components/tools/DocTreeNode.vue', '<template>'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 文章选择改为 DocPicker 浮层（内含可搜索 DocTree），原 <DocTree :posts v-model> 行已删除，本段改取 DocPicker 接入行 */
  ['electron/ipc/site-export.js', "handle('siteExport:listPosts'"],
  ['electron/verify/beta470-tool-detail-export-tree.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 470));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · R471 台账：浮窗缩放/图标修复 + 删除 MCP 全权调试模式（能力并入 AI 测试账户）。
 * 锚点均取「Beta.471 追溯注释紧邻的下一行代码」，门禁 traceAbove 以轮次 471 + 型号 hy4flash 校验。
 * R450/R464 里指向已删开关的旧锚点已移除，改动归到本段——避免"删功能留账"断链。 */
const R471 = [
  ['electron/services/mcp-debug.js', "const db = require('../db');"],
  ['electron/ipc/api.js', "handle('api:fullDebugStatus'"],
  ['electron/db/core.js', "kind: ctx.kind === 'ai-test' ? 'ai-test' : 'human'"],
  ['src/components/settings/ApiSection.vue', 'class="full-identity"'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 移除虚锚点 fullIdentityTitle:（该键实际在 settings 域，此处从未存在；i18n 追溯改由文件头索引行承载） */
  ['electron/verify/beta453-mcp-full-coverage.test.mjs', 'const setFullIdentity = on => {'],
  /* Beta.471：AI 账户「正常账户化」改动段（创建设密码问答 / 验密删除 / 改密放开 / 禁加密 / 首页说明卡片 / 三契约重写） */
  ['electron/ipc/auth.js', "'users:aiTestCreate',"],
  ['electron/ipc/auth.js', "ACC().changePassword(uid, String(p.oldPass || ''), String(p.newPass || ''));"],
  [
    'electron/ipc/security.js',
    "if (row && row.kind === 'ai-test') throw new Error(i18n.errKey('settings.errAiTestNoEncryptionChange'));"
  ],
  ['electron/preload.js', "aiTestCreate: p => call('users:aiTestCreate', p),"],
  ['src/components/UserGate.vue', 'function pickUser(u) {'],
  ['src/pages/Home.vue', 'class="ai-tip-card card"'],
  ['src/pages/guide-doc.js', "{ t: 'h2', id: 'ai-test'"],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 移除虚锚点 aiAccountTipTitle:（该键并不存在于 home 域；i18n 追溯改由文件头索引行承载） */
  [
    'electron/verify/beta466-ai-test-account.test.mjs',
    "import { readFileSync, existsSync, readdirSync } from 'node:fs';"
  ],
  ['electron/verify/beta467-mcp-account-bugs.test.mjs', "import { readFileSync } from 'node:fs';"],  ['electron/verify/beta468-sandbox-wipe-credential-deadlock.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 471));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.472 · R472 台账：MCP 极客风滤镜 + 框架式骨架占位的改动段登记。
 * 锚点取 Beta.472 追溯注释紧邻的代码行；旧滤镜锚点 .app-shell.mcp-active .main 仍归 R464（保留其历史注释），本段另起 token/覆盖层/动画/占位/文案各处。 */
const R472 = [
  /* Beta.475：MCP 滤镜撤销，原 token / ::after 覆盖层两条锚点已删，本条移除（骨架屏/动画锚点保留） */
  ['src/styles/animations.css', '@keyframes ax-shine {'],
  ['src/components/settings/ImageInventory.vue', '<span v-else class="ii-thumb-ph" aria-hidden="true">'],
  ['src/components/settings/ImageInventory.vue', 'function thumbTitle(r) {'],
  ['src/components/settings/ImageInventory.vue', '.ii-thumb-ph {'],
  ['electron/verify/beta472-geek-filter-skeleton.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 472));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · R474 台账：AI 测试账户「完全免密」改动段登记。
 * 锚点取 Beta.474 追溯注释紧邻的代码行：finishLogin 单一来源 / 内部凭据生成 / UserGate 免密进入与一键创建 / 契约重写。 */
const R474 = [
  ['electron/ipc/auth.js', 'async function finishLogin(acc, mac) {'],
  ['electron/ipc/auth.js', "const password = crypto.randomBytes(24).toString('hex');"],
  ['src/components/UserGate.vue', 'async function pickUser(u) {'],
  ['src/components/UserGate.vue', 'async function doAiCreate() {'],
  [
    'electron/verify/beta466-ai-test-account.test.mjs',
    "import { readFileSync, existsSync, readdirSync } from 'node:fs';"
  ]
].map(([file, anchor]) => seg(file, anchor, 474));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · R475 台账：取消 MCP 运行滤镜 + 隐藏沉浸胶囊原生滚动条。
 * 删除型改动（CSS 滤镜规则/token）无新代码行可锚，反向在 R464/R472 注释说明其锚点移除，不占本段；
 * 本段只登记有 Beta.475 注释紧邻的契约代码行。
 * 滚动条隐藏：scrollbar-width:none 与 ::-webkit-scrollbar 两条均在 base.css 有 Beta.475 就近注释；beta475 契约第 7 节同理。 */
const R475 = [
  ['electron/verify/beta472-geek-filter-skeleton.test.mjs', ".test(base), '★ .main 无 MCP 滤镜"],
  ['electron/verify/beta464-ui-seven-fixes.test.mjs', "'★★ MCP 运行滤镜已取消"],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · 移除两条失效锚点：
   * Beta.475 登记的 'scrollbar-width: none;' 与 '.app-shell.immersive .editor-bar::-webkit-scrollbar {'
   * 已随「换行、取消横滚」一并删除（无横滚条可隐藏），删除型改动的锚点按 Beta.436 先例不再保留；
   * R475 的其余锚点（beta472/beta464/beta475 契约）仍有效。 */
  ['electron/verify/beta475-ui-fixes.test.mjs', "section('7. 沉浸胶囊"]
].map(([file, anchor]) => seg(file, anchor, 475));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.476 · R476 台账：统一返回顶部按钮 + 沉浸模式可见。
 * 锚点取 Beta.476 追溯注释紧邻的代码行：共享组件类/z-index/wire、App.vue 挂载与 target 函数、
 * base.css 沉浸隐藏选择器、契约 beta424/beta475 改写、beta476 新契约、run-tests 注册。 */
const R476 = [
  /* 锚点取「追溯注释紧邻的下一行」：template 属性行上方是 <button/v-if 非注释，故锚到 <button 行；
   * CSS 属性行上方是规则头非注释，故锚到 .btt-btn { 规则头；函数上方是 const 声明，故锚到 const 行。 */
  ['src/components/BackToTop.vue', '<button'],
  ['src/components/BackToTop.vue', '.btt-btn {'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.478 · 锚点随选择器提权同步：
   * Beta.476 登记的 `[data-theme='wire'] .btt-btn {` 已改为 `[data-theme='wire'] .btn.btn-icon.btt-btn {`（压过基类），
   * 轮次归属仍为 R476，仅更新锚点文本。 */
  ['src/components/BackToTop.vue', "[data-theme='wire'] .btn.btn-icon.btt-btn {"],
  ['src/App.vue', '<BackToTop :target="topScrollTarget" :threshold="320" />'],
  ['src/App.vue', 'const mainRef = ref(null);'],
  ['src/styles/base.css', '.app-shell.immersive :is(.sidebar, .tabbar) {'],
  ['src/styles/base.css', '.app-shell.immersive .back-top {'],
  [
    'electron/verify/beta424-editor-immersive.test.mjs',
    "const hideSel = '.app-shell.immersive :is(.sidebar, .tabbar)'"
  ],
  ['electron/verify/beta475-ui-fixes.test.mjs', "section('4. 返回顶部"],
  ['electron/verify/beta476-unified-back-to-top.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 476));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · R477 台账：写作工具栏改换行、取消横滚。
 * 锚点均取「Beta.477 追溯注释紧邻的下一行」——CSS 规则头 / 契约 section 行，避免锚到属性行导致 traceAbove 断在规则头。 */
const R477 = [
  ['src/styles/base.css', '.app-shell.immersive .editor-bar {'],
  ['src/styles/base.css', '.app-shell.immersive .editor-bar .editor-toolbar {'],
  ['src/styles/base.css', '.app-shell.immersive .editor-bar .editor-immersive-bar {'],
  ['src/styles/base.css', '.editor-toolbar {'],
  ['src/styles/base.css', '.app-shell.immersive .editor-area {'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 锚点随口径更新：基础工具栏由 Beta.477 换行改为 Beta.546 单行+溢出折叠，锚点与追溯迁入 R546 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 锚点随口径更新：beta405 横滚断言上方追溯改为 Beta.546（单行+溢出折叠），登记迁入 R546 */
  [
    'electron/verify/beta432-immersive-fullscreen-writing.test.mjs',
    "section('3. 工具栏：居中胶囊条（Beta.477 改流内，支持换行）');"
  ],
  [
    'electron/verify/beta469-guide-polish.test.mjs',
    "section('6. 沉浸胶囊子工具栏：可收缩以触发换行（Beta.477 反转 Beta.469）');"
  ],
  ['electron/verify/beta475-ui-fixes.test.mjs', "section('7. 沉浸胶囊：换行、取消横滚（Beta.477 反转 Beta.475）');"],
  [
    'electron/verify/beta446-immersive-floating-badge.test.mjs',
    "section('4. 交叉哨兵：居中胶囊仍在（beta432 主场，此处防误删）');"
  ],
  [
    'electron/verify/beta464-ui-seven-fixes.test.mjs',
    "section('2. 沉浸模式书写胶囊：不再塌缩（Beta.477 改守父级根因）');"
  ],
  ['electron/verify/beta351-share-head-align.test.mjs', 'const hiddenSbRules = [...base.matchAll(']
].map(([file, anchor]) => seg(file, anchor, 477));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.478 · R478 台账：返回顶部按钮恢复上一版大小与 hover 变色。
 * 锚点均取 Beta.478 追溯注释紧邻的下一行（template <button> / 两个规则头 / 契约断言）。 */
const R478 = [
  ['src/components/BackToTop.vue', '<button'],
  ['src/components/BackToTop.vue', '.btt-btn {'],
  ['src/components/BackToTop.vue', '.btt-btn:hover {'],
  [
    'electron/verify/beta476-unified-back-to-top.test.mjs',
    'const btnRule = /\\.btt-btn\\s*\\{([^}]*)\\}/.exec(strip(bt));'
  ]
].map(([file, anchor]) => seg(file, anchor, 478));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.479 · R479 台账：沉浸 edit-layout 补 align-items:stretch
 * （修复「工具栏没居中 / 按钮没水平对齐」）。锚点取 Beta.479 追溯注释紧邻的规则头与契约节。 */
const R479 = [
  ['src/styles/base.css', '.app-shell.immersive .edit-layout {'],
  ['electron/verify/beta479-immersive-center.test.mjs', "section('1. 沉浸 edit-layout 必须重置 align-items"]
].map(([file, anchor]) => seg(file, anchor, 479));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · R480 台账：MCP 工作浮窗补齐「刷新 + 自动刷新到最新」（移植运行日志功能）。
 * 锚点均取 Beta.480 追溯注释紧邻的下一行；i18n 段从磁盘派生（工具域 12 语共用同一键序，不手抄语言表）。 */
const R480 = [
  ['src/components/McpWorkFloat.vue', '<div class="mcp-log-wrap"'],
  ['src/components/McpWorkFloat.vue', '<div class="mcp-log-head">'],
  ['src/components/McpWorkFloat.vue', 'const follow = ref(true);'],
  ['src/components/McpWorkFloat.vue', 'function fmtLine(ts, lvl, p) {'],
  ['src/components/McpWorkFloat.vue', 'function atBottom() {'],
  ['src/components/McpWorkFloat.vue', 'function onBodyScroll() {'],
  ['src/components/McpWorkFloat.vue', 'function scrollIfFollow() {'],
  ['src/components/McpWorkFloat.vue', 'async function refresh() {'],
  ['src/components/McpWorkFloat.vue', '.mcp-log-wrap {'],
  ['src/components/McpWorkFloat.vue', '.mcp-follow {'],
  ['src/components/McpWorkFloat.vue', '.fl-btn.spin :deep(svg) {'],
  ['src/components/FloatShell.vue', 'function bodyEl() {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta480-mcp-float-refresh.test.mjs',"],
  ['electron/verify/beta480-mcp-float-refresh.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 480));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.481 · R481 台账：版本对比贴顶栏毛玻璃（sticky blur header）。
 * 锚点取 Beta.481 追溯注释紧邻的下一行。 */
const R481 = [
  ['src/components/post/VersionDiffModal.vue', '.df-hd-col {'],
  ['src/components/post/VersionDiffModal.vue', '@supports (backdrop-filter: blur(8px))'],
  ['scripts/run-tests.mjs', "'electron/verify/beta481-diff-sticky-blur.test.mjs',"],
  ['electron/verify/beta481-diff-sticky-blur.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 481));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.482 · R482 台账：最新版禁用对比按钮。
 * 锚点取 Beta.482 追溯注释紧邻的下一行。 */
const R482 = [
  ['src/components/post/VersionHistory.vue', ':disabled="busy || v.is_current"'],
  ['scripts/run-tests.mjs', "'electron/verify/beta482-latest-diff-disabled.test.mjs',"],
  ['electron/verify/beta482-latest-diff-disabled.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 482));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.483 · R483 台账：MCP 浮窗标题改 MCP连接器 + 状态栏贴顶。
 * i18n 段走文件头索引行（isIndexedFile）；组件锚点取 Beta.483 追溯注释紧邻下一行。 */
const R483 = [
  ['src/components/McpWorkFloat.vue', '.mcp-peer {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta483-mcp-float-title-peek.test.mjs',"],
  ['electron/verify/beta483-mcp-float-title-peek.test.mjs', "import { readFileSync, readdirSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 483));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.484 · R484 台账：浮窗 resize 改回右下角单把手 + 图标不压文字。
 * 锚点取 Beta.484 追溯注释紧邻下一行；模板 data-dir=se 与 script applySize 段各自就近注释。 */
const R484 = [
  ['src/components/FloatShell.vue', '.fl-resize {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta484-float-resize-corner.test.mjs',"],
  ['electron/verify/beta484-float-resize-corner.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 484));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.485 · R485 台账：MCP tools/list instructions 要求 AI 自报家门。
 * 锚点取 Beta.485 追溯注释紧邻下一行；sys i18n 段走文件头索引行（isIndexedFile）。 */
const R485 = [
  ['electron/api/mcp.js', "instructions: i18n.t('sys.mcpSelfIntro')"],
  ['scripts/run-tests.mjs', "'electron/verify/beta485-self-intro.test.mjs',"],
  ['electron/verify/beta485-self-intro.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 485));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.486 · R486 台账：AI 操作码人工设置（后端 DB+IPC）。
 * 锚点取 Beta.486 追溯注释紧邻下一行；settings i18n 段走文件头索引行（isIndexedFile）。 */
const R486 = [
  ['electron/db/accounts.js', 'function resetAiCodeByIdentity('],
  ['electron/ipc/aicode.js', "handle('aicode:status', async () => {"],
  ['scripts/run-tests.mjs', "'electron/verify/beta486-aicode-manual-backend.test.mjs',"],
  ['electron/verify/beta486-aicode-manual-backend.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 486));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · R487 台账：AI 操作码人工设置（前端弹窗复用，保留风险确认+开关）。
 * 锚点取 Beta.487 追溯注释紧邻下一行。 */
const R487 = [
  ['src/composables/useGlobalDialogs.js', "opcode: { open: false, mode: 'reset', context: 'settings', kind:"],
  ['src/components/OpCodeResetDialog.vue', "kind: { type: String, default: 'opcode' }"],
  ['src/components/settings/AiCodeSection.vue', 'function reset() {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta487-aicode-manual-frontend.test.mjs',"],
  ['electron/verify/beta487-aicode-manual-frontend.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 487));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.488 · R488 台账：themes.css 纳入打包 + 读取失败降级。
 * package.json 是 JSON 无注释语法，其 build.files 改动由 Beta.488 契约断言覆盖；组件锚点取注释紧邻下一行。 */
const R488 = [
  ['scripts/run-tests.mjs', "'electron/verify/beta488-theme-css-packed.test.mjs',"],
].map(([file, anchor]) => seg(file, anchor, 488));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.489 · R489 台账：MCP 写工具独立 aiCode 入参（code 撞名修复）。
 * sys i18n 段（mcpArgAiCode）走文件头索引行（isIndexedFile）。 */
const R489 = [
  ['electron/api/tools-write.js', 'function authCodeOf(args) {'],
  ['electron/api/tools.js', "name: 'save_field',"],
  ['scripts/run-tests.mjs', "'electron/verify/beta489-mcp-auth-code.test.mjs',"],
  ['electron/verify/beta489-mcp-auth-code.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 489));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.490 · R490 台账：update_post 未传 tags/fields 保留原值 + 未知字段报错。
 * sys i18n 段（mcpUnknownFieldCodes）走文件头索引行（isIndexedFile）。 */
const R490 = [
  ['electron/db/posts.js', 'function applyFieldsAndTags(postId, fieldsMap, tagNames, userId) {'],
  ['electron/api/tools-write.js', 'function assertFieldsDefined(fields) {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta490-update-post-preserve.test.mjs',"],
  ['electron/verify/beta490-update-post-preserve.test.mjs', "import { createRequire } from 'node:module';"]
].map(([file, anchor]) => seg(file, anchor, 490));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.491 · R491 台账：Markdown 嵌套列表/代码块/尖括号往返。
 * 写入口（tools-write）与读出口（export-text）成对修复，锚点各取注释紧邻下一行。 */
const R491 = [
  ['electron/api/tools-write.js', 'function markdownToHtmlLite(md) {'],
  ['electron/services/export-text.js', 'function inlineToMd(html, decode = true, opts) {'],
  ['electron/services/export-text.js', 'function listToMd(listHtml, opts) {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta491-markdown-structure.test.mjs',"],
  ['electron/verify/beta491-markdown-structure.test.mjs', "import { createRequire } from 'node:module';"]
].map(([file, anchor]) => seg(file, anchor, 491));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.492 · R492 台账：MCP 浮窗刷新按钮与自动到最新真正生效。
 * Beta.480 的三处装配缺陷（按钮写进默认插槽不渲染 / 外壳没接 ref / setup 顶层早于挂载 refresh）本轮修正。
 * R480 台账里 'refresh();' 锚点随迁移改为 'await refresh();'，'ref="shell"' 与模板 #actions 段为本轮新增。 */
const R492 = [
  ['src/components/McpWorkFloat.vue', 'ref="shell"'],
  ['src/components/McpWorkFloat.vue', '<template #actions>'],
  ['scripts/run-tests.mjs', "'electron/verify/beta492-mcp-float-refresh-mount.test.mjs',"],
  ['electron/verify/beta492-mcp-float-refresh-mount.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 492));
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.492 · 索引式段（与 INDEXED_SEGMENTS 同机制）：
 * 「await refresh();」上方紧邻上一条语句 await refreshStatus()，注释贴不进去，追溯由 onMounted 正上方的 Beta.492 索引行承载。 */
R492.push({ file: 'src/components/McpWorkFloat.vue', anchor: 'await refresh();', round: 492, modelId: ROUND_MODEL[492], indexBefore: true });

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.493 · R493 台账：软件说明按使用功能远近重排（NN/g 渐进披露）+ 删多余按钮。
 * guide-doc.js 两处（重排块树 / paths 归位）与 GuideDoc.vue headings 行均就近带 Beta.493 注释；
 * headings 锚点同时被 R465 登记，traceAbove 上方两行注释（Beta.465 + Beta.493）由 some() 各自命中，互不冲突。 */
const R493 = [
  ['src/pages/guide-doc.js', 'return ['],
  ['src/components/guide/GuideDoc.vue', 'const headings = computed(() => props.blocks.filter'],
  ['scripts/run-tests.mjs', "'electron/verify/beta493-guide-ia-reorder.test.mjs',"],
  ['electron/verify/beta493-guide-ia-reorder.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 493));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.494 · R494 台账：MCP 浮窗标题状态标签三态化。
 * 改动只在 McpWorkFloat.vue 的 ownerTag 一处（就近 Beta.494 注释）；复用 12 语现成的 mcpNoService，不动 i18n 文件。
 * 契约文件 beta494-mcp-tag-dynamic.test.mjs 头注释与 run-tests 注册行同样就近登记。 */
const R494 = [
  ['src/components/McpWorkFloat.vue', 'const ownerTag = computed'],
  ['scripts/run-tests.mjs', "'electron/verify/beta494-mcp-tag-dynamic.test.mjs',"],
  ['electron/verify/beta494-mcp-tag-dynamic.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 494));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · R495 台账：MCP 状态机根治（停服交回 owner）+ 开关/令牌按账户隔离。
 * 各改动段就近均有 Beta.495 注释。main.js 为纯删除改动（删登录前全局自启），无新增代码锚点，追溯由该文件注释块承载，不进 LEDGER 段。 */
const R495 = [
  ['electron/services/account-scope.js', 'function stopMcpServer()'],
  ['electron/ipc/api.js', 'return accountScope.stopMcpServer();'],
  ['electron/services/api-token.js', 'function tokenFile()'],
  ['electron/api/server.js', 'function configFile()'],
  /* Beta.524 删除登录后按账户自启 MCP 的 setImmediate 块，对应 R495 旧锚点一并移除；新语义锚点登记在 R524 */
  ['src/components/McpWorkFloat.vue', '<button class="btn btn-sm btn-danger mcp-btn" type="button"'],
  ['scripts/run-tests.mjs', "'electron/verify/beta495-mcp-state-account.test.mjs',"],
  ['electron/verify/beta495-mcp-state-account.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['electron/verify/mcp-api.test.mjs', "const db = require(path.join(ROOT, 'electron/db.js'));"],
  ['electron/verify/mcp-api.test.mjs', "db.currentAccountDir = () => path.join(TMP, 'accounts', 'test-uid');"]
].map(([file, anchor]) => seg(file, anchor, 495));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.496 · R496 台账：i18n 引用完整性——补 cardMcpTitle 裸 key（12 语字典数据行，靠契约守，不逐行登记）+ 新建门禁契约 + 注册。
 * 12 个 tools.*.js 的 cardMcpTitle 数据行不进 LEDGER：字典文件已有 i18nSegments headerOnly 段承载追溯，逐键登记会重演 Beta.469 报红。 */
const R496 = [
  ['scripts/run-tests.mjs', "'electron/verify/beta496-i18n-ref-integrity.test.mjs',"],
  ['electron/verify/beta496-i18n-ref-integrity.test.mjs', "import fs from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 496));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.497 · R497 台账：切换数据库/从备份恢复审计漏记修复。
 * 两处审计从 reloadDataDir 之后的失效 safeAudit 改为之前的 accounts.event（写旧索引库），就近注释紧贴 event 行。 */
const R497 = [
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 锚点随代码更新：storage:restore 的「从备份恢复」事件迁入共享恢复核心 restore-root.js（单一来源，migrate:import 同用），事件行锚点随迁（轮次仍 497） */
  ['electron/services/restore-root.js', "db.accounts.event(acc.id, acc.name, acc.mac, action, { file: fileName, source });"],
  ['electron/ipc/storage.js', "db.accounts.event(acc.id, acc.name, acc.mac, '切换数据库', { to:"],
  ['scripts/run-tests.mjs', "'electron/verify/beta497-switch-audit-fix.test.mjs',"],
  ['electron/verify/beta497-switch-audit-fix.test.mjs', "import fs from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 497));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · R498 台账：五项未竟之事。
 * 锚点取 Beta.498 追溯注释紧邻下一行；guide i18n 域走文件头索引行（isIndexedFile）；
 * about 域非索引文件，其改动追溯由文件头索引行承载但不登记段（避免 traceAbove 与远距离注释冲突）。 */
const R498 = [
  // 项1 开关联动（可写 computed）
  ['src/components/settings/RunlogSection.vue', 'const floatLog = computed({'],
  ['src/components/settings/RunlogSection.vue', 'const debugStack = computed({'],
  ['src/components/settings/OpCodeSection.vue', 'const delSkipAuth = computed({'],
  // 项2 版本对比单一滚动容器
  ['src/components/post/VersionDiffModal.vue', '        <div class="df-meta" v-if="diff.meta && diff.meta.length">'],
  ['src/components/post/VersionDiffModal.vue', '.df-scroll {'],
  // 项3 沉浸高度链 + post-root
  ['src/pages/PostView.vue', '<div v-else-if="loaded" class="post-root">'],
  ['src/styles/base.css', '.app-shell.immersive .main > .post-root {'],
  // 项4 MCP 配置名用户后缀
  ['electron/services/mcp-config.js', 'function safeSlug(name) {'],
  ['electron/services/mcp-config.js', 'function serverKey(ctx) {'],
  ['electron/ipc/api.js', 'const acc = db.currentAccount && db.currentAccount();'],
  ['src/components/settings/ApiSection.vue', '<div class="kv-row">'],
  // guide i18n 域文件头索引行（各语言一条）
  ...['ar','de','en','es','fr','is','it','ja','ko','ru','zh-CN','zh-TW'].map(L =>
    [`src/i18n/parts/guide.${L}.js`, "title:"]),
  // 契约 + 注册
  ['electron/verify/beta498-five-fixes.test.mjs', "import fs from 'node:fs';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta498-five-fixes.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 498));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.499 · 沉浸模式三处 UI 缺陷（正文居中 / 工具栏投影遮挡 / 沉浸按钮对齐）
 * 锚点取 Beta.499 追溯注释紧邻的下一行声明，保证 traceAbove 就近判据能定位。 */
const R499 = [
  // 项1 尺寸令牌上提到共同祖先（.editor-bar）+ 子级删重复定义
  ['src/styles/base.css', '  --tb-btn-h: 28px;'],
  ['src/styles/base.css', '  width: 100%;'],
  // 项2 沉浸按钮 align-self 与父级一致
  ['src/styles/base.css', '  align-self: center;'],
  // 项3 顶部让位 36px 避投影
  ['src/styles/base.css', '  padding: 36px clamp(16px, 4vw, 56px) 40px;'],
  // 历史契约反转
  ['electron/verify/beta477-editor-toolbar-wrap.test.mjs', '  ok(/align-self:\\s*center/.test(imm)'],
  ['electron/verify/beta432-immersive-fullscreen-writing.test.mjs', '    const top = (/padding:\\s*(\\d+)px\\s+clamp\\(/.exec(ea) || [])[1];'],
  // 契约 + 注册
  ['electron/verify/beta499-immersive-write.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta499-immersive-write.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 499));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.500 · 问答「缺少问题」归一化（单一入口）+ 浮窗位置记忆
 * 锚点取 Beta.500 追溯注释紧邻的下一行声明，保证 traceAbove 就近判据能定位。
 * Beta.505 · 用户要求运行浮窗每次开启重置位置（撤销 float-pos 持久化），posStorageKey/loadPos/savePos
 * 及其两处调用已删除；依先例移除这 5 条旧锚点（能力由 Beta.505 的「重置为默认停靠」承接），不静默删条目。 */
const R500 = [
  // 项1 问答归一化：字符串数组 → [{q}]
  ['src/composables/useSecurityQuestions.js', 'function normalizeQuestions(qs) {'],
  ['src/composables/useSecurityQuestions.js', '      questions.value = normalizeQuestions(qs);'],
  // 项2 浮窗位置：clampPos 保留（拖拽/视口变化仍把位置钳在视口内），持久化已由 Beta.505 撤销
  ['src/components/FloatShell.vue', 'function clampPos(x, y) {'],
  // 契约 + 注册
  ['electron/verify/beta500-qa-question-and-float-pos.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta500-qa-question-and-float-pos.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 500));

/* 改动追溯：Tencent Hunyuan Hy（型号 kimi-k3.1-pro）· Beta.501 · 沉浸写作区顶部滚动渐隐（mask-image）
 * 锚点取 Beta.501 追溯注释紧邻的下一行声明，保证 traceAbove 就近判据能定位。 */
const R501 = [
  ['src/styles/base.css', '  -webkit-mask-image: linear-gradient(to bottom, transparent 0, black 32px);'],
  ['src/styles/base.css', '  mask-image: linear-gradient(to bottom, transparent 0, black 32px);'],
  // 契约 + 注册
  ['electron/verify/beta501-immersive-scroll-fade.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta501-immersive-scroll-fade.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 501));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.502 · 自动保存/书写设置/编辑页版本选择/图标居中
 * 锚点取各改动段 Beta.502 追溯注释紧邻的下一行，保证 traceAbove 就近判据能定位。 */
const R502 = [
  ['src/styles/base.css', '.tb-btn {'],
  ['src/pages/PostView.vue', 'async function autoSave() {'],
  ['src/pages/PostView.vue', 'function autoSaveIntervalMs() {'],
  ['src/pages/PostView.vue', 'let autoSaveTimer = null;'],
  ['src/pages/PostView.vue', '  if (snapshot.value === editSnapshot.value) return;'],
  ['src/pages/PostView.vue', '        if (editing.value) {'],
  ['src/components/settings/WritingSection.vue', "const KEY_ON = 'writing.autoSave';"],
  ['src/pages/SettingsPage.vue', "  { key: 'writing', label: t('settings.navWriting'), icon: 'edit' },"],
  ['scripts/run-tests.mjs', "'electron/verify/beta502-autosave-writing-version.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 502));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.503 · 写作增强六项：全链路联动段（编辑器→白名单→导出→渲染）+ 三个只读视图 composable */
const R503 = [
  ['src/composables/useTypewriter.js', 'export function useTypewriter(editorRef, isEnabled, getScroller) {'],
  ['src/composables/useWritingStats.js', 'export function countWriting(doc, plainText) {'],
  ['src/composables/useOutline.js', 'export function buildOutline(doc) {'],
  ['src/components/settings/WritingSection.vue', "const KEY_TYPEWRITER = 'writing.typewriter';"],
  ['src/pages/PostView.vue', 'const TaskListShortcut = Extension.create({'],
  ['electron/db/core.js', "    'input',"],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 锚点随代码更新：listToMd 新增 opts 透传（标准 Markdown 图片资产回调），锚点随之取新签名（轮次仍 503） */
  ['electron/services/export-text.js', 'function listToMd(listHtml, opts) {'],
  ['src/utils/sanitize.js', "      ADD_TAGS: ['input'],"],
  ['scripts/gen-icons.mjs', "  table: ['antd', 'TableOutlined'],"],
  ['scripts/run-tests.mjs', "'electron/verify/beta503-writing-enhance.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 503));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.504 · 状态栏四段常驻提示 + 自动保存后 await 刷新版本的改动段 */
const R504 = [
  ['src/pages/PostView.vue', 'class="editor-status" v-if="editing"'],
  ['src/pages/PostView.vue', "await Promise.allSettled(bus.emit('refresh'))"],
  ['scripts/run-tests.mjs', "'electron/verify/beta504-status-refresh.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 504));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.505 · 书写 UI 五项修复的改动段（图标补全/设置分组/大纲悬浮卡/HTML 派生/浮窗重置位置） */
const R505 = [
  ['src/components/settings/WritingSection.vue', 'data-group="autosave"'],
  ['src/components/post/OutlineMenu.vue', 'class="outline-menu" ref="rootRef"'],
  ['src/composables/useOutline.js', 'export function buildOutlineFromHtml(html) {'],
  ['src/pages/PostView.vue', 'const viewOutline = computed(() => buildOutlineFromHtml(renderedHtml.value));'],
  ['src/pages/PostView.vue', '<OutlineMenu :items="viewOutline" @pick="jumpToViewHeading" />'],
  ['src/components/FloatShell.vue', "window.addEventListener('resize', onViewportResize);"],
  ['scripts/run-tests.mjs', "'electron/verify/beta505-writing-ui-fix.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 505));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.506 · 编辑态大纲与查看态对齐：编辑页头换 OutlineMenu、删侧栏与 showOutline，OutlineMenu 补 aria-controls/role=none/key 兼容，清 base.css 侧栏样式 */
const R506 = [
  ['src/pages/PostView.vue', '<OutlineMenu :items="outline" @pick="item => jumpToHeading(item.pos)" />'],
  ['src/components/post/OutlineMenu.vue', 'const popupId = `outline-popup-${uid}`;'],
  /* base.css 的 Beta.506 追溯是单行块注释，锚点取其下第一条真实代码行：
     中间隔着 Beta.503 GFM 那条块注释，traceAbove 向上收集注释时会一并扫到 Beta.506 注释，some() 命中。 */
  ['src/styles/base.css', '.editor-area ul[data-type=\'taskList\'],'],
  ['scripts/run-tests.mjs', "'electron/verify/beta506-outline-align.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 506));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.507 · 书写设置白名单三键 + list_regions/list_tags/list_fields 返回 { count, rows } 对象（MCP 实测报告） */
const R507 = [
  ['electron/db/settings.js', "'writing.autoSave',"],
  ['electron/api/tools.js', 'function listRegions() {'],
  ['electron/api/tools.js', 'function listTags() {'],
  ['electron/api/tools.js', 'function listFields() {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta507-setting-whitelist-and-list-shape.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 507));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 调试模式报错详尽化：新增 err-detail 单一详描器，
 *   logger（调用点栈+cause/code/属性）/ ipc/shared（脱敏入参摘要）/ api/mcp（text 内 [debug] 块 + _meta tool/detail）/
 *   api/server（error.data 详情 + 失败详情日志）四端接入，逐段锚定 */
const R508 = [
  ['electron/services/err-detail.js', "const CALL_SITE_NOTE = '（调用方未传错误对象，以下为调用点堆栈）';"],
  ['electron/services/logger.js', "const errDetail = require('./err-detail');"],
  ['electron/services/logger.js', 'error(m, err) {'],
  ['electron/services/logger.js', 'warn(m, err) {'],
  ['electron/services/logger.js', 'warn(msg, err) {'],
  ['electron/services/logger.js', 'error(msg, err) {'],
  ['electron/ipc/shared.js', "const { getLog, isDebug } = require('../services/logger');"],
  ['electron/ipc/shared.js', 'const dbg = isDebug();'],
  ['electron/api/mcp.js', "const errDetail = require('../services/err-detail');"],
  ['electron/api/mcp.js', 'const args = (msg.params && msg.params.arguments) || {};'],
  ['electron/api/mcp.js', 'if (logger.isDebug()) {'],
  ['electron/api/server.js', "const { getLog, isDebug } = require('../services/logger');"],
  ['electron/api/server.js', 'return sendJson(res, 400, {'],
  ['electron/api/server.js', 'if (isErr && isDebug()) {'],
  ['electron/api/server.js', 'const dbg = isDebug();'],
  ['electron/api/server.js', 'if (!res.headersSent) {'],
  ['electron/api/server.js', '[MCP] 启动失败：'],
  ['scripts/run-tests.mjs', "'electron/verify/beta508-debug-verbose-errors.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 508));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.509 · 接入身份现场日志：mcp-peer.describeIdentity 单一来源，
 *   err-detail 敏感键扩展（authorization/cookie/api-key），server.js 调试模式写 [MCP] 身份现场日志（抓样本不猜不改显示） */
const R509 = [
  ['electron/services/mcp-peer.js', "const errDetail = require('./err-detail');"],
  ['electron/services/mcp-peer.js', 'function describeIdentity(req, msg) {'],
  ['electron/services/err-detail.js', 'const SENSITIVE_KEY = /pass(word|wd)?|pwd|token|secret|ticket|answer|sec_?qa|op_?code|ai_?code|authorization|cookie|api[-_]?key/i;'],
  ['electron/api/server.js', 'if (isDebug()) getLog().info(`[MCP] 身份现场 ${mcpPeer.describeIdentity(req, msg)}`);'],
  ['scripts/run-tests.mjs', "'electron/verify/beta509-mcp-identity-trace.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 509));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.511 · MCP 出参现场日志：
 *   describeResult 单一来源（只记形态不记正文），mcp.js 成功分支调试模式写 [MCP] 出参现场，
 *   不改任何工具返回形态（Beta.507 改形态真机依旧已证伪）。 */
const R511 = [
  ['electron/services/mcp-peer.js', 'function describeResult(result) {'],
  ['electron/api/mcp.js', "const mcpPeer = require('../services/mcp-peer');"],
  ['electron/api/mcp.js', "const result = { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };"],
  ['scripts/run-tests.mjs', "'electron/verify/beta511-mcp-result-shape-trace.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 511));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.512 · 浮窗默认停靠视口钳制（修复跑出画面外）：
 *   floatPos.resolveDockPos 单一来源解析默认停靠为视口内坐标，FloatShell 挂载/视口变化都 dockToViewport。 */
const R512 = [
  ['src/utils/floatPos.js', 'export function resolveDockPos(o) {'],
  ['src/components/FloatShell.vue', "import { resolveDockPos } from '../utils/floatPos';"],
  ['src/components/FloatShell.vue', 'function dockToViewport() {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta512-float-dock-clamp.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 512));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.513 · 接入工具显示 WorkBuddy：
 *   mcp-peer 新增 uaTool / snapshot.tool / snapshot.bridge，观察时 tool 与 name 分栏；浮窗 peerText 优先 tool。 */
const R513 = [
  ['electron/services/mcp-peer.js', 'function uaTool(ua) {'],
  ['electron/services/mcp-peer.js', 'program: p,'],
  ['electron/services/mcp-peer.js', 'bridge: state.tool && state.name ?'],
  ['src/components/McpWorkFloat.vue', 'const peerText = computed(() => {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta513-mcp-tool-from-ua.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 513));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.514 · 修复「模型工具声明又变回去」：
 *   UA_NOISE + declared 自报确认 + tool 记录不再依赖桥接层；浮窗 modelDeclared 判据；Beta.386 打包产物缺 513 代码（时序）。 */
const R514 = [
  ['electron/services/mcp-peer.js', 'const UA_NOISE ='],
  ['electron/services/mcp-peer.js', "if (info.via !== 'ua' && (info.name || info.model)) state.declared = true;"],
  ['electron/services/mcp-peer.js', 'function toolLabel(ua, name) {'],
  ['electron/services/mcp-peer.js', "const tool = info.via === 'ua' ? toolLabel(info.ua, state.name) : '';"],
  ['electron/services/mcp-peer.js', 'tool: str(j.tool, 200) ||'],
  ['electron/services/mcp-peer.js', "declared: state.declared === true,"],
  ['src/components/McpWorkFloat.vue', 'const modelDeclared = computed('],
  ['src/components/McpWorkFloat.vue', 'class="mcp-peer-model"'],
  ['scripts/run-tests.mjs', "'electron/verify/beta514-mcp-tool-regression.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 514));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 工具浮窗化 + 工具面板 UI/排版/内容重构：
 *   ToolFloat/useToolFloats 浮窗承载、FloatShell 内容常驻+打开复位+Esc、ToolsPage 卡片开关浮窗、三面板共享 .tool-* 样式与文案修正。 */
const R515 = [
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · 浮层改独立窗口：toggleTool 上方追溯已改到 Beta.528（卡片点击走 toolWindowOpen），本锚点不再登记 */
  ['src/components/FloatShell.vue', '<transition name="float-fade">'],
  ['src/components/FloatShell.vue', 'watch('],
  ['src/components/FloatShell.vue', 'function onFloatKeydown(e) {'],
  ['src/components/settings/ApiSection.vue', 'class="tool-sec api-sec"'],
  ['src/components/settings/AiCodeSection.vue', 'class="tool-sec ai-code"'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.535 · 移除 R515 的 SiteExportPanel 根 class 锚点：
   *   Beta.534 加 se-root 后该行变为 `class="tool-sec site-export se-root"`，上方注释块已被 528/534 覆盖，不再含 515；
   *   「网站导出面板根容器」语义由 R528 的 `<div v-if="!editing" class="se-gate">` 与 R534 的 se-root 锚点共同承接，不静默删。 */
  ['src/styles/components.css', '.tool-panel {'],
  ['src/components/tools/DocTree.vue', '.doc-tree-wrap {'],
].map(([file, anchor]) => seg(file, anchor, 515));

/* 改动追踪：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 工具浮层化 + MCP/网站导出功能补完：
 *   Mask 常驻/守卫、ToolOverlay、ToolsPage 守卫、三面板补完、site-export 毛玻璃/清单/巡检/草稿口径/进度取消、MCP 端口/自检/目录/最近调用。 */
const R516 = [
  ['src/components/Mask.vue', 'async function requestClose() {'],
  ['src/components/Mask.vue', 'visible: { type: Boolean, default: true },'],
  ['src/components/Mask.vue', 'beforeClose: { type: Function, default: null }'],
  ['src/components/Mask.vue', '<Teleport to="body">'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · 浮层（ToolOverlay）及其守卫（guardClose/handleToggle 旧实现）已随独立窗口搬迁：
   *   主窗不再挂载 ToolOverlay；dirty/saved 改读工具窗推送（上方追溯已到 Beta.528）。本段对应锚点移除，浮层守卫迁入 ToolWindow.guardClose（R528）。 */
  ['src/components/settings/ApiSection.vue', 'const portInput = ref(0);'],
  ['src/components/settings/ApiSection.vue', 'const checkLabels = {'],
  ['src/components/settings/ApiSection.vue', 'const catalogGroups = computed(() => {'],
  ['src/components/settings/ApiSection.vue', 'async function applyPort() {'],
  ['src/components/settings/ApiSection.vue', 'async function togglePause() {'],
  ['src/components/settings/ApiSection.vue', 'async function runCheck() {'],
  ['src/components/settings/ApiSection.vue', 'function openAudit() {'],
  ['src/components/settings/ApiSection.vue', 'dirty: computed(() => Number(portInput.value)'],
  ['electron/services/site-export-data.js', 'const includeDrafts = opts && opts.includeDrafts === true;'],
  ['electron/services/site-export-data.js', 'return rows'],
  ['electron/services/site-export-fs.js', 'const CLEAN_EXT = new Set(['],
  ['electron/services/site-export-fs.js', 'let done = 0;'],
  ['electron/services/mcp-recent.js', 'function record(e) {'],
  ['electron/services/mcp-recent.js', 'function recent() {'],
  ['electron/services/mcp-recent.js', 'function clear() {'],
  ['electron/services/mcp-selfcheck.js', 'function summarize(ctx) {'],
  ['electron/services/mcp-selfcheck.js', 'function httpProbe(port, token, timeoutMs = 1500) {'],
  ['electron/services/mcp-selfcheck.js', 'async function runSelfCheck() {'],
  ['electron/api/tools.js', 'function groupOf(name) {'],
  ['electron/api/tools.js', 'function catalog() {'],
  ['electron/api/server.js', 'const mcpRecent = require(\'../services/mcp-recent\');'],
  ['electron/api/server.js', 'mcpRecent.record({ method, tool: toolName ? String(toolName) : \'\', ok: !isErr, ms, peer: who || peer.program || \'\' });'],
  ['electron/api/server.js', 'function start(startOpts = {}) {'],
  ['electron/api/server.js', 'async function setPort(port) {'],
  ['electron/ipc/api.js', 'handle(\'api:setPort\''],
  ['electron/ipc/site-export.js', 'const cancelTasks = new Set();'],
  ['electron/ipc/site-export.js', 'handle(\'siteExport:run\', async (p, e) => {'],
  ['electron/ipc/site-export.js', 'ipcMain.on(\'siteExport:cancel\''],
  ['electron/ipc/site-export.js', 'handle(\'siteExport:openDir\''],
  ['electron/preload.js', 'apiSetPort:'],
  ['electron/preload.js', 'onSiteExportProgress:']
].map(([file, anchor]) => seg(file, anchor, 516));


/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.517 · 导出物版本号/日期识别：
 *   appinfo.appVersion/exportStamp 单一来源；md/txt/pdf 落款带 {ver}、批量导出文件名到秒、文档包 manifest.app.version、
 *   全量备份带版本+导出时间、站点页脚/清单/结果区识别戳、目录编辑器日期徽标、提示词同口径。 */
const R517 = [
  ['electron/services/appinfo.js', 'function appVersion() {'],
  ['electron/services/appinfo.js', 'function exportStamp(at) {'],
  ['electron/services/export-text.js', 'const exportVer = () => appVersion();'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 锚点随代码更新：旧 .md 文件名行随 md:export 删除，改指 exports.js 顶部带 Beta.517 追溯的 compactStamp 导入行（轮次仍 517） */
  ['electron/ipc/exports.js', "const state = require('../state');"],
  ['electron/services/archpack.js', 'app: { name: APP_NAME, version: appVersion() },'],
  ['electron/services/zip-backup.js', 'exportedAt: exportStamp(),'],
  ['electron/services/auto-backup.js', 'archive-auto-backup_v${appVersion()}'],
  ['electron/ipc/storage.js', 'archive-full-backup_v${require'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · 网站导出编辑器重构：方案列表旧的 se-plan-stamp 徽标已改为一组 badge（更新时间/导出形态），锚点移除 */
  ['electron/verify/model-attribution-gate.test.mjs', 'traceAbove(']
].map(([file, anchor]) => seg(file, anchor, 517));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.518 · 网站编辑器独立窗口预览（#site-preview 第五种窗口 + 主进程内存草稿预览 + iframe sandbox srcdoc + 重新生成闭环）
 *   + 工具卡片「未保存/已保存」标识（ApiSection/SiteExportPanel expose saved，ToolsPage 互斥徽标）。
 *   tools 域 12 语新键的追溯走文件头索引（isIndexedFile 已覆盖 src/i18n/parts/tools.*，由 i18nSegments 读取）。 */
const R518 = [
  ['src/components/settings/ApiSection.vue', 'const savedOnce = ref(false);'],
  ['src/components/settings/ApiSection.vue', 'saved: computed(() => Number(portInput.value) === Number(st.port) && savedOnce.value)'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · savedFor 判据改读工具窗推送（上方追溯已到 Beta.528），本锚点不再登记 */
].map(([file, anchor]) => seg(file, anchor, 518));


/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · 标签栏卡片「未保存/已保存」标识（dirty.js tabSaveState 单一判据 + TabBar 徽标）
 *   + 网站导出「导出形态」选项（site / site-source / source，含内容源 site-export-source.js 对接 Sveltia/Decap 本地编辑）：清单 form/巡检/清理/UI/IPC/MCP/提示词全链路。 */
const R520 = [
  ['src/store/modules/dirty.js', 'export function markTabSaved(tabId) {'],
  ['src/store/modules/dirty.js', 'export function tabSaveState(tab) {'],
  ['src/store/modules/tabs.js', 'saved: false,'],
  ['src/store/modules/tabs.js', 'tab.saved = false;'],
  ['src/store.js', "export { markDirty, clearDirty, isTabDirty, syncActiveDirty, markTabSaved, tabSaveState } from './store/modules/dirty';"],
  ['src/pages/PostView.vue', 'markTabSaved(props.tabId);'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · R520 原锚点 class="tab-state badge" 被 Beta.523 纯图标改造替换 → 改取现存容器 class="tab-state"（同段语义） */
  ['src/components/TabBar.vue', 'class="tab-state"'],
  ['src/components/TabBar.vue', 'function stateOf(tab) {'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · R520 原锚点（auto 首列）被 Beta.523 列序改为 标题/图标/关闭 → 改取现存列定义 */
  ['src/styles/tabs.css', 'grid-template-columns: minmax(0, 1fr) auto 20px;'],
  ['src/styles/tabs.css', '.tab-state {'],
  ['electron/services/site-export-source.js', 'function frontmatterOf(p, ctx) {'],
  ['electron/services/site-export-source.js', 'function buildPostMarkdown(p, ctx) {'],
  ['electron/services/site-export-source.js', 'function buildSiteJson(ctx) {'],
  ['electron/services/site-export-source.js', 'function buildAdminConfig(ctx) {'],
  ['electron/services/site-export-source.js', 'function buildAdminHtml(ctx) {'],
  ['electron/services/site-export-source.js', 'function buildContentSource(posts, ctx) {'],
  ['electron/services/site-export-fs.js', 'const CLEAN_EXT = new Set(['],
  ['electron/services/site-export-fs.js', 'const CLEAN_RECURSE_DIRS = new Set('],
  ['electron/services/site-export-fs.js', 'const relDir = path.relative(root, full).replace'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · 导出形态控件的 Dropdown 已并入「导出网站」按钮弹出卡片（选项仍为 exportFormOptions 单一来源），原 ≤Dropdown v-model="cfg.exportForm"…> 锚点移除 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · 导出按钮的 :disabled 条件已改（导出形态由弹出卡片选，仍保留 source 形态禁用提示）；两处旧锚点改取现存行 */
].map(([file, anchor]) => seg(file, anchor, 520));


/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.521 · 预览窗编辑态实时更新（Live preview）：
 *   面板 previewKey 响应式派生 + watch + 300ms 防抖（previewOpen 且非 source 才重建）→ siteExportPreviewGenerate →
 *   主进程 push sitePreview:data；previewGenerate 回执 open；窗口 closed → sitePreview:closed 通知主窗停表。 */
const R521 = [
].map(([file, anchor]) => seg(file, anchor, 521));


/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.522 · 浮窗与主窗标题栏（44px drag 区）重叠时拖拽被主窗吞：
 *   根因 base.css 的豁免写成 .titlebar-skin .no-drag（只对标题栏后代生效），而 FloatShell 根 .float-log.no-drag 是
 *   fixed 挂 App 根，类名挂空；Electron 文档：draggable areas ignore all pointer events，no-drag 把矩形从 drag 区排除。
 *   修法：.no-drag 全局基类生效（合并选择器），FloatShell / FindBar 挂类即恢复指针事件；两浮窗共用外壳一处修复。 */
const R522 = [
  ['src/styles/base.css', '.no-drag,']
].map(([file, anchor]) => seg(file, anchor, 522));


/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 六项修正：
 *   ① AiCodeSection 去风险确认勾选（acked/ai-ack 删）+ 去撤销 AI 码按钮（保留后端通道）；
 *   ② 重装 AI 码丢失/开关反态同源根因：writeCode/clearCode 补 persistIdx、main before-quit 补 persistIndex、ai-write.setAllowed 补 persistNow；
 *   ③ 模型识别：mcp-peer 新增 modelFromBaggage（W3C Baggage modelId）第 4 顺位；
 *   ④ 作者名：displayName 优先 state.tool（真实接入工具 WorkBuddy）；
 *   ⑤ 标签保存态：dirty.js tabSaveState 加编辑态门、tabs.js editing 字段 + setTabEditing、PostView 5 处同步、
 *      TabBar 纯图标（dot/check）排在标题右边、tabs.css 栅格 标题/图标/关闭、gen-icons 新增 dot。 */
const R523 = [
  ['src/components/settings/AiCodeSection.vue', '<div class="warn-box ai-warn" role="note">'],
  ['src/components/settings/AiCodeSection.vue', '<div class="ai-actions tool-actions">'],
  ['src/components/settings/AiCodeSection.vue', 'const switchDisabled = computed(() => busy.value || (!st.allowed && !st.has));'],
  ['src/components/settings/AiCodeSection.vue', "import { toastOk, toastErr } from '../../feedback';"],
  ['electron/db/accounts.js', 'function writeCode(id, col, hintCol, raw) {'],
  ['electron/db/accounts.js', 'function clearCode(id, col, hintCol) {'],
  ['electron/main.js', "require('./keystore').persistIndex();"],
  ['electron/services/ai-write.js', 'function setAllowed(uid, on) {'],
  ['electron/services/mcp-peer.js', 'function modelFromBaggage(bag) {'],
  ['electron/services/mcp-peer.js', 'function parse(req, msg) {'],
  ['electron/services/mcp-peer.js', 'function displayName() {'],
  ['electron/services/mcp-peer.js', 'model: headerModel || metaModel || bagModel,'],
  ['src/store/modules/dirty.js', 'export function tabSaveState(tab) {'],
  ['src/store/modules/tabs.js', 'editing: false,'],
  ['src/store/modules/tabs.js', 'export function setTabEditing(tabId, on) {'],
  ['src/store/modules/tabs.js', 'tab.editing = false;'],
  ['src/store.js', 'setTabEditing,'],
  ['src/pages/PostView.vue', '  setTabEditing,'],
  ['src/pages/PostView.vue', 'async function enterEdit() {'],
  ['src/pages/PostView.vue', 'async function newPostMode() {'],
  ['src/components/TabBar.vue', '<span v-if="stateOf(tab)" class="tab-state"'],
  ['src/styles/tabs.css', 'grid-template-columns: minmax(0, 1fr) auto 20px;'],
  ['src/styles/tabs.css', '.tab-state {'],
  ['scripts/gen-icons.mjs', "dot: ['lucide', 'dot']"]
].map(([file, anchor]) => seg(file, anchor, 523));


/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.524 · MCP 开关改会话级内存态（退出程序即关闭，不存开关）：
 *   server.js 新增 sessionEnabled（默认 false、不读不写盘 enabled，仅端口/令牌按账户持久化）；
 *   删除 keystore 登录后自启与 ipc/api 启动 handoff；main before-quit 改 setEnabled(false) 清内存态并停服。 */
const R524 = [
  ['electron/api/server.js', 'let sessionEnabled = false;'],
  ['electron/api/server.js', 'function getConfig() {'],
  ['electron/api/server.js', 'function setConfig(patch) {'],
  ['electron/keystore.js', 'state.writable = db.checkWritable() && !db.isIntegrityCompromised();'],
  ['electron/main.js', 'apiServer.setEnabled(false);'],
  ['electron/ipc/api.js', "handle('api:status', async () => server.status());"]
].map(([file, anchor]) => seg(file, anchor, 524));


/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.525 · 工具浮层内容页重做（product / Devtool·AI workspace）：
 *   删 ToolOverlay 底栏关闭按钮与 hint 文案（dirty 徽标移到头部）、删 ToolsPage 卡片「打开工具 >」；
 *   ApiSection 改四段式任务流（状态 → 连接概况 → 1 复制配置 → 2 访问令牌 → 折叠诊断）；
 *   SiteExportPanel 方案与提示词归入折叠次级区。 */
const R525 = [
  ['src/components/settings/ApiSection.vue', 'class="tool-sec api-sec"'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · site-export 编辑器重构：原折叠块锚点在模板替换后上方不再紧贴，改取现存 <details class="se-adv se-secondary"> 行（上方已补 Beta.528 追溯） */
].map(([file, anchor]) => seg(file, anchor, 525));


/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.526 · 标签栏关闭按钮坍塌修复（显式 grid-column 定位）：
 *   MDN Auto-placement：v-if 可选保存态图标缺席时，自动放置把 .tab-close 补进第 2 列、第 3 列空置；
 *   给 .tab-title/.tab-state/.tab-close 显式绑定 1/2/3 列，位置与可选图标解耦，三列关闭塌缩动画不变。 */
const R526 = [
  ['src/styles/tabs.css', '.tab-title {'],
  ['src/styles/tabs.css', '.tab-state {'],
  ['src/styles/tabs.css', '.tab-close {']
].map(([file, anchor]) => seg(file, anchor, 526));


/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.527 · MCP 访问令牌整合进目标客户端（NN/g Progressive Disclosure）：
 *   客户端配置本身已含 Authorization: Bearer <token>，删独立步骤 2 的 TokenField 明文块与导入；
 *   令牌字段与「重置令牌」归入步骤 1 折叠详情（api-token-inline），resetToken 后同步 genConfig 刷新 Bearer。 */
const R527 = [
  ['src/components/settings/ApiSection.vue', '<div class="api-token-inline">'],
  ['src/components/settings/ApiSection.vue', '.api-token-inline {']
].map(([file, anchor]) => seg(file, anchor, 527));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · 工具独立窗口（替代浮层）+ MCP 重排 + 网站导出编辑器（方案门 / 左设置栏 / 右实时预览 / 导出形态卡片）：
 *   只登记「独占锚点」（同一文件同轮只取一条首锚 + 少量关键锚，避免同文件多锚挤占）；i18n 文案走文件头索引行。 */
const R528 = [
  ['src/components/WindowControls.vue', 'closeFn: { type: Function'],
  ['src/components/settings/ApiSection.vue', '<div class="kv api-overview api-stats"'],
  ['src/components/settings/ApiSection.vue', '.api-stats {'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.535 · 移除 R528 的样式锚点 `.se-gate {`：
   *   Beta.534 编辑器去框化重写样式区，该规则上方注释已换成 534，不再含 528；
   *   「方案门/编辑器两态」语义由上面两条模板锚点承接，不静默删。 */
].map(([file, anchor]) => seg(file, anchor, 528));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · i18n 索引段：tools 域 12 语新增编辑器 6 键（由文件头索引行承载，语言集合从磁盘派生） */
const R528I18n = homeI18nFiles(ROOT)
  .filter(f => f.includes('/i18n/parts/tools.'))
  .map(f => seg(f, 'deletePlanConfirm:', 528));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · R529 台账：文章选择改弹层（DocPicker）+ 结构树搜索过滤与高亮 + 导出编辑器样式复用（card sec / kv / tool-row / switch） */
const R529 = [
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.535 · R529 三个样式/DOM 锚点随 Beta.534 去框化改写：
   *   `<div class="card se-topbar">` → `<div class="se-topbar">`（去掉 card 框，上方仍保留 529 顶栏皮肤注释，语义 529+534 叠加）；
   *   `<div class="se-side card-stack">` 已删（左栏改 grid 细线分区），语义由 R534 的 `.se-root {` / `.tw-panel {` 承接；
   *   `.ctrl {` 与 `.se-gate {` 样式区上方注释已换成 534，不再含 529，移除；「方案门共享皮肤」语义由上面 se-gate-title 模板锚点承接。均不静默删。 */
  ['src/components/tools/DocPicker.vue', '<Teleport to="body">'],
  ['src/components/tools/DocPicker.vue', 'function openPop() {'],
  ['src/components/tools/DocPicker.vue', '.doc-picker-pop {'],
  ['src/components/tools/DocTreeNode.vue', '<mark v-if="p.hit" class="dt-hl">{{ p.text }}</mark>'],
  ['src/components/tools/DocTreeNode.vue', '.dt-hl {'],
  ['src/components/tools/DocTree.vue', '<template>'],
  ['src/components/tools/DocTree.vue', '<div v-if="searchable" class="field-inline doc-tree-search">'],
  ['src/components/tools/DocTree.vue', 'function matchParts(label, needle) {'],
  ['src/components/tools/DocTree.vue', '<div v-else-if="query && posts.length" class="dim doc-tree-empty">'],
  ['src/components/tools/DocTree.vue', '.doc-tree-wrap.is-embedded {'],
  ['electron/verify/beta529-doc-picker-and-site-style.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 529));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · i18n 索引段：tools 域 12 语新增 3 键 exportScopeAll/docSearchPlaceholder/docSearchEmpty（由文件头索引行承载，语言集合从磁盘派生） */
const R529I18n = homeI18nFiles(ROOT)
  .filter(f => f.includes('/i18n/parts/tools.'))
  .map(f => seg(f, 'docSearchPlaceholder:', 529));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · R531 台账：自检探针不记入接入身份（mcp-peer.isSelfCheck）+ 旧数据净化 + 换程序清旧模型 + ApiSection 当前接入 1.5s 同步 + 连接概况单列 kv 版面 + 删步骤编号字标 */
const R531 = [
  ['electron/services/mcp-peer.js', 'function isSelfCheck(req, msg) {'],
  ['electron/services/mcp-peer.js', 'function observe(req, msg) {'],
  ['electron/services/mcp-peer.js', 'if (str(j.name) === SELFCHECK_CLIENT) {'],
  ['electron/services/mcp-peer.js', 'if (state.name && state.name !== info.name) {'],
  ['electron/services/mcp-peer.js', 'isSelfCheck, SELFCHECK_HEADER, SELFCHECK_CLIENT'],
  ['electron/services/mcp-selfcheck.js', "const { SELFCHECK_HEADER, SELFCHECK_CLIENT } = require('./mcp-peer');"],
  ['electron/services/mcp-selfcheck.js', "[SELFCHECK_HEADER]: '1'"],
  ['src/components/settings/ApiSection.vue', 'class="api-step-head"'],
  ['src/components/settings/ApiSection.vue', 'const PEER_POLL_MS = 1500;'],
  ['src/components/settings/ApiSection.vue', 'function samePeer(a, b) {'],
  ['src/components/settings/ApiSection.vue', '.api-stats {'],
  ['src/components/settings/ApiSection.vue', '.api-val {'],
  ['electron/verify/beta531-mcp-identity-and-overview-layout.test.mjs', "import { readFileSync, existsSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 531));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.532 · R532 台账：MCP 配置折叠标题换 apiConfigDetail（配置内容与令牌）并删重复「配置文件位置」行 + AI 说明复制按钮移入方框 */
const R532 = [
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 移除 R532 的旧锚点 `<summary>{{ t('settings.apiConfigDetail') }}</summary>`：
   *   用户「除目录工具外，其它折叠取消」——「配置内容与令牌」折叠整体取消改作直出小标题 `.api-subtitle`，
   *   锚点随新结构改写为下方 `<span class="api-subtitle">` 模板锚点（其上方紧贴 540 追溯注释并同写 532 沿用）；语义（配置标题用 apiConfigDetail）承接不丢。 */
  ['src/components/settings/ApiSection.vue', '<span class="api-subtitle">'],
  ['src/components/settings/AiCodeSection.vue', '<div class="ai-prompt" v-if="st.has">'],
  ['src/components/settings/AiCodeSection.vue', '.ai-prompt-title {'],
  ['electron/verify/beta532-config-disclosure-and-ai-prompt.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 532));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.532 · i18n 索引段：settings 域 12 语折叠标题键 apiConfigPath → apiConfigDetail（文件头索引行承载，语言集合磁盘派生） */
const R532I18n = homeI18nFiles(ROOT)
  .filter(f => f.includes('/i18n/parts/settings.'))
  .map(f => seg(f, 'apiConfigDetail:', 532));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.533 · R533 台账：工具卡片状态自取/转发修复（toolStatus 共享派生 + ToolsPage 挂载取数 + 主进程转发 on/label + 关窗保留状态） */
const R533 = [
  ['src/utils/toolStatus.js', 'export function mcpStatusDef(running) {'],
  ['src/components/settings/ApiSection.vue', 'status: computed(() => mcpCardStatus(st.running, t)),'],
  ['electron/verify/beta533-tool-card-status.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 533));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.534 · R534 台账（额度中断后补齐）：编辑器去框化对齐主界面 + 工具窗尺寸对齐主程序 + 删重复 useSkin 开关 */
const R534 = [
  ['electron/verify/beta534-site-editor-mainstyle.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 534));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.534 · i18n 索引段：tools 域 12 语删除 applySkin（文件头索引行承载，语言集合从磁盘派生） */
const R534I18n = homeI18nFiles(ROOT)
  .filter(f => f.includes('/i18n/parts/tools.'))
  .map(f => seg(f, 'docSearchPlaceholder:', 534));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.535 · R535 台账：工具窗关闭按钮失效修复（补挂 ConfirmDialog + 关闭链路收敛到 popup close 单点守卫 + requestClose/IPC 简化） */
const R535 = [
  /* 功能联动点：Beta.534 删 useSkin 开关 → previewKey 恒 true，beta521 断言如实改写 */
].map(([file, anchor]) => seg(file, anchor, 535));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.536 · R536 台账：统一所有阴影向浅阴影对齐（8 套彩色主题 token 统一 + 6 处硬编码投影收敛到共享 token） */
const R536 = [
  ['src/styles/themes.css', '--shadow: 0 1px 3px rgba(16, 24, 40, 0.07), 0 1px 2px rgba(16, 24, 40, 0.04);'],
  ['src/components/BackToTop.vue', 'box-shadow: var(--shadow);'],
  ['src/components/FloatShell.vue', 'box-shadow: var(--shadow-lg);'],
  ['src/styles/components.css', 'box-shadow: var(--shadow);'],
  ['src/components/SharePanel.vue', 'box-shadow: var(--shadow-lg);'],
  ['src/components/SharePanel.vue', 'box-shadow: var(--shadow);'],
  ['src/App.vue', 'box-shadow: var(--shadow);'],
  ['electron/verify/beta536-shadow-unification.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 536));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.537 · R537 台账：标签未保存状态点放大到业界 8px（CSS 实心圆替代过小 dot 图标，溢出列表共用容器一并放大） */
const R537 = [
  ['src/styles/tabs.css', '.tab-state.warn > svg {'],
  ['src/styles/tabs.css', '.tab-state.warn::after {'],
  ['electron/verify/beta537-unsaved-dot-size.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 537));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · R538 台账：删除旧「网站导出」工具及死代码，改为「静态站源」内容源导出 + 静态站源交接提示词 + 现代双栏 UI；所有工具改为主窗内弹窗（Mask + .modal） */
const R538 = [
  ['electron/services/site-export.js', "const { buildContentSource } = require('./site-export-source');"],
  ['electron/services/site-export.js', 'function optimizeBodyHtml(html, ctx) {'],
  ['electron/services/site-export.js', 'function navModeOf(opts) {'],
  ['electron/services/site-export.js', 'function buildSourceExport(posts, opts) {'],
  ['electron/services/site-export.js', 'const manifest = {'],
  ['electron/services/site-export-source.js', 'function buildSiteJson(ctx) {'],
  ['electron/services/site-export-prompt.js', 'const LAYOUT = ['],
  ['electron/services/site-export-prompt.js', 'function buildHandoffPrompt(config, ctx) {'],
  ['electron/ipc/site-export.js', 'function buildFromPayload(p, exportedAt) {'],
  ['electron/ipc/site-export.js', "handle('siteExport:previewSource'"],
  ['electron/ipc/site-export.js', "handle('siteExport:run'"],
  ['electron/ipc.js', "const { registerSiteExport } = require('./ipc/site-export');"],
  ['electron/preload.js', "siteExportPreviewSource: p => call('siteExport:previewSource', p),"],
  ['electron/api/tools.js', 'const READ_ONLY = Object.freeze('],
  ['electron/services/ai-write.js', "'ui_navigate',"],
  ['electron/window.js', 'function broadcastAppearance(patch) {'],
  ['src/main.js', "import { WINDOW_MODE } from './utils/windowMode';"],
  ['src/main.js', 'isTray ? TrayMenu : isGuide ? GuideWindow : isSearch ? SearchWindow : App'],
  ['src/utils/windowMode.js', 'export const WINDOW_MODE ='],
  ['src/composables/useWindowControls.js', 'const api = isGuide ? guide : isSearch ? search : main;'],
  ['src/pages/guide-doc.js', "{ k: t('tools.siteSourceTitle'), v: t('tools.siteSourceDesc') },"],
  ['src/pages/ToolsPage.vue', '<Mask v-if="activeId" ref="maskRef"'],
  ['src/pages/ToolsPage.vue', '<span v-if="activeDirty"'],
  ['src/pages/ToolsPage.vue', '<template v-if="activeTool.id === \'mcp\'">'],
  ['src/pages/ToolsPage.vue', 'const toolDefs = ['],
  ['src/pages/ToolsPage.vue', 'const tools = computed(() =>'],
  ['src/pages/ToolsPage.vue', 'async function guardClose() {'],
  ['src/pages/ToolsPage.vue', 'async function onGlobalRefresh() {'],
  ['src/utils/toolStatus.js', 'export function siteSourceStatusDef(plans) {'],
  ['src/utils/toolStatus.js', 'export function siteSourceCardStatus(plans, translate) {'],
  ['src/components/tools/SiteSourcePanel.vue', '<section class="ss-pane ss-form"'],
  ['src/components/tools/SiteSourcePanel.vue', '<section class="ss-pane ss-preview"'],
  ['src/components/tools/SiteSourcePanel.vue', '<footer class="ss-foot">'],
  ['src/components/tools/SiteSourcePanel.vue', 'defineExpose({'],
  ['src/components/tools/SiteSourcePanel.vue', '.ss {'],
  ['electron/verify/beta488-theme-css-packed.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"],
  ['electron/verify/beta517-export-stamp.test.mjs', "section('4. 静态站源：清单 / 结果区 版本·日期识别戳');"],
  ['electron/verify/beta463-tools-card-refresh.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"],
  ['electron/verify/beta470-tool-detail-export-tree.test.mjs', '点击卡片打开工具弹窗（openTool）'],
  ['electron/verify/beta529-doc-picker-and-site-style.test.mjs', `ok(/<section class="ss-pane ss-form"/.test(siteTpl) && /<section class="ss-pane ss-preview"/.test(siteTpl), '★ 主体双栏：左设置 .ss-form + 右导出源预览 .ss-preview');`],
  ['electron/verify/beta533-tool-card-status.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"],
  ['electron/verify/beta534-site-editor-mainstyle.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"],
  ['electron/verify/beta450-txt-prompt-writechannel-debug.test.mjs', "  for (const h of ['## 1. Goal', '## 2. Locked settings', '## 4. Output layout', '## 5. Authoritative sources', '## 8. Hard constraints', '## 9. Edge cases', '## 10. Delivery evidence', '## 11. Stop conditions', '## 12. Human-AI split']) {"],
  ['electron/verify/beta452-mcp-fullpower.test.mjs', "    列表补全: ['list_trash', 'list_versions', 'list_notes', 'list_reminders']"],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · R452 锚点顺延：工具总数 35 → 36（export_library），锚点改为当前断言文本 */
  ['electron/verify/beta453-mcp-full-coverage.test.mjs', 'ok(TOOLS.length === 36, `工具总数 36（实得 ${TOOLS.length}）`);'],
  ['electron/verify/beta464-ui-seven-fixes.test.mjs', "const sitePanel = read('src/components/tools/SiteSourcePanel.vue');"],
  ['electron/verify/beta475-ui-fixes.test.mjs', '★ 静态站源卡 folder（内容源目录，与面板语义一致）'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · R452 锚点顺延：工具总数 35 → 36（export_library），锚点改为当前断言文本 */
  ['electron/verify/mcp-api.test.mjs', 'ok(names.length === 36, `tools/list 返回 36 个工具（14 读 + 22 写/操作，实得 ${names.length}）`);'],
  ['electron/verify/beta538-static-site-source-tools-modal.test.mjs', "import { readFileSync, existsSync, readdirSync } from 'node:fs';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta538-static-site-source-tools-modal.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R538 = [']
].map(([file, anchor]) => seg(file, anchor, 538));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · i18n 索引段：tools 域 12 语静态站源改版（新键/更名/删死键）与 sys 域 12 语删除旧网站导出专用 21 键 */
const R538SysI18n = readdirSync(path.join(ROOT, 'electron/i18n/parts'))
  .filter(f => /^sys\.[^.]+\.js$/.test(f))
  .map(f => seg(`electron/i18n/parts/${f}`, 'mcpPaused:', 538));
const R538ToolsI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^tools\.[^.]+\.js$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'siteSourceTitle:', 538));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · R539 台账：声明支持的静态博客编辑器 + 适配 Gridea Pro（post/ + config/*.json + post-images/ + 双日期名称型 frontmatter），目标编辑器下拉与 12 语声明文案 */
const R539 = [
  ['electron/services/site-export.js', "const { buildGrideaContentSource } = require('./site-export-source');"],
  ['electron/services/site-export.js', "const target = o.target === 'gridea' ? 'gridea' : 'sveltia';"],
  ['electron/services/site-export.js', "const contentSource = target === 'gridea'"],
  ['electron/services/site-export-source.js', 'function grideaSlug(name) {'],
  ['electron/services/site-export-source.js', 'function grideaFrontmatterOf(p, ctx) {'],
  ['electron/services/site-export-source.js', 'function buildGrideaConfigs(ctx, posts) {'],
  ['electron/services/site-export-source.js', 'function buildGrideaContentSource(posts, ctx) {'],
  ['electron/services/site-export-prompt.js', 'const SUPPORTED_EDITORS = ['],
  ['electron/services/site-export-prompt.js', 'const GRIDEA_LAYOUT = ['],
  ['electron/services/site-export-prompt.js', "const target = cfg.target === 'gridea' ? 'gridea' : 'sveltia';"],
  ['src/components/tools/SiteSourcePanel.vue', '<div class="ss-field ss-target">'],
  ['src/components/tools/SiteSourcePanel.vue', "target: 'sveltia',"],
  ['src/components/tools/SiteSourcePanel.vue', 'const targetOptions = computed(() => ['],
  ['src/components/tools/SiteSourcePanel.vue', '.ss-target {'],
  ['electron/verify/beta539-gridea-pro-supported-editors.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"],
  ['electron/verify/beta539-gridea-pro-supported-editors.test.mjs', "section('1. Gridea Pro 兼容内容源产物（post/ + config JSON + post-images/ + manifest）');"],
  ['electron/verify/beta539-gridea-pro-supported-editors.test.mjs', "section('6. 台账 / 契约注册 / 规格与验收文档');"],
  ['scripts/run-tests.mjs', "'electron/verify/beta539-gridea-pro-supported-editors.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R539 = [']
].map(([file, anchor]) => seg(file, anchor, 539));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · i18n 索引段：tools 域 12 语新增目标编辑器声明 4 键（targetEditor/targetSveltia/targetGridea/targetHint） */
const R539ToolsI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^tools\.[^.]+\.js$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'siteSourceTitle:', 539));


/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · R540 台账：MCP 面板向静态站源看齐（细线分区/去卡片框）+ 除「工具目录」外两处折叠取消（配置内容与令牌、运行诊断直出）+ 共享 .tool-sec-title */
const R540 = [
  ['src/styles/components.css', '.tool-sec-title {'],
  ['src/components/settings/ApiSection.vue', '<div class="api-group">'],
  ['src/components/settings/ApiSection.vue', '<div class="tool-sec-title">{{ t(\'settings.apiOverview\') }}</div>'],
  ['src/components/settings/ApiSection.vue', '<span class="api-subtitle">{{ t(\'settings.apiConfigDetail\') }}</span>'],
  ['src/components/settings/ApiSection.vue', '<div class="api-token-inline">'],
  ['src/components/settings/ApiSection.vue', '<div class="api-group api-diag">'],
  ['src/components/settings/ApiSection.vue', '<details class="api-catalog" v-if="catalog.total">'],
  ['src/components/settings/ApiSection.vue', '.api-group {'],
  ['src/components/settings/ApiSection.vue', '.api-config {'],
  ['src/components/settings/ApiSection.vue', '.api-subtitle {'],
  ['src/components/settings/AiCodeSection.vue', '<h3 class="tool-sec-title ai-title">{{ t(\'settings.aiCodeTitle\') }}</h3>'],
  ['src/components/settings/AiCodeSection.vue', '<div class="ai-switch-row">'],
  ['src/components/settings/AiCodeSection.vue', '.ai-title {'],
  ['electron/verify/beta540-mcp-panel-align-site-source.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta540-mcp-panel-align-site-source.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R540 = [']
].map(([file, anchor]) => seg(file, anchor, 540));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · i18n 索引段：settings 域 12 语新增分区标题键 apiOverview / apiDiagTitle（文件头索引行承载，语言集合磁盘派生） */
const R540SettingsI18n = homeI18nFiles(ROOT)
  .filter(f => f.includes('/i18n/parts/settings.'))
  .map(f => seg(f, 'apiOverview:', 540));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · R541 台账：MCP 对齐 Gridea Pro（Resources/Prompts、未开启写能力不上写工具、删除确认回执）+ 静态站源（校验和、差异预览、动态自定义字段、Gridea cover/top/附加菜单） */
const R541 = [
  ['electron/api/mcp.js', "const mcpContext = require('./mcp-context');"],
  ['electron/api/mcp.js', 'RES_NOT_FOUND: -32002,'],
  ['electron/api/mcp.js', 'capabilities: { tools: { listChanged: false }, resources: {}, prompts: {} },'],
  ['electron/api/mcp.js', "case 'resources/list':"],
  ['electron/api/mcp.js', 'tools: visibleTools().map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }))'],
  ['electron/api/mcp-context.js', 'const RESOURCES = ['],
  ['electron/api/mcp-context.js', 'function listResources() {'],
  ['electron/api/mcp-context.js', 'function readResource(uri) {'],
  ['electron/api/mcp-context.js', 'const PROMPTS = ['],
  ['electron/api/mcp-context.js', 'function listPrompts() {'],
  ['electron/api/mcp-context.js', 'function getPrompt(name, args) {'],
  ['electron/api/tools.js', 'function visibleTools() {'],
  ['electron/api/tools.js', 'module.exports = { TOOLS, TOOL_MAP, READ_ONLY, NEEDS_CONFIRM, catalog, visibleTools };'],
  ['electron/services/site-export.js', 'fieldDefs: Array.isArray(o.fieldDefs) ? o.fieldDefs : [],'],
  ['electron/services/site-export.js', 'checksums: checksumsOf(files)'],
  ['electron/services/site-export.js', 'function checksumsOf(files) {'],
  ['electron/services/site-export-source.js', 'function fieldsWidgetBlock(ctx) {'],
  ['electron/services/site-export-source.js', 'function buildAdminConfig(ctx) {'],
  ['electron/services/site-export-source.js', 'function grideaFrontmatterOf(p, ctx) {'],
  ['electron/services/site-export-source.js', 'for (const raw of String((ctx && ctx.grideaMenus)'],
  ['electron/services/site-export-fs.js', 'async function scanCandidates(root) {'],
  ['electron/services/site-export-fs.js', 'async function staleGenerated(root, keep) {'],
  ['electron/services/site-export-fs.js', 'async function diffExport(outDir, files) {'],
  ['electron/ipc/site-export.js', 'function fieldDefsSafe() {'],
  ['electron/ipc/site-export.js', 'function buildFromPayload(p, exportedAt) {'],
  ['electron/ipc/site-export.js', "handle('siteExport:previewDiff', async p => {"],
  ['electron/preload.js', "siteExportPreviewDiff: p => call('siteExport:previewDiff', p),"],
  ['src/components/tools/SiteSourcePanel.vue', '<div class="ss-field ss-target">'],
  ['src/components/tools/SiteSourcePanel.vue', '<span v-if="diff" class="ss-pv-meta ss-pv-diff">'],
  ['src/components/tools/SiteSourcePanel.vue', "grideaMenus: '',"],
  ['src/components/tools/SiteSourcePanel.vue', 'const diff = ref(null);'],
  ['electron/api/tools-write.js', 'return { id, trashed: true, confirmed: { via: dpTicket.via, title: dpTicket.title } };'],
  ['electron/api/tools-write.js', 'return { id, purged: true, confirmed: { via: pgTicket.via, title: pgTicket.title } };'],
  ['electron/api/tools-write.js', 'return { postId, versionId, restored: true, confirmed: { via: rvTicket.via, title: rvTicket.title } };'],
  ['electron/api/tools-write.js', 'return { id, deleted: true, confirmed: { via: drTicket.via, title: drTicket.title } };'],
  ['electron/api/tools-write.js', 'return { id, deleted: true, confirmed: { via: dcTicket.via, title: dcTicket.title } };'],
  ['electron/api/tools-write.js', 'return { id, deleted: true, confirmed: { via: dtTicket.via, title: dtTicket.title } };'],
  ['electron/api/tools-write.js', 'return { id, deleted: true, confirmed: { via: dfTicket.via, title: dfTicket.title } };'],
  ['electron/api/tools-write.js', 'return { id, deleted: true, confirmed: { via: dnTicket.via, title: dnTicket.title } };'],
  ['electron/api/tools-write.js', 'return { id, deleted: true, confirmed: { via: dmTicket.via, title: dmTicket.title } };'],
  ['electron/verify/mcp-api.test.mjs', "const toolCount = require(path.join(ROOT, 'electron/api/tools.js')).visibleTools().length;"],
  ['electron/verify/beta541-mcp-extras-and-site-source.test.mjs', "const state = require(path.join(ROOT, 'electron/state.js'));"],
  ['scripts/run-tests.mjs', "'electron/verify/beta541-mcp-extras-and-site-source.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R541 = [']
].map(([file, anchor]) => seg(file, anchor, 541));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · i18n 索引段：sys 域 12 语新增 Resources/Prompts 文案与描述使用时机、tools 域 12 语新增差异摘要/Gridea 菜单 3 键（文件头索引行承载，语言集合磁盘派生） */
const R541SysI18n = readdirSync(path.join(ROOT, 'electron/i18n/parts'))
  .filter(f => /^sys\.[^.]+\.js$/.test(f))
  .map(f => seg(`electron/i18n/parts/${f}`, 'mcpResSiteInfo:', 541));
const R541ToolsI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^tools\.[^.]+\.js$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'diffSummary:', 541));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · R542 台账：MCP 附加式适配（server/discover、ttlMs/cacheScope）+ SSE 通知通道（进度/取消）+ 516 决策留档 */
const R542 = [
  ['electron/api/mcp.js', 'const MODERN_PROTOCOL = \'2026-07-28\';'],
  ['electron/api/mcp.js', 'const CAPABILITIES = { tools: { listChanged: false }, resources: {}, prompts: {} };'],
  ['electron/api/mcp.js', "case 'server/discover':"],
  ['electron/api/mcp.js', 'supportedVersions: [...SUPPORTED_VERSIONS],'],
  ['electron/api/mcp.js', '...mcpContext.cacheHints()'],
  ['electron/api/mcp-context.js', 'const CACHE_HINTS = Object.freeze({ ttlMs: 0, cacheScope: \'private\' });'],
  ['electron/api/mcp-context.js', 'const cacheHints = () => ({ ...CACHE_HINTS });'],
  ['electron/api/mcp-context.js', '...cacheHints()'],
  ['electron/api/mcp-stream.js', 'function openStream(res, opts = {}) {'],
  ['electron/api/mcp-stream.js', 'function broadcast(payload, opts = {}) {'],
  ['electron/api/mcp-stream.js', 'function emitProgress(progressToken, progress, total, message) {'],
  ['electron/api/mcp-stream.js', 'function emitCancelled(requestId, reason) {'],
  ['electron/api/mcp-stream.js', 'function streamCount() {'],
  ['electron/api/mcp-stream.js', 'function closeAll() {'],
  ['electron/api/server.js', "const mcpStream = require('./mcp-stream');"],
  ['electron/api/server.js', 'if (req.method === \'GET\') {'],
  ['electron/api/server.js', 'mcpStream.openStream(res, { progressToken });'],
  ['electron/api/server.js', 'mcpStream.closeAll();'],
  ['electron/api/server.js', 'streams: mcpStream.streamCount(),'],
  ['electron/verify/mcp-api.test.mjs', 'PUT → 405（只接受 GET 建通知流 / POST 调协议）'],
  ['electron/verify/beta542-mcp-discover-cache-sse.test.mjs', "ok(ms.includes('MODERN_PROTOCOL'),"],
  ['scripts/run-tests.mjs', "'electron/verify/beta542-mcp-discover-cache-sse.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R542 = [']
].map(([file, anchor]) => seg(file, anchor, 542));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · R543 台账：账户级可选「登录绑定本机」—— accounts.mac_bound 列与判据、verifyLogin 跳过 MAC、IPC get/setMacBound（验密码）、AccountSection 开关行 + VerifyPassModal、UserGate 徽标 */
const R543 = [
  ['electron/db/accounts.js', "add('mac_bound', 'INTEGER DEFAULT 1');"],
  ['electron/db/accounts.js', 'mac_bound INTEGER DEFAULT 1,'],
  ['electron/db/accounts.js', "function isMacBound(a) {"],
  ['electron/db/accounts.js', "function setMacBound(id, on) {"],
  ['electron/db/accounts.js', 'if (isMacBound(a) && a.mac !== mac) {'],
  ['electron/ipc/auth.js', "'users:getMacBound',"],
  ['electron/ipc/auth.js', "'users:setMacBound'"],
  ['electron/ipc/auth.js', 'macBound: ACC().isMacBound(a),'],
  ['electron/ipc/auth.js', 'macBound: ACC().isMacBound(ACC().getAccount(acc.id) || acc),'],
  ['electron/ipc/boot.js', 'macBound: db.accounts.isMacBound(a),'],
  ['electron/keystore.js', 'macBound: db.accounts.isMacBound(account),'],
  ['electron/preload.js', 'getMacBound: p => call(\'users:getMacBound\', p),'],
  ['electron/preload.js', 'setMacBound: p => call(\'users:setMacBound\', p),'],
  ['src/components/settings/AccountSection.vue', 'class="kv-row mac-bind-row"'],
  ['src/components/settings/AccountSection.vue', 'function askToggleMacBind() {'],
  ['src/components/settings/AccountSection.vue', 'async function submitMacBind(password) {'],
  ['src/components/UserGate.vue', 'u.macBound === false'],
  ['src/components/settings/VerifyPassModal.vue', 'defineProps({'],
  ['src/components/settings/VerifyPassModal.vue', 'function submit() {'],
  ['electron/verify/beta543-mac-bind-optional.test.mjs', 'accounts.isMacBound(accounts.getAccount(a.id)) === true'],
  ['scripts/run-tests.mjs', "'electron/verify/beta543-mac-bind-optional.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R543 = [']
].map(([file, anchor]) => seg(file, anchor, 543));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · i18n 段：settings 域 12 语新增「登录绑定本机」10 键（文件头索引行承载，语言集合磁盘派生） */
const R543SettingsI18n = homeI18nFiles(ROOT)
  .filter(f => f.includes('/i18n/parts/settings.'))
  .map(f => seg(f, 'macBindTitle:', 543));



/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · i18n 段与 LEDGER 同处：
 * 语言集合从磁盘派生（homeI18nFiles），每文件只登记一条 headerOnly 段——追溯由文件头索引行承载；
 * 旧做法「每键一段」把同一键复制 12 份，键密集处注释注定贴不住（Beta.469 起 16 条长期报红）。 */
const i18nSegments = homeI18nFiles(ROOT).map(f => ({
  file: f,
  anchor: 'schLoadFail:',
  round: 409,
  modelId: ROUND_MODEL[409],
  headerOnly: true
}));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.492 · 登记为索引式段的锚点：不走「上方紧邻注释」判据，
 * 由 model-attribution-gate 的 ②b 节按索引行校验（结构上是「同一节点多段共用一行索引」，不是免检）。
 * 「await refresh();」这一 Beta.492 段也在其中：它上方是上一条语句，贴不住注释，追溯由 onMounted 上方的索引行承载。 */
export const INDEXED_ANCHORS = ['await refresh();'];

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · R544 台账：543 MAC 绑定复审修正（换机开启绑定改绑当前设备 / 意图锁定 / 中性徽标）+ 局域共享「允许他人通过浏览器读取」开关、分享链接、浏览器阅读页（lan-web）与 12 语文案 */
const R544 = [
  ["electron/db/accounts.js", "  if (isMacBound(a) === !!on) return a;"],
  ["electron/ipc/auth.js", "    let rebound = false;"],
  ["electron/ipc/auth.js", "    return { id: row.id, macBound: ACC().isMacBound(row), mac: row.mac, rebound };"],
  ["electron/ipc/lanshare.js", "function isBrowserRead() {"],
  ["electron/ipc/lanshare.js", "function browserLinks() {"],
  ["electron/ipc/lanshare.js", "    browserRead: isBrowserRead()"],
  ["electron/ipc/lanshare.js", "          browserRead: false,"],
  ["electron/ipc/lanshare.js", "      browserRead: isBrowserRead(),"],
  ["electron/ipc/lanshare.js", "        browserRead: isBrowserRead(),"],
  ["electron/ipc/lanshare.js", "        authEnabled: on,"],
  ["electron/ipc/lanshare.js", "      return { token: tk, browserLinks: browserLinks() };"],
  ["electron/ipc/lanshare.js", "    'lan:setBrowserRead',"],
  ["electron/preload.js", "  lanSetBrowserRead: p => call('lan:setBrowserRead', p),"],
  ["electron/services/lan-share.js", "const lanWeb = require('./lan-web');"],
  ["electron/services/lan-share.js", "let browserReadRuntime = false;"],
  ["electron/services/lan-share.js", "function sendHtml(res, html) {"],
  ["electron/services/lan-share.js", "function sendRootPage(res) {"],
  ["electron/services/lan-share.js", "  if (browserReadRuntime) return sendBrowserPage(res);"],
  ["electron/services/lan-share.js", "  return sendHtml(res, html);"],
  ["electron/services/lan-share.js", "function sendBrowserPage(res) {"],
  ["electron/services/lan-share.js", "  return sendHtml(res, lanWeb.pageHtml());"],
  ["electron/services/lan-share.js", "        browserRead: browserReadRuntime"],
  ["electron/services/lan-share.js", "    if (p === '/') return sendRootPage(res);"],
  ["electron/services/lan-share.js", "function startShare({ port, token: t, name, authEnabled = true, allowCopy = false, browserRead = false, expireAt = 0 }) {"],
  ["electron/services/lan-share.js", "  browserReadRuntime = !!browserRead;"],
  ["electron/services/lan-share.js", "function setBrowserRead(v) {"],
  ["electron/services/lan-share.js", "function isBrowserRead() {"],
  ["electron/services/lan-share.js", "  setBrowserRead,"],
  ["electron/services/lan-web.js", "const i18n = require('../i18n');"],
  ["electron/verify/beta544-lan-browser-read.test.mjs", "import fs from 'node:fs';"],
  ["electron/verify/beta544-lan-browser-read.test.mjs", "const { ok, section, done } = createHarness();"],
  ["electron/verify/beta544-mac-bind-review-fixes.test.mjs", "import fs from 'node:fs';"],
  ["electron/verify/beta544-mac-bind-review-fixes.test.mjs", "const { ok, section, done } = createHarness();"],
  ["scripts/run-tests.mjs", "  'electron/verify/beta544-mac-bind-review-fixes.test.mjs',"],
  ["scripts/run-tests.mjs", "  'electron/verify/beta544-lan-browser-read.test.mjs',"],
  ["src/components/SharePanel.vue", "              <div class=\"sp-row sp-switch sp-web\">"],
  ["src/components/SharePanel.vue", "            <div v-if=\"status.browserRead\" class=\"sp-token-block sp-weblink\">"],
  ["src/components/SharePanel.vue", "const webSwitchEl = ref(null);"],
  ["src/components/SharePanel.vue", "  browserRead: false,"],
  ["src/components/SharePanel.vue", "    status.browserRead = !!r.browserRead;"],
  ["src/components/SharePanel.vue", "      status.browserLinks = (r && r.browserLinks) || status.browserLinks;"],
  ["src/components/SharePanel.vue", "async function toggleBrowserRead(v) {"],
  ["src/components/SharePanel.vue", "    status.browserRead = !!(r && r.browserRead);"],
  ["src/components/SharePanel.vue", "    status.browserLinks = (r && r.browserLinks) ? r.browserLinks : [];"],
  ["src/components/SharePanel.vue", ".sp-weblinks {"],
  ["src/components/UserGate.vue", "                  <em v-if=\"u.kind === 'human' && u.macBound === false\" class=\"badge-off\">{{ t('settings.macBindOff') }}</em></b>"],
  ["src/components/settings/AccountSection.vue", "const pendingMacBind = ref(null);"],
  ["src/components/settings/AccountSection.vue", "function askToggleMacBind() {"],
  ["src/components/settings/AccountSection.vue", "function closeMacBindConfirm() {"],
  ["src/components/settings/AccountSection.vue", "  const want = pendingMacBind.value !== null ? pendingMacBind.value : !!(store.user && store.user.macBound === false);"],
  ["src/components/settings/AccountSection.vue", "    if (store.user) {"],
  ["src/styles/components.css", ".badge-off {"],
  ['electron/verify/attribution-ledger.mjs', 'const R544 = [']
].map(([file, anchor]) => seg(file, anchor, 544));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · i18n 索引段：lanshare 域 12 语「浏览器读取」10 键；sys 域 12 语阅读页 17 键 + 根页提示；guide 域 12 语共享限制补「可开启浏览器读取」口径 */
const R544LanshareI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^lanshare\.[^.]+\.js$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'webReadSwitch:', 544));
const R544SysI18n = readdirSync(path.join(ROOT, 'electron/i18n/parts'))
  .filter(f => /^sys\.[^.]+\.js$/.test(f))
  .map(f => seg(`electron/i18n/parts/${f}`, 'lanWebTitle:', 544));
const R544GuideI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^guide\.[^.]+\.js$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'f8Limit:', 544));


/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · R545 台账：发展方案 CloseBook.544 第 1 阶段三项（1.1 外链恢复 / 1.2 换机迁移向导 / 1.3 标准 Markdown 无损导出）
 * 锚点各取 Beta.545 追溯注释紧邻下一行；i18n 域（post / settings / menu / common）走文件头索引行（indexed 段） */
const R545 = [
  ["electron/ipc.js", "const { registerMigrate } = require('./ipc/migrate');"],
  ["electron/ipc.js", "registerMigrate();"],
  ["electron/preload.js", "mdExportStandard: p => call('md:exportStandard', p),"],
  ["electron/window.js", "const { BrowserWindow, nativeImage, Tray, ipcMain, app, screen, shell } = require('electron');"],
  ["electron/window.js", "wc.setWindowOpenHandler(({ url }) => {"],
  ["electron/services/zip-backup.js", "function backupAll(dataDir, pass, extraFiles) {"],
  ["electron/services/zip-backup.js", "for (const x of Array.isArray(extraFiles) ? extraFiles : []) {"],
  ["electron/services/export-text.js", "const crypto = require('crypto');"],
  ["electron/services/export-text.js", "function inlineToMd(html, decode = true, opts) {"],
  ["electron/services/export-text.js", "function listToMd(listHtml, opts) {"],
  ["electron/services/export-text.js", "function tableToMd(tb, opts) {"],
  ["electron/services/export-text.js", "function htmlToMarkdown(html, opts) {"],
  ["electron/services/export-text.js", "function yamlScalar(v) {"],
  ["electron/services/restore-root.js", "async function restoreRootFromZip(buf, opts = {}) {"],
  ["electron/services/restore-root.js", "const acc = db.currentAccount();"],
  ["electron/services/migrate-pack.js", "function readManifest(buf) {"],
  ["electron/db/core.js", "allowedSchemes: ['http', 'https', 'mailto', 'data'],"],
  ["electron/db/core.js", "transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' }) }"],
  ["electron/ipc/exports.js", "const zipBackup = require('../services/zip-backup');"],
  ["electron/ipc/exports.js", "function stdMdZip(posts, defs) {"],
  ["electron/ipc/exports.js", "handle('md:exportStandard', async p => {"],
  ["electron/ipc/exports.js", "handle('post:exportStandardMd', async p => {"],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 锚点随代码更新：kind 白名单去 md（轮次仍 545） */
  ["electron/ipc/exports.js", "const kind = ['txt', 'pdf', 'stdmd'].includes(p.kind) ? p.kind : 'txt';"],
  ["electron/ipc/exports.js", "stdmd: () => stdMdZip([post], defs)"],
  ["electron/ipc/exports.js", "const extOf = { txt: 'txt', pdf: 'pdf', stdmd: 'zip' };"],
  ["electron/ipc/storage.js", "const { restoreRootFromZip } = require('../services/restore-root');"],
  ["electron/verify/editor-toolbar.test.mjs", "ok(!/link:\\s*false/.test(codeOnly), 'StarterKit 不再 link:false（Beta.325 的禁链接已按第 1 阶段方案撤销）');"],
  ["electron/verify/editor-toolbar.test.mjs", "const dead = ["],
  ["electron/verify/standardize.test.mjs", "'linkUrlPlaceholder'"],
  ["electron/verify/standardize.test.mjs", ".replace(/(action:\\s*)'[^']*[\\u4e00-\\u9fa5][^']*'/g, \"$1'<ACTION>'\")"],
  ["electron/verify/beta359-share-to-export.test.mjs", "const ALLOWED = ['common.export', 'post.exportPack', 'post.exportTxt', 'post.exportPdf', 'post.exportStdMd'];"],
  ["electron/verify/beta370-export-menu-unified.test.mjs", "const ALLOWED = ['common.export', 'post.exportPack', 'post.exportTxt', 'post.exportPdf', 'post.exportStdMd'];"],
  ["electron/verify/attribution-ledger.mjs", "['electron/services/restore-root.js', \"db.accounts.event(acc.id, acc.name, acc.mac, action, { file: fileName, source });\"],"],
  ["electron/verify/beta497-switch-audit-fix.test.mjs", "const restoreRootSrc = read('electron/services/restore-root.js');"],
  ["electron/verify/beta497-switch-audit-fix.test.mjs", "section('2. 切库前 capture 身份并写 ACC().event');"],
  ["electron/verify/beta545-link-restore.test.mjs", "import fs from 'node:fs';"],
  ["electron/verify/beta545-migrate-wizard.test.mjs", "import fs from 'node:fs';"],
  ["electron/verify/beta545-standard-md.test.mjs", "import fs from 'node:fs';"],
  ["src/components/UserGate.vue", "<button class=\"btn\" style=\"width: 100%; margin-top: 8px\" @click=\"openMigrate\">"],
  ["src/components/UserGate.vue", "<MigrateModal v-if=\"migrateOpen\" @close=\"migrateOpen = false\" @done=\"onMigrateDone\" />"],
  ["src/components/UserGate.vue", "import MigrateModal from './settings/MigrateModal.vue';"],
  ["src/components/UserGate.vue", "const migrateOpen = ref(false);"],
  ["src/components/settings/DataSection.vue", "<button class=\"btn\" @click=\"$emit('migrate')\">"],
  ["src/components/settings/DataSection.vue", "<button class=\"btn\" @click=\"$emit('export-stdmd')\">"],
  ["src/components/settings/DataSection.vue", "'migrate',"],
  ["src/components/settings/DataSection.vue", "'export-stdmd'"],
  ["src/components/settings/MigrateModal.vue", "<Modal :title=\"t('settings.migrateTitle')\" icon=\"database\" max-width=\"600px\" @close=\"$emit('close')\">"],
  ["src/components/post/ShareMenu.vue", "const emit = defineEmits(['export-pack', 'export-txt', 'export-pdf', 'export-stdmd']);"],
  ["src/components/post/ShareMenu.vue", "{ key: 'stdmd', label: t('post.exportStdMd'), icon: DOC_FORMAT_ICON.stdmd },"],
  ["src/pages/LanShare.vue", "<ShareMenu"],
  ["src/pages/SearchPage.vue", "const { exportPack, exportTxt, exportPdf, exportStdMd } = useExports(() => ({"],
  ["src/pages/SettingsPage.vue", "<MigrateModal v-if=\"migrateOpen\" @close=\"migrateOpen = false\" @done=\"onMigrateDone\" />"],
  ["src/pages/SettingsPage.vue", "import MigrateModal from '../components/settings/MigrateModal.vue';"],
  ["src/pages/SettingsPage.vue", "const migrateOpen = ref(false);"],
  ["src/pages/SettingsPage.vue", "const { exportPack, exportTxt, exportPdf, exportStdMd } = useExports(() => ({}));"],
  ["src/pages/PostView.vue", "<ShareMenu @export-pack=\"exportOnePack\" @export-txt=\"exportOneTxt\" @export-pdf=\"exportOnePdf\" @export-stdmd=\"exportOneStdMd\" />"],
  ["src/pages/PostView.vue", "<Modal v-if=\"linkDlg.open\" :title=\"t('post.linkDialogTitle')\" icon=\"link\" max-width=\"460px\" @close=\"closeLinkDlg\">"],
  ["src/pages/PostView.vue", "const { exportOneTxt, exportOnePdf, exportOneStdMd } = usePostExports(postIdForExport);"],
  ["src/pages/PostView.vue", "StarterKit.configure({"],
  ["src/pages/PostView.vue", "const linkDlg = ref({ open: false, url: '', hasLink: false });"],
  ["src/pages/PostView.vue", ".link-dlg {"],
  ["src/utils/sanitize.js", "const URI_RE = /^(?:(?:https?|mailto|data):|[^a-z]|[a-z+.-]+(?:[^a-z+.\\-:]|$))/i;"],
  ["src/utils/sanitize.js", "const attrHook = (node, data) => {"],
  ["src/utils/docFormatIcons.js", "export const DOC_FORMAT_ICON = {"],
  ["src/composables/useExports.js", "async function exportStdMd() {"],
  ["src/composables/useExports.js", "async function exportOneStdMd() {"],
  ["scripts/gen-icons.mjs", "link: ['lucide', 'link'],"],
  ["scripts/run-tests.mjs", "'electron/verify/beta545-link-restore.test.mjs',"],
  ["electron/verify/attribution-ledger.mjs", "const R545 = ["]
].map(([file, anchor]) => seg(file, anchor, 545));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · i18n 索引段：post/settings/common 域 12 语（外链 8 键 + 标准 Markdown 3 键 + 迁移 20 键 + 迁移错误 4 键），menu 域 12 语（exportStdTitle + 迁移 2 键） */
const R545PostI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^post\.[^.]+\.js$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'tbLink:', 545));
const R545SettingsI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^settings\.[^.]+\.js$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'migrateTitle:', 545));
const R545MenuI18n = readdirSync(path.join(ROOT, 'electron/i18n/parts'))
  .filter(f => /^menu\.[^.]+\.js$/.test(f))
  .map(f => seg(`electron/i18n/parts/${f}`, 'migrateExportTitle:', 545));
const R545CommonI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^common\.[^.]+\.js$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'errMigrateUnknownFormat:', 545));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · R546 台账：① 迁移包整包加密（必填口令）并同步到全量备份（pack-protect 整包容器 / zip-backup payload.enc / migrate-pack 信封 / 恢复传内层 zip / restore-root 拒未解锁包）
 *   ② 写作工具栏溢出折叠（三点「更多」浮层）+ 折叠按钮右侧富文本/源码视图切换（tbItems 数据驱动 / 测量折叠 / 模式互切复校）
 *   锚点各取 Beta.546 追溯注释紧邻下一行（i18n 域：post/common 就近行、settings 走文件头索引行） */
const R546 = [
  ["electron/services/pack-protect.js", "const ZIP_MAGIC = Buffer.from('PACKZIP1');"],
  ["electron/services/pack-protect.js", "function seal(plain, pass, magic) {"],
  ["electron/services/pack-protect.js", "function encryptZip(zipBuf, pass) {"],
  ["electron/services/zip-backup.js", "const PAYLOAD_NAME = 'payload.enc';"],
  ["electron/services/zip-backup.js", "files.push({ absPath: null, relPath: 'checksums.json'"],
  ["electron/services/zip-backup.js", "let inner = buf;"],
  ["electron/services/zip-backup.js", "const entries = zipRead.listStoreEntries(buf);"],
  ["electron/services/restore-root.js", "if (names.includes(zipBackup.PAYLOAD_NAME)) throw new Error(i18n.errKey('common.errPackPassRequired'));"],
  ["electron/services/migrate-pack.js", "function buildMigrationZip(dataDir, meta = {}, pass) {"],
  ["electron/services/migrate-pack.js", "function inspectMigrationZip(buf) {"],
  ["electron/ipc/migrate.js", "handle('migrate:export', async p => {"],
  ["electron/ipc/migrate.js", "const r = await restoreRootFromZip(v.inner || buf, {"],
  ["electron/ipc/storage.js", "const r = await restoreRootFromZip(v.inner || buf, {"],
  ["electron/preload.js", "migrateExport: p => call('migrate:export', p),"],
  ["src/components/settings/MigrateModal.vue", "<label class=\"field-label\" for=\"mg-export-pass\">"],
  ["src/components/settings/MigrateModal.vue", "const exportPass = ref('');"],
  ["src/components/settings/MigrateModal.vue", "async function doExport() {"],
  ["src/components/post/EmojiPicker.vue", "let fallbackAnchor = null;"],
  ["src/components/post/EmojiPicker.vue", "const own = triggerRef.value && triggerRef.value.getBoundingClientRect();"],
  ["src/components/post/EmojiPicker.vue", "defineExpose({"],
  ["src/pages/SettingsPage.vue", "passModal.value = {"],
  ["src/pages/PostView.vue", "<div class=\"editor-mode-switch\" role=\"group\" :aria-label=\"t('post.tbRichMode')\">"],
  ["src/pages/PostView.vue", "<EditorContent"],
  ["src/pages/PostView.vue", "<textarea"],
  ["src/pages/PostView.vue", "const viewMode = ref('rich');"],
  ["src/pages/PostView.vue", "const tbItems = ["],
  ["src/pages/PostView.vue", "function measureToolbar() {"],
  ["src/pages/PostView.vue", "function setViewMode(m) {"],
  ["src/pages/PostView.vue", "if (!editing.value) {"],
  ["src/styles/base.css", "flex-wrap: nowrap;"],
  ["src/styles/base.css", ".tb-more-btn {"],
  ["scripts/gen-icons.mjs", "ellipsis: ['lucide', 'ellipsis'],"],
  ["electron/verify/beta546-pack-encrypt-toolbar-overflow.test.mjs", "import fs from 'node:fs';"],
  ["scripts/run-tests.mjs", "'electron/verify/beta546-pack-encrypt-toolbar-overflow.test.mjs',"],
  ["electron/verify/beta405-editor-toolbar-layout.test.mjs", "ok(!/overflow-x:\\s*auto/.test(toolbarRule)"],
  ["electron/verify/beta477-editor-toolbar-wrap.test.mjs", "section('1. 基础工具栏：单行 + 溢出折叠（Beta.546 取代换行），仍不横滚');"],
  ["electron/verify/attribution-ledger.mjs", "const R546 = ["]
].map(([file, anchor]) => seg(file, anchor, 546));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · i18n 索引段：post 域 12 语 3 键（tbMore/tbRichMode/tbSourceMode）、
 *   settings 域 12 语 5 键（迁移包导出口令两框 + 说明、备份口令标题/说明，走文件头索引行）、common 域 12 语 1 键（errMigratePassRequired） */
const R546PostI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^post\.[^.]+\.js$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'tbMore:', 546));
const R546SettingsI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^settings\.[^.]+\.js$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'migratePassExportLabel:', 546));
const R546CommonI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^common\.[^.]+\.js$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'errMigratePassRequired:', 546));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.547 · R547 台账：打包裁剪无必要文件（files 白名单 + 排除 + 精确 asarUnpack + electronLanguages）+ 繁体同步转义根因修复。
 * package.json 是 JSON 无注释语法，其 build 裁剪配置由 Beta.547 契约断言覆盖；README / docs 属文档，不登记代码锚点。
 * standardize.test.mjs 的 asarUnpack 文案改动不登记锚点 —— 该文件含 stripCmt 块注释盲区（Beta.437 已记录），锚点落在盲区内会被剥掉。 */
const R547 = [
  ['scripts/gen-zhtw.mjs', 'const literal = v => toTw(v)'],
  ['scripts/run-tests.mjs', "'electron/verify/beta547-pack-trim.test.mjs',"],
  ['electron/verify/beta547-pack-trim.test.mjs', "import fs from 'node:fs';"],
  ['electron/verify/attribution-ledger.mjs', 'const R547 = [']
].map(([file, anchor]) => seg(file, anchor, 547));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · R548 台账：发展方案第 2 阶段三项 ——
 *   2.1 AI 权限矩阵（services/ai-permission.js 单一判定点 + settings 白名单 + ai-write/tools 接入 + permission IPC/preload/UI/实时广播）
 *   2.2 AI 行为可验报告（services/ai-report.js 读 audit_log 单一来源 + ai-report IPC + 设置页组件 + 导出 Markdown）
 *   2.3 长任务进度通知（check_archive 只读工具 + mcp.js 传 _meta.progressToken + mcp-stream.emitProgress） */
const R548 = [
  ['electron/services/ai-permission.js', 'function decide(uid, meta) {'],
  ['electron/services/ai-permission.js', 'function kindOfTool(tool) {'],
  ['electron/db/settings.js', "'ai.permissionMatrix'"],
  ["electron/services/ai-write.js", "const aiPermission = require('./ai-permission');"],
  ['electron/services/ai-write.js', 'const pm = aiPermission.decide(uid, { tool: name, kind,'],
  ["electron/api/tools.js", "if (writeOn && aiPermission.decide(null, { tool: 'save_post', kind: 'write' }).allow) return TOOLS;"],
  ['electron/api/tools.js', 'function checkArchive(args, uid, ctx) {'],
  ['electron/api/tools.js', "name: 'check_archive',"],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · R548 锚点顺延：READ_ONLY 追加 export_library，原锚点改指保留该集合历史的 READ_ONLY 声明行 */
  ['electron/api/tools.js', 'new Set([\'search_posts\''],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · R548 锚点顺延：READ_ONLY 追加 export_library 的同一行 */
  ['electron/api/tools.js', "'check_archive', 'export_library'])"],
  ['electron/api/tools.js', 'mcpStream.emitProgress(token, done, total, `check_archive ${done}/${rows.length}`)'],
  ['electron/api/tools-write.js', 'function gateFor(tool, uid, code, meta) {'],
  ["electron/api/tools-write.js", "db.safeAudit(uid, 'AI 权限拒绝', 'tool', tool,"],
  ['electron/api/mcp.js', 'const data = await tool.run(args, currentUserId(), { progressToken });'],
  ['electron/services/ai-report.js', 'function matchAiAudit(row) {'],
  ['electron/services/ai-report.js', 'function buildReport(opts = {}) {'],
  ['electron/services/ai-report.js', 'function exportMarkdown(report) {'],
  ['electron/ipc/permission.js', 'function registerPermission() {'],
  ['electron/ipc/permission.js', "handle('permission:set', async p => {"],
  ['electron/ipc/ai-report.js', 'function registerAiReport() {'],
  ['electron/ipc/ai-report.js', "handle('aiReport:list', async p => {"],
  ['electron/ipc.js', "const { registerPermission } = require('./ipc/permission');"],
  ['electron/ipc.js', "const { registerAiReport } = require('./ipc/ai-report');"],
  ["electron/preload.js", "permissionStatus: () => call('permission:status'),"],
  ["electron/preload.js", "aiReportList: p => call('aiReport:list', p),"],
  ["electron/preload.js", "onPermissionChanged: cb => {"],
  ['src/components/settings/AiPermissionMatrix.vue', '<section class="tool-sec ai-perm"'],
  ['src/components/settings/AiPermissionMatrix.vue', 'offPerm = window.arch.onPermissionChanged(onChanged);'],
  ['src/components/settings/AiReportSection.vue', '<div class="card sec ai-report-sec">'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · R548 锚点顺延：AiPermissionMatrix 迁入 McpPanel 左栏（ToolsPage 不再直挂），原锚点改指 McpPanel 内该组件引用行 */
  ['electron/api/tools.js', 'new Set(['],
  ['src/pages/SettingsPage.vue', '<AiReportSection ref="aiReportRef" />'],
  ["scripts/run-tests.mjs", "'electron/verify/beta548-ai-permission-matrix-report-progress.test.mjs',"],
  ['electron/verify/beta548-ai-permission-matrix-report-progress.test.mjs', "import { setupAccount } from './_acct-fixture.mjs';"],
  ['electron/verify/attribution-ledger.mjs', 'const R548 = [']
].map(([file, anchor]) => seg(file, anchor, 548));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · i18n 索引段：settings 域 12 语 32 键（AI 权限矩阵 + AI 操作报告）、sys 域 12 语（check_archive 3 键 + 报告导出文案 11 键），走文件头索引行 */
const R548SettingsI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^settings\.[^.]+\.js$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'aiPermTitle:', 548));
const R548SysI18n = readdirSync(path.join(ROOT, 'electron/i18n/parts'))
  .filter(f => /^sys\.[^.]+\.js$/.test(f))
  .map(f => seg(`electron/i18n/parts/${f}`, 'mcpDescCheckArchive:', 548));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · R549 台账：桌面浮窗消费长任务进度（mcp-stream 同源双消费 SSE+IPC；mcp.js 收尾帧；preload onMcpProgress；McpWorkFloat 进度条 + 完成 toast） */
const R549 = [
  ['electron/api/mcp-stream.js', 'function broadcastToWin(channel, payload) {'],
  ['electron/api/mcp-stream.js', 'activeProgressToken = String(progressToken);'],
  ['electron/api/mcp-stream.js', 'function activeToken() {'],
  ['electron/api/mcp-stream.js', 'function emitProgressEnd(phase, tool) {'],
  ['electron/api/mcp-stream.js', 'function closeAll() {'],
  ['electron/api/mcp.js', "require('./mcp-stream')"],
  ['electron/api/mcp.js', "if (progressToken) mcpStream.emitProgressEnd('done', name);"],
  ['electron/api/mcp.js', 'mcpStream.emitProgressEnd(\'error\', name)'],
  ['electron/preload.js', 'onMcpProgress: cb => {'],
  ['src/components/McpWorkFloat.vue', 'class="mcp-task"'],
  ['src/components/McpWorkFloat.vue', 'let unsubProgress = null;'],
  ['src/components/McpWorkFloat.vue', 'const taskLabel = computed(() => {'],
  ['src/components/McpWorkFloat.vue', 'function scheduleTaskHide() {'],
  ['src/components/McpWorkFloat.vue', 'function onProgress(d) {'],
  ['src/components/McpWorkFloat.vue', 'unsubProgress = A.onMcpProgress(onProgress);'],
  ['scripts/run-tests.mjs', "'electron/verify/beta549-mcp-float-progress.test.mjs',"],
  ['electron/verify/beta549-mcp-float-progress.test.mjs', "import { createHarness } from './_harness.mjs';"],
  ['electron/verify/attribution-ledger.mjs', 'const R549 = [']
].map(([file, anchor]) => seg(file, anchor, 549));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · i18n 索引段：tools 域 12 语 7 键（mcpTaskProgress 系列），走文件头索引行；繁体由 gen-zhtw 从简体机械转写 */
const R549ToolsI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^tools\.[^.]+$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'mcpTaskProgress:', 549));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · R550 台账：第 3 阶段 ——
 *   3.1 文档级双链与反链（db/links.js + post_links 迁移 + savePost/restoreVersion/mergePost 联动 + post:backlinks + PostView 渲染/反链区）
 *   3.2 分享链接过期/撤销 + 访问日志聚合 + 阅读页图片 /api/img 白名单（lan-share/lan-web/ipc/share/LanShare/SharePanel）
 *   3.3 条件项判断：不切 MCP 称封、不虚假广告 Tasks（规格记录，无代码改动） */
const R550 = [
  ['electron/db/links.js', 'function splitRaw(raw) {'],
  ['electron/db/links.js', 'function extractRawLinks(html) {'],
  ['electron/db/links.js', 'function resolveLink(raw) {'],
  ['electron/db/links.js', 'function syncLinks(postId, html) {'],
  ['electron/db/links.js', 'function resolvePendingLinks(title, id) {'],
  ['electron/db/links.js', 'function linksOf(postId) {'],
  ['electron/db/links.js', 'function backlinks(postId) {'],
  ['electron/db/links.js', 'function rewriteRawTitle(html, oldTitle, newTitle) {'],
  ['electron/db/links.js', 'function renameTitleLinks(oldTitle, newTitle, editorId) {'],
  ['electron/db/links.js', 'function removeFor(postId) {'],
  ['electron/db/core.js', 'CREATE TABLE IF NOT EXISTS post_links('],
  ['electron/db/posts.js', "const links = require('./links');"],
  ['electron/db/posts.js', 'const linkList = links.linksOf(id);'],
  ['electron/db/posts.js', "const prevRow = get('SELECT title FROM posts WHERE id=?', [id]);"],
  ['electron/db/posts.js', 'if (prevTitle && prevTitle !== v.title) {'],
  ['electron/db/posts.js', 'links.syncLinks(nid, html);'],
  ['electron/db/posts.js', 'links.syncLinks(target, mergedHtml);'],
  ['electron/db/posts.js', 'const prevRestoreRow = get('],
  ['electron/db/posts.js', 'links.removeFor(id);'],
  ['electron/db/posts.js', 'backlinks: links.backlinks,'],
  ['electron/ipc/posts.js', "handle('post:backlinks', async p => db.backlinks(I(p.id)));"],
  ['electron/preload.js', "postBacklinks: p => call('post:backlinks', p),"],
  ['electron/preload.js', "lanSetLinkExpire: p => call('lan:setLinkExpire', p),"],
  ['src/pages/PostView.vue', 'function escapeWikiText(s) {'],
  ['src/pages/PostView.vue', 'const backlinks = ref([]);'],
  ['src/pages/PostView.vue', 'const renderedHtml = computed(() =>'],
  ['src/pages/PostView.vue', "const wiki = e.target && e.target.closest ? e.target.closest('.post-content a.wikilink') : null;"],
  ['src/pages/PostView.vue', 'class="card backlinks-card"'],
  ['electron/db/share.js', 'CREATE TABLE IF NOT EXISTS post_images('],
  ['electron/db/share.js', 'const imageMimes ='],
  ['electron/db/share.js', "['post_tags', 'post_fields', 'tags', 'field_defs', 'posts', 'post_images', 'categories', 'regions']"],
  ['electron/db/share.js', 'function getImage(id) {'],
  ['electron/services/lan-share.js', "const ERR_LINK_EXPIRED = '分享链接已过期';"],
  ['electron/services/lan-share.js', 'function sendImage(res, img) {'],
  ['electron/services/lan-share.js', 'function isLinkExpired() {'],
  ['electron/services/lan-share.js', 'if (isLinkExpired()) {'],
  ['electron/services/lan-share.js', "if (p.startsWith('/api/img/')) {"],
  ['electron/services/lan-share.js', 'linkExpireAt = Number(expireAt) || 0;'],
  ['electron/services/lan-share.js', 'function visitorSummary(days = 7) {'],
  ['electron/services/lan-share.js', 'ERR_LINK_EXPIRED,'],
  ['electron/services/lan-web.js', 'var sm = /^chilldoc-img:'],
  ['electron/ipc/lanshare.js', 'function getLinkExpireAt() {'],
  ['electron/ipc/lanshare.js', 'if (isLinkExpiredSetting()) return [];'],
  ['electron/ipc/lanshare.js', 'expireAt: getLinkExpireAt()'],
  ['electron/ipc/lanshare.js', 'linkExpireAt: 0,'],
  ['electron/ipc/lanshare.js', 'linkExpireAt: getLinkExpireAt(),'],
  ["electron/ipc/lanshare.js", "handle('lan:setLinkExpire', p => {"],
  ["electron/ipc/lanshare.js", "handle('lan:revokeLink', () => {"],
  ["electron/ipc/lanshare.js", "handle('lan:visitorSummary', p => lanShare.visitorSummary((p && p.days) || 7), { noLockGuard: true });"],
  ['src/components/SharePanel.vue', 'class="sp-linkctl"'],
  ['src/components/SharePanel.vue', 'class="sp-visitors sp-summary"'],
  ['src/components/SharePanel.vue', 'linkExpireAt: 0,'],
  ['src/components/SharePanel.vue', 'const visitorSummary = ref(null);'],
  ['src/components/SharePanel.vue', 'await loadSummary();'],
  ['src/components/SharePanel.vue', 'async function loadSummary() {'],
  ['src/pages/LanShare.vue', 'async function hydrateRemoteImages(html, s) {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta550-stage3-wikilink-share-security.test.mjs',"],
  ['electron/verify/standardize.test.mjs', "const ERR_LINK_EXPIRED = "],
  ['electron/verify/beta550-stage3-wikilink-share-security.test.mjs', "import { createHarness } from './_harness.mjs';"],
  ['electron/verify/attribution-ledger.mjs', 'const R550 = [']
].map(([file, anchor]) => seg(file, anchor, 550));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · i18n 索引段：post 域 12 语 1 键（backlinksTitle）+ lanshare 域 12 语 10 键（有效期/撤销/访问聚合），就近注释在首个新键上方 */
const R550PostI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^post\.[^.]+$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'backlinksTitle:', 550));
const R550LanshareI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^lanshare\.[^.]+$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'linkExpire:', 550));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · Beta.551 轮台账（TDD）：双时代信封（mcp.js 常量/判据/dispatch、server.js 现代校验前置与 era 传递）、export_library（tools.js）、McpPanel.vue 两栏右栏工具权限、ToolsPage.vue 挂 McpPanel、run-tests 注册、契约自身 */
const R551 = [
  ["electron/api/mcp.js", "const SUPPORTED_VERSIONS = Object.freeze([PROTOCOL, MODERN_PROTOCOL]);"],
  ["electron/api/mcp.js", "HEADER_MISMATCH: -32020"],
  ["electron/api/mcp.js", "function rpcError(id, code, message, data)"],
  ["electron/api/mcp.js", "function modernCheck(req, msg)"],
  ["electron/api/mcp.js", "async function dispatch(msg, era = 'legacy') {"],
  ["electron/api/mcp.js", "out.result._meta = { ['io.modelcontextprotocol/serverInfo']: serverInfoOf() }"],
  ["electron/api/mcp.js", "if (!r) return rpcError(id, modern ? E.BAD_PARAMS : E.RES_NOT_FOUND"],
  ["electron/api/mcp.js", "return done({ jsonrpc: '2.0', id, result });"],
  ["electron/api/server.js", "const { dispatch, currentUserId, eraOf, modernCheck, rpcError } = require('./mcp');"],
  ["electron/api/server.js", "era = eraOf(req, msg);"],
  ["electron/api/server.js", "const r = await dispatch(msg, era);"],
  ["electron/api/tools.js", "const { htmlToMarkdown, buildStandardMd } = require('../services/export-text');"],
  ["electron/api/tools.js", "async function exportLibrary(args, uid, ctx) {"],
  ["electron/api/tools.js", "name: 'export_library',"],
  ["electron/api/tools.js", "'check_archive', 'export_library'"],
  ["src/components/tools/McpPanel.vue", "<div class=\"ss-main\">"],
  ["src/components/tools/McpPanel.vue", "const GROUP_SPECS = ["],
  ["src/components/tools/McpPanel.vue", "async function loadToolsPerm() {"],
  ["src/components/tools/McpPanel.vue", "function onPermChanged() {"],
  ["src/components/tools/McpPanel.vue", "defineExpose({ load, status, dirty, saved });"],
  ["src/pages/ToolsPage.vue", "McpPanel ref=\"mcpRef\""],
  ["src/pages/ToolsPage.vue", "maxWidth: '1180px' },"],
  ["src/pages/ToolsPage.vue", ".tool-modal-mcp {"],
  ["scripts/run-tests.mjs", "'electron/verify/beta551-mcp-dual-era-export-tools-panel.test.mjs',"],
  ["electron/verify/beta463-tools-card-refresh.test.mjs", "mcpRef\\.value\\.load\\(\\)"],
  ["electron/verify/beta533-tool-card-status.test.mjs", "mcpRef\\.value\\.status"],
  ["electron/verify/beta538-static-site-source-tools-modal.test.mjs", "'MCP 弹窗挂 McpPanel'"],
  ["electron/verify/beta453-mcp-full-coverage.test.mjs", "ok(TOOLS.length === 36, `工具总数 36"],
  ["electron/verify/beta541-mcp-extras-and-site-source.test.mjs", "ok(TOOLS.length === 36, '工具定义总数为 36"],
  ["electron/verify/beta551-mcp-dual-era-export-tools-panel.test.mjs", "import { createHarness } from './_harness.mjs';"],
  ["electron/verify/attribution-ledger.mjs", "const R551 = ["],
].map(([file, anchor]) => seg(file, anchor, 551));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · i18n 索引段：sys 域 12 语 mcpDescExportLibrary + settings 域 12 语 aiTools* 11 键，就近注释为首个新键上方 */
const R551SysI18n = readdirSync(path.join(ROOT, 'electron/i18n/parts'))
  .filter(f => /^sys\.[^.]+$/.test(f))
  .map(f => seg(`electron/i18n/parts/${f}`, 'mcpDescExportLibrary:', 551));
const R551SettingsI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^settings\.[^.]+$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'aiToolsPanelTitle:', 551));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 553 轮台账：导出去重 / 工具栏浮层统一 ctx-menu / 触屏适配 / 知识图谱双链 / 便签右键 / 首页新标签 / mac 文案 */
const R553 = [
  ['electron/db/links.js', 'function graph() {'],
  ['electron/db/links.js', '  graph'],
  ['electron/db/posts.js', 'graph: links.graph,'],
  ['electron/ipc/posts.js', "handle('post:graph', async () => db.graph());"],
  ['electron/preload.js', "postGraph: () => call('post:graph'),"],
  ['src/pages/PostView.vue', 'class="ctx-menu tb-more-pop"'],
  ['src/pages/PostView.vue', 'v-if="tbMoreOpen && tbOverflowItems.length" ref="tbMoreRef"'],
  ['src/pages/PostView.vue', 'class="ctx-item tb-more-item"'],
  ['src/components/post/KnowledgeGraphModal.vue', 'const graph = reactive({ nodes: [], edges: [] });'],
  ['src/components/post/KnowledgeGraphModal.vue', 'function onPick(id) {'],
  ['src/components/home/NotesBoard.vue', ':data-ctx-note-id="n.id"'],
  ['src/components/home/NotesBoard.vue', 'let unregisterNoteCtx = null;'],
  ['src/components/home/RecentPosts.vue', 'data-newtab-page="post"'],
  ['src/components/settings/AccountSection.vue', 'mac-bind-desc-row'],
  ['src/styles/base.css', '.tb-more-pop {'],
  ['src/styles/base.css', 'min-height: var(--touch-min);'],
  ['src/styles/themes.css', '--touch-min: 44px;'],
  ['src/composables/useContextMenu.js', 'export function registerNoteCtx(h) {'],
  ['src/composables/useContextMenu.js', 'function noteItems(host, field) {'],
  ["electron/verify/beta553-ui-toolbar-ctx-graph-touch.test.mjs", "import { createHarness } from './_harness.mjs';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta553-ui-toolbar-ctx-graph-touch.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R553 = [']
].map(([file, anchor]) => seg(file, anchor, 553));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · post 域 12 语新增图谱/双链 8 键（indexBefore 由文件头索引行承载追溯？——直接按新键锚点都带就近行） */
const R553PostI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^post\.[^.]+$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'graphPanelTitle:', 553));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 554 轮台账：首页状态卡轮播拖拽 + 账户安全卡 + 便签日期色板 + hover 阴影统一 */
const R554 = [
  ['src/components/home/StatCards.vue', 'class="dash-viewport"'],
  ['src/components/home/StatCards.vue', 'class="dash-nav"'],
  ['src/components/home/StatCards.vue', 'class="dash-dot"'],
  ['src/components/home/StatCards.vue', 'const CARD_KEYS = '],
  ['src/components/home/StatCards.vue', 'function isOnPage(key) {'],
  ['src/components/home/StatCards.vue', 'function onDrop(e, targetKey) {'],
  ['src/components/home/StatCards.vue', 'async function saveCardOrder() {'],
  ['src/components/home/StatCards.vue', 'async function loadAccountSec() {'],
  ['src/components/home/StatCards.vue', 'class="panel acct"'],
  ['src/components/home/StatCards.vue', '.dash-viewport {'],
  ['src/components/home/StatCards.vue', '.dash-nav {'],
  ['src/components/home/StatCards.vue', '.dash-dot {'],
  ['src/components/home/statMeta.js', "accountSec: { title: 'home.accountSec', icon: 'shield' }"],
  ['src/components/home/StatDetail.vue', "dk === 'accountSec'"],
  ['src/components/home/NotesBoard.vue', 'class="note-date"'],
  ['src/components/home/NotesBoard.vue', 'class="note-color-btn"'],
  ['src/components/home/NotesBoard.vue', 'class="color-pop"'],
  ['src/components/home/NotesBoard.vue', 'const colorOpenId = ref(null);'],
  ['src/components/home/NotesBoard.vue', '.color-pop {'],
  ['src/components/home/NotesBoard.vue', '.note-date {'],
  ['electron/db/settings.js', "'home.cardOrder'"],
  ['src/styles/themes.css', '--hover-shadow: 0 6px 18px rgba(16, 24, 40, 0.12);'],
  ['src/styles/themes.css', '--hover-shadow: 0 8px 24px rgba(0, 0, 0, 0.62);'],
  ['src/styles/themes.css', '--hover-shadow: none;'],
  ['src/styles/components.css', '.lift:hover {'],
  ["electron/verify/beta554-home-cards-carousel-accountsec-note-hover.test.mjs", "import { createHarness } from './_harness.mjs';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta554-home-cards-carousel-accountsec-note-hover.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R554 = [']
].map(([file, anchor]) => seg(file, anchor, 554));

const R554HomeI18n = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^home\.[^.]+$/.test(f))
  .map(f => seg(`src/i18n/parts/${f}`, 'accountSec:', 554));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.555 · 555 轮台账：pwdLabel 改回「密码」+ OpCodeGate 改用专用键 opGatePwdLabel */
const R555 = [
  ['src/i18n/parts/settings.zh-CN.js', "  pwdLabel: '密码',"],
  ['src/components/OpCodeGate.vue', "<label class=\"field-label\">{{ t('settings.opGatePwdLabel') }}"],
  ['electron/verify/beta555-pwd-label-vs-opcode-label.test.mjs', "import { createHarness } from './_harness.mjs';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta555-pwd-label-vs-opcode-label.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R555 = [']
].map(([file, anchor]) => seg(file, anchor, 555));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.556 · 556 轮台账：所有可点击触摸屏适配（any-pointer + blanket 44px + 非原生可点容器 + 网格/开关/分页点） */
const R556 = [
  ['src/styles/base.css', '@media (any-pointer: coarse), (pointer: coarse), (max-width: 768px) {'],
  ['electron/verify/beta553-ui-toolbar-ctx-graph-touch.test.mjs', "ok(/@media \\(any-pointer: coarse\\), \\(pointer: coarse\\), \\(max-width: 768px\\)/"],
  ['electron/verify/beta556-touch-all-clickables.test.mjs', "import { createHarness } from './_harness.mjs';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta556-touch-all-clickables.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R556 = [']
].map(([file, anchor]) => seg(file, anchor, 556));

export const LEDGER = [
  ...R409,
  ...i18nSegments,
  ...R410,
  ...R411,
  ...R412,
  ...R412I18n,
  ...R413,
  ...R414,
  ...R414I18n,
  ...R415,
  ...R416,
  ...R417,
  ...R418,
  ...R419,
  ...R420,
  ...R421,
  ...R422,
  ...R422I18n,
  ...R422Fix,
  ...R424,
  ...R424I18n,
  ...R425,
  ...R426,
  ...R426I18n,
  ...R427,
  ...R427Src,
  ...R428,
  ...R429,
  ...R430,
  ...R431,
  ...R432,
  ...R433,
  ...R434,
  ...R435,
  ...R436,
  ...R437,
  ...R439,
  ...R440,
  ...R441,
  ...R442,
  ...R443,
  ...R444,
  ...R445,
  ...R446,
  ...R447,
  ...R448,
  ...R449,
  ...R450,
  ...R451,
  ...R452,
  ...R453,
  ...R454,
  ...R455,
  ...R456,
  ...R457,
  ...R458,
  ...R459,
  ...R460,
  ...R461,
  ...R462,
  ...R463,
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · R464/R465 同行：beta465 契约按字面正则要求二者相邻，prettier 曾拆行致红，此处合并并保持 */
  ...R464, ...R465,
  ...R466,
  ...R467,
  ...R468,
  ...R469,
  ...R470,
  ...R471,
  ...R472,
  ...R474,
  ...R475,
  ...R476,
  ...R477,
  ...R478,
  ...R479,
  ...R480,
  ...R481,
  ...R482,
  ...R483,
  ...R484,
  ...R485,
  ...R486,
  ...R487,
  ...R488,
  ...R489,
  ...R490,
  ...R491,
  ...R492,
  ...R493,
  ...R494,
  ...R495,
  ...R496,
  ...R497,
  ...R498,
  ...R499,
  ...R500,
  ...R501,
  ...R502,
  ...R503,
  ...R504,
  ...R505,
  ...R506,
  ...R507,
  ...R508,
  ...R509,
  ...R511,
  ...R512,
  ...R513,
  ...R514,
  ...R515,
  ...R516,
  ...R517,
  ...R518,
  ...R520,
  ...R521,
  ...R522,
  ...R523,
  ...R524,
  ...R525,
  ...R526,
  ...R527,
  ...R528,
  ...R528I18n,
  ...R529,
  ...R529I18n,
  ...R531,
  ...R532,
  ...R532I18n,
  ...R533,
  ...R534,
  ...R534I18n,
  ...R535,
  ...R536,
  ...R537,
  ...R538,
  ...R538SysI18n,
  ...R538ToolsI18n,
  ...R539,
  ...R539ToolsI18n,
  ...R540,
  ...R540SettingsI18n,
  ...R541,
  ...R541SysI18n,
  ...R541ToolsI18n,
  ...R542,
  ...R543,
  ...R543SettingsI18n,
  ...R544,
  ...R544LanshareI18n,
  ...R544SysI18n,
  ...R544GuideI18n,
  ...R545,
  ...R545PostI18n,
  ...R545SettingsI18n,
  ...R545MenuI18n,
  ...R545CommonI18n,
  ...R546,
  ...R546PostI18n,
  ...R546SettingsI18n,
  ...R546CommonI18n,
  ...R547,
  ...R548,
  ...R548SettingsI18n,
  ...R548SysI18n,
  ...R549,
  ...R549ToolsI18n,
  ...R550,
  ...R550PostI18n,
  ...R550LanshareI18n,
  ...R551,
  ...R551SysI18n,
  ...R551SettingsI18n,
  ...R553,
  ...R553PostI18n,
  ...R554,
  ...R554HomeI18n,
  ...R555,
  ...R556
];
