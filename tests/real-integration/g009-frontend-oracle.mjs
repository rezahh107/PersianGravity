// The shared WU008 frontend fixture has one native text field (ID 1) and
// one native submit button. The expected identities come from that fixture,
// not from whichever elements happened to receive focus.
export const G009_MIXED_VALUE = 'شناسه ID-1234 user@example.invalid';

function visibleGeometry(state) {
  const r = state?.rect;
  const v = state?.viewport;
  if (!r || !v || ![r.left, r.right, r.top, r.bottom, r.width, r.height,
    v.width, v.height].every(Number.isFinite)) return false;
  return v.width > 0 && v.height > 0 && r.width > 0 && r.height > 0
    && r.right > r.left && r.bottom > r.top
    && r.left >= -1 && r.right <= v.width + 1
    && r.bottom > 0 && r.top < v.height;
}

export function g009FrontendState(observed, formId, profile) {
  if (!Number.isSafeInteger(formId) || formId <= 0 || !['rtl', 'ltr'].includes(profile)) return 'NOT_PROVEN';
  const inputId = `input_${formId}_1`;
  const submitId = `gform_submit_button_${formId}`;
  const doc = observed?.doc;
  const direction = profile === 'rtl' ? 'rtl' : 'ltr';
  const localePrefix = profile === 'rtl' ? 'fa' : 'en';
  const directionPass = (profile === 'rtl'
    ? doc?.htmlDirAttribute === 'rtl'
    : doc?.htmlDirAttribute === null || doc?.htmlDirAttribute === 'ltr')
    && doc?.htmlDirection === direction && doc?.bodyDirection === direction
    && typeof doc?.lang === 'string' && doc.lang.toLowerCase().split('-')[0] === localePrefix
    && observed?.form?.direction === direction;
  const geometryPass = [observed?.form, observed?.input, observed?.submit].every(visibleGeometry)
    && Number.isFinite(doc?.scrollWidth) && Number.isFinite(doc?.clientWidth)
    && doc.clientWidth > 0 && doc.scrollWidth <= doc.clientWidth + 2;
  const interactionPass = observed?.typedValue === G009_MIXED_VALUE
    && observed?.input?.id === inputId && observed?.submit?.id === submitId
    && observed?.focusBefore?.matches === true && observed.focusBefore.id === inputId
    && observed?.focusAfter?.matches === true && observed.focusAfter.id === submitId;
  return directionPass && geometryPass && interactionPass ? 'NATIVE_PASS' : 'NOT_PROVEN';
}
