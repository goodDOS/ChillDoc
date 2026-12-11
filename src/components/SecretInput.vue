<template>
  <!--
    秘密输入（CloseBook.402）：全站唯一的「默认遮蔽 + 可显式揭示」输入框。

    用户原话：「操作码输入框应当像密码输入框不显示明文，使用同一套功能代码」。
    改动前的做法是**只借了样式、没借功能**：
      · 操作码（OpCodeGate 3 处 / OpCodeResetDialog 4 处）套了 .pwd-row 容器，
        却写着 type="text"，也没有右侧眼睛按钮 —— 11 位操作码在屏幕上明文常显；
      · 真正的密码框（UserGate 2 处）各自复制一份
        :type="show ? 'text' : 'password'" + .pwd-eye + <Icon eye/eye-off> + show ref。
    两套代码做同一件事，还漏掉了操作码这半边。

    现在：所有密码 / 操作码输入都走这一个组件。默认 type="password"（不显明文），
    点眼睛才临时揭示，再点收回；显隐状态由组件自己持有，调用方不重复写 show。
    .pwd-row / .pwd-eye 的样式仍在 components.css（复合模式单一来源），
    这里只负责行为，不重写任何颜色与尺寸。
  -->
  <div class="pwd-row">
    <input
      ref="inputEl"
      class="input"
      :class="{ 'op-mono': mono }"
      :value="modelValue"
      :type="revealed ? 'text' : 'password'"
      :maxlength="maxlength"
      :disabled="disabled"
      :placeholder="placeholder"
      :aria-label="ariaLabel || placeholder"
      autocomplete="off"
      spellcheck="false"
      @input="$emit('update:modelValue', $event.target.value)"
      @keyup.enter="$emit('enter')"
    />
    <button
      class="pwd-eye"
      type="button"
      :aria-label="revealed ? t('settings.hide') : t('settings.show')"
      :title="revealed ? t('settings.hide') : t('settings.show')"
      :aria-pressed="revealed ? 'true' : 'false'"
      @click="revealed = !revealed"
    >
      <Icon :name="revealed ? 'eye-off' : 'eye'" :size="18" />
    </button>
  </div>
</template>

<script setup>
/**
 * 秘密输入（受控值 + 自持显隐）。
 *
 * 为什么不把 revealed 交给调用方：它纯粹是本控件内部的临时视图状态，
 * 不参与提交、不需要跨组件同步；交给父组件只会让每个调用方又多写一个 ref，
 * 正是「各写一套」的来源。（UserGate 原来用一个共享 show 同时控两个框，
 * 现在两个框各自独立揭示，注册时更不容易误把确认密码露出来。）
 *
 * focus() 必须暴露：OpCodeGate / OpCodeResetDialog 用 ref 在「设置新码 → 确认新码」
 * 之间做回车跳焦，父组件调的是 input 的 focus。
 */
import { ref } from 'vue';
import Icon from './Icon.vue';
import { t } from '../i18n';

defineProps({
  /** v-model 绑定的值 */
  modelValue: { type: String, default: '' },
  /** 最大长度：操作码 11 / 密码 64，由调用方按语义给 */
  maxlength: { type: Number, default: 64 },
  disabled: { type: Boolean, default: false },
  placeholder: { type: String, default: '' },
  /** 无障碍标签：读屏线索；不传则退回 placeholder */
  ariaLabel: { type: String, default: '' },
  /** 操作码用等宽字（便于逐位核对），密码不用 */
  mono: { type: Boolean, default: false }
});
defineEmits(['update:modelValue', 'enter']);

const revealed = ref(false);
const inputEl = ref(null);

defineExpose({
  focus() {
    inputEl.value?.focus();
  }
});
</script>
