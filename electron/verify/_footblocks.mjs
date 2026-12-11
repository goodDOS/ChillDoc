/**
 * 从 .vue 源码里提取所有 <div class="modal-foot" ...> 的内容块。
 *
 * ★ 为什么不用 /<div class="modal-foot"[^>]*>([\s\S]*?)<\/div>/：
 *   footer 内一旦嵌 <div>（哪怕只是包一层的按钮组），非贪婪匹配会在内层
 *   </div> 提前截断，漏掉后面的取消 / 关闭按钮 —— 守护断言会假阴性
 *   （Beta.348 独立只读评审 Minor）。改为从开标签扫到最近的
 *   </template> / </Modal> 边界，宁可多取不少取；调用方按「块内是否含关闭类
 *   i18n key」判定，多取不会误伤。
 *
 * 已剥 HTML 注释，避免「注释里也写着同样的话」造成恒真。
 * 单一来源：beta348-ui-polish.test.mjs 与 mask-animation.test.mjs 共用。
 */
export function footBlocks(src) {
  const out = [];
  const re = /<div class="modal-foot"[^>]*>/g;
  let m;
  while ((m = re.exec(src))) {
    const rest = src.slice(m.index + m[0].length);
    const ends = [rest.indexOf('</template>'), rest.indexOf('</Modal>'), rest.length].filter(i => i >= 0);
    out.push(rest.slice(0, Math.min(...ends)).replace(/<!--[\s\S]*?-->/g, ''));
  }
  return out;
}
