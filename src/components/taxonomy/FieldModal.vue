<template>
  <Modal
    :title="isEdit ? t('taxonomy.editField') : t('taxonomy.newField')"
    icon="database"
    max-width="460px"
    @close="$emit('close')"
  >
    <template #default>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px">
        <div>
          <label class="field-label" id="a11y-FieldModal-12">{{ t('taxonomy.fieldName') }}<span class="req">*</span></label>
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
          <input
            class="input"
            v-model.trim="form.name"
            maxlength="30"
            :placeholder="t('taxonomy.fieldNamePlaceholder')"
          aria-labelledby="a11y-FieldModal-12" />
        </div>
        <div>
          <label class="field-label" id="a11y-FieldModal-21">{{ t('common.code') }}<span class="req">*</span></label>
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
          <input
            class="input"
            v-model.trim="form.code"
            maxlength="20"
            :placeholder="t('taxonomy.fieldCodePlaceholder')"
            style="font-family: var(--font-mono)"
          aria-labelledby="a11y-FieldModal-21" />
        </div>
      </div>
      <label class="field-label">{{ t('taxonomy.dataType') }}<span class="req">*</span></label>
      <Dropdown v-model="form.type" :options="typeOptions" />
      <label class="field-label" v-if="form.type === 'select'" id="a11y-FieldModal-33">{{ t('taxonomy.selectOptionsLabel') }}</label>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
      <input
        class="input"
        v-if="form.type === 'select'"
        v-model.trim="form.options"
        :placeholder="t('taxonomy.selectOptionsPlaceholder')"
      aria-labelledby="a11y-FieldModal-33" />
      <div style="display: flex; gap: 24px; margin-top: 14px">
        <label style="display: flex; align-items: center; gap: 6px; cursor: pointer">
          <input type="checkbox" v-model="form.required" /> {{ t('taxonomy.requiredField') }}
        </label>
        <label style="display: flex; align-items: center; gap: 6px; cursor: pointer">
          <input type="checkbox" v-model="form.uniqueField" /> {{ t('taxonomy.uniqueFieldLabel') }}
        </label>
      </div>
      <div class="modal-foot">
        <button class="btn btn-primary" @click="save">{{ t('common.save') }}</button>
      </div>
    </template>
  </Modal>
</template>

<script setup>
import { reactive, computed } from 'vue';
import { A } from '../../api';
import { run, okMsg } from '../../feedback';
import Modal from '../Modal.vue';
import Dropdown from '../Dropdown.vue';
import { t } from '../../i18n';
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 字段类型映射改为与另一处共用（原先两份逐字相同）
import { FIELD_TYPE_KEYS } from './fieldTypes';

/* 字段类型 → 文案 的映射与字段列表共用 ./fieldTypes（单一来源） */
const typeOptions = computed(() =>
  Object.keys(FIELD_TYPE_KEYS).map(type => ({ value: type, label: t(FIELD_TYPE_KEYS[type]) }))
);

const props = defineProps({ value: { type: Object, required: true } });
const emit = defineEmits(['close', 'saved']);
const isEdit = computed(() => !!props.value.id);
const form = reactive({ id: null, name: '', code: '', type: 'text', options: '', required: false, uniqueField: false });
Object.assign(form, props.value);

async function save() {
  await run(
    () =>
      A.fieldSave({
        id: form.id || null,
        name: form.name,
        code: form.code,
        type: form.type,
        options: form.options,
        required: form.required,
        uniqueField: form.uniqueField
      }),
    { ok: okMsg.fieldSaved, then: () => emit('saved') }
  );
}
</script>
