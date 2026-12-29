/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · ICONS 清单补登记 shield/key，修复三个弹窗标题图标空方块
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.407 · tune 从 lucide settings-2（stroke 多图元，浮层 scale 动画中抖）改 antd SlidersOutlined（fill 单 path，与 trash 同类稳定）
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · tune 换回 lucide settings-2 旧形状（用户拍板更认可旧形状；缩放动画保留不删）
 *
 * 图标数据生成：从两个开源图标库提取本项目用到的图标，产出 src/components/icon-antd.js。
 *
 * ★ 为什么是两个库 ★
 *   用户原话：「其实图标不是必须局限阿里的，最重要是匹配」。
 *   Ant Design（阿里，MIT）覆盖面广，但**缺**一批编辑器专用语义形
 *   （H1/H2 区分、正文 pilcrow、引号、吸管、上下标、行内代码 vs 代码块…）。
 *   这些缺位上一版用「形近替代」硬顶，结果 heading-1 与 heading-2 长得一模一样、
 *   code 与 code-block 完全同图、eraser 与 broom 共用同一把刷子 —— 用户一眼看出不对。
 *   结论：以**语义匹配**为唯一标准，Ant Design 命中就用它，缺的从 Lucide（ISC）补。
 *
 * ★ 为什么不直接 import 图标包 ★
 *   运行时依赖白名单严格限定为 sanitize-html + sql.js（用户定下的规矩）；
 *   Electron file:// 离线运行也不该为一个图标背整包。
 *   本脚本只在清单变化时手动跑：node scripts/gen-icons.mjs，产物提交进仓库。
 */
import { writeFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * 图标清单：本项目图标名 → [来源, 库内名称]
 * 来源 'antd' = @ant-design/icons-svg（MIT，填充形，viewBox 64 64 896 896）
 *      'lucide' = lucide-static（ISC，线条形，viewBox 0 0 24 24）
 *
 * 选型原则：**语义匹配优先**。同一概念的多个候选里，取「不看文字也能认出」的那个。
 * 下面带 ★ 的，都是上一版替代错、这次专门换掉的。
 */
// 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 图标清单：徽章类图标一律取自图标库、不手搓
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.428 · 清单仍为图标唯一来源（标注意义随三态合成一枚而对齐）
const ICONS = {
  /* ── 编辑器：块级格式 ★ 这些是上一版错得最明显的一批 ── */
  'heading-1': ['lucide', 'heading-1'], // ★ 原为 AntD FontSize（H1/H2 同图）→ Lucide H1/H2 可区分
  'heading-2': ['lucide', 'heading-2'], // ★
  pilcrow: ['lucide', 'pilcrow'], // ★ 原为 AntD Profile（竟是列表方框）→ Lucide 真正的 ¶
  quote: ['lucide', 'text-quote'], // ★ 原为对话气泡 → Lucide 引号形
  // Beta.325：行内代码按钮随「工具栏重构」移除（用户要求），Code 标记仍留在
  // StarterKit schema 里（存量正文的行内代码照常渲染、清除格式可去掉标记），
  // 但工具栏不再提供入口，故 code 图标一并下架，避免留死数据。
  'code-block': ['lucide', 'square-code'], // ★ 方框包尖括号，与行内区分（行内按钮已移除，此形保留给代码块）
  eraser: ['lucide', 'eraser'], // ★ 原与 broom 同图 → 真正的橡皮
  broom: ['lucide', 'brush-cleaning'], // ★ 原与 eraser 同图 → 清洁刷
  bold: ['antd', 'BoldOutlined'],
  italic: ['antd', 'ItalicOutlined'],
  strikethrough: ['antd', 'StrikethroughOutlined'],
  'list-ul': ['antd', 'UnorderedListOutlined'],
  'list-ol': ['antd', 'OrderedListOutlined'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.503 · 写作增强新增 table / task-list 图标（一义一形，均来自图标库） */
  table: ['antd', 'TableOutlined'],
  'task-list': ['lucide', 'list-checks'],
  minus: ['antd', 'MinusOutlined'],
  // Beta.352：搜索窗标题栏「置顶」两态图标（pin=未置顶可钉住 / pin-off=已置顶可取消）
  pin: ['lucide', 'pin'],
  'pin-off': ['lucide', 'pin-off'],
  'corner-down-left': ['antd', 'EnterOutlined'],
  'save-as': ['lucide', 'save-plus'], // 软盘 + 加号 = 另存为（save 是无加号的保存）
  'face-smile': ['lucide', 'smile'], // emoji 面板入口：笑脸本义（不是「微笑表情」某个具体 emoji）
  'rotate-ccw': ['lucide', 'undo-2'], // 撤销：带箭头的回退（纯半圆弧看不出「撤销」）
  'rotate-cw': ['lucide', 'redo-2'], // 重做：与撤销成对，方向明确
  // Beta.325：link / unlink 随「禁止插入链接」一起下架（StarterKit link:false，
  // 工具栏按钮与地址浮层整段移除，无其它使用点）。
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 外链恢复：link 图标回补（插入/编辑链接按钮用，lucide link 链环本义）；unlink 仍无使用点不登记 */
  link: ['lucide', 'link'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 工具栏溢出折叠（ellipsis 三点=更多）与源码视图（code 尖括号=HTML 源码；与 code-block 的方框形区分，一形一义） */
  ellipsis: ['lucide', 'ellipsis'],
  code: ['lucide', 'code'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 知识图谱入口（Graph View）：AntD DeploymentUnitOutlined（三节点拓扑，一形一义，不抢 lan-share 的 network） */
  graph: ['antd', 'DeploymentUnitOutlined'],


  /* ── 全局导航与常用动作 ── */
  /* 皮肤按钮的图标（palette）曾一度改为 Lucide 的 shirt，后又按用户指示换回。
     原因记录在此，免得下次有人再试一遍：
       · lucide-static 1.61.0 的衣物类图标**只有 shirt 一个**
         （同目录另有 ribbon / crown，语义不是「衣服」，不适用）；
       · shirt 是尖领 + 直角袖口 + 方下摆，线条风格锐利，
         与本项目其余圆角线性图标不搭，用户实机看后要求换回；
       · 用户原话：「有没有可爱圆润一点的衣服图标？如果没有的话，还是用回调色盘吧」。
     结论：库里没有更圆润的衣服，就老老实实用调色盘，不自创图形（图标只用图标库）。
     shirt 已无使用点，不再登记，避免留下死图标。 */
  palette: ['lucide', 'palette'], // 调色盘本义（AntD BgColors 是「背景色」方形）
  database: ['antd', 'DatabaseOutlined'],
  lock: ['antd', 'LockOutlined'],
  /* 安全盾（Beta.405）：安全问答 / 通过问答找回密码两个弹窗的标题图标。
   * 此前两处写 icon="shield" 却从未登记，Icon.vue fallback 成空图 → 标题左侧只剩空方块。
   * 用 Lucide shield-check（盾牌内勾）：比裸 shield 多一层「已验证/安全」语义，
   * 与「安全问答验证身份」的场景贴合；库内两种都有，取语义更准的那个。 */
  shield: ['lucide', 'shield-check'],
  /* 钥匙（Beta.405）：「修改密码」弹窗标题图标。
   * 与 lock（挂锁，表「加密/锁定状态」）区分：key 表「凭据/密码」本义，
   * 修改密码是改凭据，故用钥匙；此前未登记导致该弹窗同样空方块。 */
  key: ['lucide', 'key'],
  chart: ['lucide', 'chart-column'], // 三根高低柱，一眼是「统计图表」
  clock: ['antd', 'HistoryOutlined'], // 时钟/历史本义（浏览记录、版本历史共用）
  /* 收藏星（Beta.386）：Lucide 描边星。
   * ★ 为什么不用 AntD 的 StarOutlined / StarFilled 成对登记：
   *   fromAntd() 只收 theme==='outlined'，StarFilled 会直接抛错；
   *   且「已收藏」的实心态不需要第二张图 —— 给 <svg> 用 CSS fill:currentColor
   *   即可把同一张描边星填实（CSS 属性覆盖 presentation attribute）。
   *   一张图两态，也免了「两态各存一份路径、日后只改一处」的漂移。 */
  star: ['lucide', 'star'],
  calendar: ['antd', 'CalendarOutlined'],
  /* 闹钟（Beta.362）：用户原话「时间提醒图标应当是闹钟图标」。
   * ★ 为什么不用现有的 clock（= AntD HistoryOutlined）：那只是带指针的圆表盘，
   *   语义是「历史 / 时间点」，与「到点叫我」差一层；日历（calendar）更是「选日子」。
   *   闹钟有铃铛与铃脚，不看文字也知道是「提醒」。
   *   与 clock 并存不冲突：版本历史仍用 clock，提醒一律 alarm。 */
  alarm: ['lucide', 'alarm-clock'],
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.428 · 原 mark-clock 登记处（并排方案，形态已被 436 取代，标注仅作历史追溯）
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 移除 mark-clock（三态收敛为单枚闹钟 + 颜色，见 PhaseIcon.vue）
  user: ['antd', 'UserOutlined'],
  download: ['antd', 'DownloadOutlined'],
  upload: ['antd', 'UploadOutlined'],
  copy: ['antd', 'CopyOutlined'],
  folder: ['antd', 'FolderOutlined'],
  'folder-open': ['antd', 'FolderOpenOutlined'],
  save: ['antd', 'SaveOutlined'],
  warn: ['antd', 'WarningOutlined'],
  search: ['antd', 'SearchOutlined'],
  plus: ['antd', 'PlusOutlined'],
  settings: ['antd', 'SettingOutlined'],
  image: ['antd', 'PictureOutlined'],
  tag: ['antd', 'TagOutlined'],
  layers: ['lucide', 'layers-3'], // 叠层本义。AntD ClusterOutlined 画的是组织架构图，语义不符
  home: ['antd', 'HomeOutlined'],
  list: ['lucide', 'folder-tree'], // 分类图标（分类挂在某分区下，是层级结构）。
  // ★ 不要用 AntD BarsOutlined —— 它的路径数据与 UnorderedListOutlined 完全相同，
  //   会与编辑器的 list-ul 变成同一个图标。
  display: ['antd', 'DesktopOutlined'],
  eye: ['antd', 'EyeOutlined'],
  'eye-off': ['antd', 'EyeInvisibleOutlined'],
  check: ['antd', 'CheckOutlined'],
  x: ['antd', 'CloseOutlined'],
  info: ['antd', 'InfoCircleOutlined'],
  edit: ['antd', 'EditOutlined'],
  moon: ['antd', 'MoonOutlined'],
  sun: ['antd', 'SunOutlined'],
  refresh: ['antd', 'ReloadOutlined'],
  'arrow-up': ['antd', 'ArrowUpOutlined'],
  'chevron-left': ['antd', 'LeftOutlined'],
  'chevron-right': ['antd', 'RightOutlined'],
  'chevron-down': ['antd', 'DownOutlined'],
  'chevron-up': ['antd', 'UpOutlined'],
  stack: ['antd', 'AppstoreOutlined'],
  file: ['antd', 'FileOutlined'],
  'file-text': ['antd', 'FileTextOutlined'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.441 · 用户「应当使用对应格式图标」：
   * 导出菜单的 Markdown / PDF 两项此前用 file-text 与 file —— 都是「一张白纸」，
   * 14px 下彼此不可辨（file 甚至没有内文线条，与 file-text 只差三条横线）。
   * 改取 AntD 的文件族**格式形**：FileMarkdownOutlined（页内 M 标记）、FilePdfOutlined（页内 PDF 徽标），
   * 与既有 file-text 同一族（文件轮廓 + 页内符号），三项并排即「文件夹 / MD 页 / PDF 页」。
   * 未手绘：两库皆有对应形，按「图标只用库」取库内图。 */
  'file-markdown': ['antd', 'FileMarkdownOutlined'],
  'file-pdf': ['antd', 'FilePdfOutlined'],
  trash: ['antd', 'DeleteOutlined'],
  share: ['antd', 'ShareAltOutlined'],

  /* ★ Beta.349：左下角用户菜单四项图标 ★
   * 消息 / 退出是本轮新增语义；设置、关于直接复用既有 settings / info，
   * 不另登记同义形。四个都用 AntD Outlined 填充形，与菜单外其它图标同风格。
   * 旧注释曾写「图标库没有 bell/log-out，故菜单纯文字」——那是清单未登记，
   * 不是库里没有；现已在源库确认 MessageOutlined / LogoutOutlined 存在。 */
  message: ['antd', 'MessageOutlined'],
  // Beta.380：侧栏「更多」按钮（收纳回收站等次级入口）。
  // ★ Beta.387：AntD MoreOutlined（三个细点）在 16px 下太单薄，用户要求「更饱满，
  //   可参考 workbuddy」。换 Lucide grip（3×3 九点宫格）——体积撑满、是「更多/应用面板」
  //   的通行画法，且与 stack（AntD AppstoreOutlined 的四格圆角方块）不同形，同屏不混。
  //   旧键 `more` 唯一调用点就是该按钮，改名后已无引用，按「不留死键」直接替换。
  grip: ['lucide', 'grip'],
  /* ★ CloseBook.401 建 / Beta.407 改写：两个图标，各修一处问题。
   *
   * 【tune —— 自定义导航入口的「调节」】
   *   用户原话（CloseBook.401）：「自定义导航的图标改为调节图标」——
   *     当时把借用的 `settings`（齿轮）换成 lucide `settings-2`，避开与设置页撞图标。
   *   用户原话（Beta.407，附截图）：「图标还是会抖动，复用同浮窗其他图标的方法，其他图标没问题」。
   *   根因：同浮层里 trash=antd fill（单 path）、star=lucide stroke（单 path）都稳，
   *     唯独 tune=lucide `settings-2` 是 **4 个图元（2 条细线 + 2 个 r=3 小圆）**。
   *     浮层弹出动画 ax-slide-right-in 带 scale(0.97→1)，细描边+小圆逐级缩放时
   *     逐帧抗锯齿重算 → 视觉抖动；单 path / 填充无此问题（实测几何 bbox 稳定，抖在像素栅格）。
   *   修复：改用 antd `SlidersOutlined`（滑杆＝调节语义、fill 单 path、非齿轮不撞设置页），
   *     与同浮层 trash 同一「方法」（antd 填充），缩放稳定。
   *   ★ 键名仍取 `tune`（调节）不变 —— 调用方 NavMoreMenu 只认这个键，换图形不换键，零改动。
   *
   * 【grip-v —— 拖拽把手】
   *   用户原话：「自定义导航浮窗的拖柄图标与更多的图标相撞」。
   *   旧状：拖柄与侧栏「更多」入口都用 `grip`（3×3 九点宫格）；
   *   在自定义导航浮窗里，「更多」那一行的行首是九点宫格、行尾拖柄还是九点宫格，
   *   同一行出现两个一模一样的符号，一个表示「这个项叫更多」、一个表示「拖我」。
   *   正解：拖柄用竖排点阵（2 列 × 3 行）—— 这是拖拽把手的通行画法，
   *   与九点宫格的区别在「列数」（2 vs 3）与「纵向拉长」，14px 下也能分辨；
   *   且方向对应「上下拖动排序」，比任意排布的点阵更准确。
   *   ★ 不动 `grip`：侧栏「更多」按 Beta.387 用户拍板用九点宫格（「更饱满」），
   *     本轮只改与之相撞的那一方（拖柄），不改已被确认的入口图标。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 换回 lucide settings-2 旧形状（Beta.407 曾改 antd，用户实测更认可旧形状） */
  tune: ['lucide', 'settings-2'],
  'grip-v': ['lucide', 'grip-vertical'],
  logout: ['antd', 'LogoutOutlined'],

  /* ★ 局域共享三件套：语义要能一眼区分「网络内多机互联 / 本机提供 / 屏幕取色」 */
  /* ★ Beta.341：lan-share 由 AntD WifiOutlined 换成 Lucide network ★
   * 原 Wifi 是「三条信号弧 + 一个点」—— 那是**无线接入**（Wi-Fi 信号强度）的画法，
   * 用户点名「给局域共享换一个更贴切的图标」：本页做的是「同一局域网内多台机器
   * 互相提供 / 浏览共享」，与「有没有无线信号」无关，用 Wi-Fi 形是语义错配。
   * 候选逐个比对过（见验收清单）：
   *   · AntD DeploymentUnit（中心节点放射到三方框）→ 16px 下像「张开双臂的小人」，易误读为分发/部署；
   *   · Lucide waypoints（三个圆斜连）→ 与已有的 share（AntD ShareAlt，三个实心圆）几乎同形，
   *     而文章「分享」按钮正在用 share，同屏易混；
   *   · Lucide router（横条 + 两条弧）→ 又回到「带弧线的信号」语汇，是这次要摆脱的形状；
   *   · Lucide monitor-smartphone（两台设备）→ 语义贴近「多设备」，但 12px 徽标下细节糊成一团
   *     （本图标在 RegionNav / SharePanel / RegionView 的共享徽标里用到 12px）；
   *   · Lucide network（上一父节点 + 下两子节点，直角连线）→ 网络拓扑的公认画法，
   *     方框与 share 的圆点区分明确，16px 与 12px 都能认出「上一下二」的节点结构。 */
  'lan-share': ['lucide', 'network'], // 局域网内节点互联（网络拓扑），不是无线信号
  'lan-host': ['antd', 'CloudServerOutlined'], // 本机作为服务端提供
  dropper: ['lucide', 'pipette'], // ★ 原为 AntD Aim（靶心，完全不对）→ 真正的吸管
  'half-circle': ['lucide', 'contrast'], // ★ 原为 Border（空心方框）→ 真正的半黑圆
  terminal: ['lucide', 'square-terminal'], // 终端窗口

  /* ★ Beta.322：图片尺寸条新增两枚
   *   lock-open：锁定比例关闭态（lock 本身上面已有 AntD LockOutlined，直接复用，
   *     不另起 Lucide 同名键 —— 同义图标各写一份就是重复来源）。
   *   maximize：用户原话「查看原图应当是一个全屏符号」——
   *     Lucide 的 maximize 是四条边向外的角括号，正是全屏/放大的通用符号；
   *     eye（原图标）语义是「看一眼」，与「铺满屏幕地看」不是一回事。 */
  'lock-open': ['lucide', 'lock-open'],
  maximize: ['lucide', 'maximize'],
  /* ★ Beta.360：窗口控制按钮改用「方框」语义，不再复用全屏符号 ★
     Beta.357 曾为「零新增图标」把图片查看器的全屏符号 maximize 挪到窗口
     「放大 / 还原」按钮，并补 minimize-2 作反向（两条向内角箭头）。
     但角箭头表达的是「全屏 / 缩放」，不是窗口最大化 / 还原的通行画法 ——
     单方框 □ 与两个重叠方框 ❐ 才是。语义错位由用户 2026-11-09 指出。
     · minimize-2 仅被窗口按钮使用，直接移除，不留死键；
     · 图片查看器「查看原图」继续用 maximize（全屏语义在那里是准确的）；
     · 两键取 lucide 的 square / copy 之形，不取 copy 的「复制」义，
       键名用 win-* 前缀避免与查看原图、缩放类控件混淆。 */
  'win-maximize': ['lucide', 'square'], // 单个圆角方框 □
  'win-restore': ['lucide', 'copy'], // 两个重叠方框 ❐
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.447 · 新增 minimize（lucide 四角向内角括号）作沉浸退出图标：用户「图标应为四角向外阔与四角向内收」，退出态的四角向内收语义与 maximize（四角向外，进入态）正好成对；旧 win-restore 是双重叠方框（窗口还原语义），不符。图标语义匹配单一来源仍在本清单。 */
  minimize: ['lucide', 'minimize'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.449 · 新增 wrench（lucide 扳手）作工具页图标：用户「工具页图标用锤子或扳手」。联网对齐：wrench 是通用 tools/settings 菜单的标准中性符号，hammer 偏 build/repair 场景（Material Symbols/pixelarticons 一致）；单 path 描边比 hammer 多 path 在 18px 更稳。 */
  wrench: ['lucide', 'wrench'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 新增 hammer（lucide 锤子）：用户「工具图标改为锤子」；联网对齐 Unicode 语义，🔨 在开发语境即「构建/修正（build/repair）」，与工具页「改造与生成」职责一致。wrench 保留给可能的其它入口，不删数据。 */
  hammer: ['lucide', 'hammer'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 新增 pause：MCP 浮窗「暂停」按钮语义要「暂停」而不是「减号」（minus 是缩小/折叠的意思，容易误读） */
  pause: ['lucide', 'pause'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 新增 dot（lucide dot 实心小圆点，一笔圆形）：TabBar 未保存态纯图标；
   *   一形一义：已保存=check（对勾，已在库）成对，未保存=dot。 */
  dot: ['lucide', 'dot']
};

/**
 * 手绘图标（仅限「两库都确实没有」时使用）。
 *
 * ★ 用户原话：「实在没有匹配图标才手搓」★
 * 这是**最后手段**，不是随便可用的通道。加之前必须先做完这三步：
 *   1. 在本文件的 ICONS 清单里找同义/近义项，看能否复用（先查重）；
 *   2. 确认 Ant Design 与 Lucide 都没有语义匹配的形（缺 ≠ 不好看，而是语义不对）；
 *   3. 在上面写清「为什么只能用自绘」，让人一眼能复核这个决定。
 * 图形统一用 24×24 网格、只用线条（stroke），与 Lucide 同规格，混排时不突兀。
 * 当前 **0 项** —— 77 个图标全部来自图标库。
 */
const CUSTOM = {
  // 'some-icon': { d: 'M...', circle: [cx, cy, r] ... }  ← 需要时按此扩展
};

/** 从 Ant Design 取图标：填充形，viewBox 是 64 64 896 896 */
/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 主题由名称后缀派生：清单写 ExclamationCircleFilled 即取实心形，
 * 不再只认 outlined（实心徽章是图标库自带的形，比手搓或拿线条形硬顶更匹配） */
function fromAntd(name) {
  const mod = require(`@ant-design/icons-svg/es/asn/${name}.js`);
  const def = mod.default || mod;
  const { attrs = {}, children = [] } = def.icon;
  const themeBySuffix = /Filled$/.test(name) ? 'filled' : 'outlined';
  if (def.theme !== themeBySuffix) throw new Error(`${name}: 清单名称后缀与库内主题不符（实得 ${def.theme}）`);
  if (!children.length) throw new Error(`${name}: 子元素为空`);
  for (const c of children) {
    /* ★ 字段名是 tag 不是 tagName ★ 写成 c.tagName 会得到 undefined，
       产物里变成 <undefined>，页面图标整片空白又不报错 —— 上一版就是这么翻车的。 */
    if (!c.tag) throw new Error(`${name}: 子元素缺少 tag 字段`);
  }
  return {
    s: 'fill',
    vb: attrs.viewBox,
    ch: children.map(c => ({ t: c.tag, a: c.attrs || {} }))
  };
}

/** 从 Lucide 取图标：线条形（stroke），viewBox 固定 0 0 24 24 */
function fromLucide(name) {
  const file = path.join(ROOT, `node_modules/lucide-static/icons/${name}.svg`);
  let svg;
  try {
    svg = readFileSync(file, 'utf8');
  } catch {
    throw new Error(`lucide 没有 ${name}.svg`);
  }
  const vb = /viewBox="([^"]+)"/.exec(svg);
  if (!vb) throw new Error(`${name}: 缺少 viewBox`);
  /* 解析成与 antd 同构的 { t, a } 结构：只保留几何属性，
     颜色/描边由 Icon.vue 统一按 style 施加（否则两库混用时粗细不一致）。 */
  const ch = [];
  for (const m of svg.matchAll(/<(path|circle|rect|line|polyline|polygon|ellipse)\b([^>]*)\/?>/g)) {
    const attrs = {};
    for (const a of m[2].matchAll(/([\w:-]+)="([^"]*)"/g)) {
      const k = a[1];
      if (k === 'fill' || k === 'stroke' || k === 'stroke-width' || k === 'stroke-linecap' || k === 'stroke-linejoin') {
        continue; // 统一由容器施加
      }
      attrs[k] = a[2];
    }
    ch.push({ t: m[1], a: attrs });
  }
  if (!ch.length) throw new Error(`${name}: 没解析出任何图元`);
  return { s: 'stroke', vb: vb[1], ch };
}

const out = {};
/** 手绘项：转成与 Lucide 同构的 stroke 数据（24×24 网格、线条形） */
function fromCustom(key, spec) {
  if (!spec.why) throw new Error(`${key}: 手绘图标必须写明 why（为什么两库都没有）`);
  if (!spec.ch || !spec.ch.length) throw new Error(`${key}: 手绘图标缺少 ch 图元`);
  return { s: 'stroke', vb: '0 0 24 24', ch: spec.ch.filter(c => c.t && c.a) };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 清单第三项为可选渲染风格：lucide 形也可按填充渲染（如 mark-dot） */
for (const [key, [lib, name, style]] of Object.entries(ICONS)) {
  const def = lib === 'antd' ? fromAntd(name) : fromLucide(name);
  out[key] = style ? { ...def, s: style } : def;
}
/* 手绘项并入。★ 与 ICONS 撞名直接报错 ★ 否则库里已有匹配却偷偷手搓，规矩就失效了。 */
for (const [key, spec] of Object.entries(CUSTOM)) {
  if (out[key]) throw new Error(`${key}: 图标库里已有同名项，不得手绘覆盖`);
  out[key] = fromCustom(key, spec);
}

const banner = `/**
 * ★ 本文件由 scripts/gen-icons.mjs 自动生成，请勿手改 ★
 *
 * 图标来源（均为开源许可，运行时零依赖、离线可用）：
 *   - s: 'fill'   → @ant-design/icons-svg（阿里 Ant Design，MIT），viewBox 64 64 896 896
 *   - s: 'stroke' → lucide-static（Lucide，ISC），viewBox 0 0 24 24
 *   - 手绘项同样标记为 s: 'stroke'，来源见生成脚本的 CUSTOM 表（每项必须写明理由）
 * 选型以「语义匹配」为唯一标准：库里有匹配就用库，确实没有才手绘。
 * 重新生成：node scripts/gen-icons.mjs（先改脚本顶部的 ICONS / CUSTOM）。
 */
export const ICONS = ${JSON.stringify(out, null, 2)};
`;
writeFileSync(path.join(ROOT, 'src/components/icon-antd.js'), banner);

/* ★ 落盘后统一走 prettier ★
 * JSON.stringify 产出的是双引号 + 竖直展开，与仓库的 .prettierrc（单引号、printWidth 120）
 * 不一致 —— 不格式化的话，换一个图标会产生上千行「引号风格」伪差异，
 * 真正改了几行看不出来（本轮就踩过：只换 1 个图标，diff 却是 805 增 / 769 删）。
 * 这里直接调 prettier 的 API，避免「忘了跑 npx prettier」再次制造噪声。 */
try {
  const prettier = require('prettier');
  const target = path.join(ROOT, 'src/components/icon-antd.js');
  const opts = { ...(await prettier.resolveConfig(target)), filepath: target };
  const formatted = await prettier.format(readFileSync(target, 'utf8'), opts);
  writeFileSync(target, formatted);
} catch (e) {
  console.log('⚠ prettier 格式化跳过（未安装或读取配置失败）：', e.message);
}

const counts = Object.values(out).reduce((acc, v) => ((acc[v.s] = (acc[v.s] || 0) + 1), acc), {});
const customCount = Object.keys(CUSTOM).length;
console.log(
  `已生成 src/components/icon-antd.js，共 ${Object.keys(out).length} 个图标` +
    `（fill ${counts.fill || 0} / stroke ${counts.stroke || 0}，其中手绘 ${customCount}）`
);
if (customCount) {
  console.log('手绘项（请复核是否真的两库都没有）：');
  for (const [k, v] of Object.entries(CUSTOM)) console.log(`  - ${k}: ${v.why}`);
}
