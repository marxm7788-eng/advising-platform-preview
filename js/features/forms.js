/**
 * النماذج الإرشادية الأربعة: تعبئة وإرسال، ومتابعة "طلباتي" مع الحالة.
 * النموذج لا يُرسل إذا كانت فترته مغلقة، وحذف/إضافة المقررات يحتاج سجلاً دراسياً مرفوعاً.
 */
import { h, field, ctrl, setFieldError, clearErrors, toast, table, emptyState, badge, fmtDate } from '../core/dom.js';
import { db } from '../core/db.js';
import { firstStep, statusText } from '../core/workflow.js';
import { notify } from '../core/notify.js';

const formTypes = () => (window.FOS_SEED && FOS_SEED.formTypes) || [];

export function periodOpen(formId) {
  const periods = db.get('periods');
  return periods[formId] !== false;
}

export function renderFormsList(ctx) {
  const user = ctx.user;
  const cards = formTypes().map(f => {
    const open = periodOpen(f.id);
    const card = h('article', { class: 'card form-card glass' },
      h('h2', { text: f.nameAr }),
      h('p', { class: 'muted', text: f.desc }),
      h('p', null, badge(open ? 'النموذج مفتوح' : 'النموذج مغلق', open ? 'b-ok' : 'b-bad')),
      h('button', {
        class: 'btn small', type: 'button', disabled: !open,
        onclick: () => openForm(ctx, f)
      }, open ? 'تعبئة النموذج' : 'مغلق حالياً'));
    return card;
  });
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'النماذج الإرشادية'),
    h('p', { class: 'lead' }, 'اختر النموذج المناسب، ثم أرسله ليمر على مرشدك ثم الجهات المعتمدة.'),
    h('div', { class: 'grid cards' }, cards));
}

function openForm(ctx, f) {
  const transcripts = db.list('transcripts', t => t.userId === ctx.user.id);
  const courses = field({ id: 'f-courses', label: 'المقررات (كل مقرر في سطر: الكود - الاسم)', multiline: true, rows: 5, required: f.needsCourses, maxlength: 1500, hint: 'مثال: CHEM101 - كيمياء عامة' });
  const reason = field({ id: 'f-reason', label: 'ملاحظات أو سبب الطلب', multiline: true, rows: 3, maxlength: 800 });
  const hours = field({ id: 'f-hours', label: 'عدد الساعات المطلوبة', type: 'number', min: 1, max: 30, inputmode: 'numeric' });
  const gpa = field({ id: 'f-gpa', label: 'المعدل المستهدف', type: 'number', min: 0, max: 4, step: '0.01', inputmode: 'decimal' });
  const transcriptOpts = [{ value: '', label: 'اختر السجل المرفوع' }].concat(
    transcripts.map(t => ({ value: t.id, label: `${t.name} (${fmtDate(t.createdAt, false)})` })));
  const transcript = field({ id: 'f-transcript', label: 'السجل الدراسي المرفوع', options: transcriptOpts, required: f.needsTranscript });
  const status = h('p', { class: 'field-error', role: 'alert' });

  const extras = [];
  if (f.id === 'adddrop' || f.id === 'concurrent') extras.push(courses);
  if (f.id === 'increase') extras.push(hours);
  if (f.id === 'gpa') extras.push(gpa);
  if (f.needsTranscript) extras.push(transcript);
  extras.push(reason);

  const form = h('form', { class: 'stack', novalidate: true },
    h('p', { class: 'lead', text: `${f.nameAr}: ${f.desc}` }),
    ...extras, status,
    h('button', { class: 'btn', type: 'submit' }, 'إرسال النموذج'));

  form.addEventListener('submit', e => {
    e.preventDefault();
    clearErrors(form);
    status.textContent = '';
    if (!periodOpen(f.id)) { status.textContent = 'هذا النموذج مغلق حالياً.'; return; }
    let ok = true;
    if (f.needsCourses && !ctrl(courses).value.trim()) ok = setFieldError(courses, 'اكتب المقررات المطلوبة') && false;
    if (f.id === 'increase' && !(Number(ctrl(hours).value) > 0)) ok = setFieldError(hours, 'اكتب عدد الساعات') && false;
    if (f.id === 'gpa' && ctrl(gpa).value === '') ok = setFieldError(gpa, 'اكتب المعدل المستهدف') && false;
    if (f.needsTranscript && !ctrl(transcript).value) ok = setFieldError(transcript, 'ارفع السجل الدراسي أولاً من صفحة السجل') && false;
    if (!ok) return;
    db.insert('requests', {
      formType: f.id,
      formName: f.nameAr,
      userId: ctx.user.id,
      studentCode: ctx.user.code || '',
      studentName: ctx.user.name,
      status: firstStep(),
      data: {
        courses: ctrl(courses).value.trim(),
        hours: ctrl(hours).value,
        targetGpa: ctrl(gpa).value,
        reason: ctrl(reason).value.trim()
      },
      transcriptId: f.needsTranscript ? ctrl(transcript).value : '',
      history: []
    });
    notify(ctx.user.id, 'تم استلام طلبك وهو الآن عند المرشد الأكاديمي', 'my-requests');
    toast('تم إرسال النموذج');
    ctx.go('my-requests');
  });

  ctx.openSheet(f.nameAr, form);
}

export function renderMyRequests(ctx) {
  const mine = db.list('requests', r => r.userId === ctx.user.id)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  if (!mine.length) {
    return h('section', { class: 'view' }, h('h1', { tabindex: '-1' }, 'طلباتي'), emptyState('لا توجد طلبات حتى الآن.'));
  }
  const rows = mine.map(r => [
    r.formName || r.formType,
    fmtDate(r.createdAt),
    badge(statusText(r.status), r.status === 'done' ? 'b-ok' : r.status === 'rejected' ? 'b-bad' : 'b-info')
  ]);
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'طلباتي'),
    table(['النموذج', 'تاريخ الإرسال', 'الحالة'], rows));
}

export function notifyStatus(request, text) {
  notify(request.userId, text, 'my-requests');
}
