/**
 * opcode:issue 的 payload 组装与必填校验 —— 全站单一来源。
 *
 * 【为什么抽出来】
 *   同一套「按身份方式组装 payload + 三条必填校验」原先内联在
 *   settings/OpCodeSection.vue 的 doIssue 里。新增「操作码输入浮层内就地重置」
 *   后会出现第三处调用；若各写一份，改一条校验规则就得同时改三处，
 *   漏一处就会表现为「浮层放行、设置页拦截」这类只在某条路径复现的偏差。
 *   故收口到这个无 Vue 依赖的纯函数，可被纯 Node 单测直接 import。
 *
 * 【契约】
 *   - has=false（首次设置）：只返回去掉首尾空白的 code，不带 by。
 *     后端 opcode:issue 的默认分支正是靠「没有 by」识别首次设置，
 *     多传一个 by 会让改码变成「重复设置」并报错。
 *   - has=true：按 by 分支组装，缺必填项时返回 { error: '<i18n key>' }，
 *     由调用方 t(error) 展示；调用方不得在拿到 error 时发请求。
 *
 * 返回：{ payload } 或 { error }，二者互斥。
 */
export function buildIssuePayload({ has, code, by, oldCode, password, answers }) {
  const payload = { code: String(code == null ? '' : code).trim() };

  // 首次设置：账号本无码，也没有「当前码」可验，后端按默认分支处理。
  if (!has) return { payload };

  payload.by = by;

  /* 三条必填校验统一返回「未填」专用文案。
   * ★ 早期复用「操作码/密码/答案不正确」当未填提示：用户什么都没填，
   *   界面却说「密码不正确」，属界面口吻错误。未填与填错是两件事，
   *   各自一条文案；后端校验失败仍走各自的 errText。 */
  if (by === 'current') {
    if (!String(oldCode == null ? '' : oldCode).trim()) return { error: 'settings.opFillRequired' };
    payload.oldCode = oldCode;
  } else if (by === 'password') {
    if (!String(password == null ? '' : password).trim()) return { error: 'settings.opFillRequired' };
    payload.password = password;
  } else if (by === 'answers') {
    const arr = Array.isArray(answers) ? answers : [];
    if (arr.some(a => !String(a == null ? '' : a).trim())) return { error: 'settings.opFillRequired' };
    payload.answers = arr;
  }

  return { payload };
}
