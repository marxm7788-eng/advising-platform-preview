/**
 * أدوات الأمان المشتركة: تجزئة كلمات المرور (PBKDF2 عبر SubtleCrypto)،
 * وتهريب النص قبل وضعه في HTML، وأرقام عشوائية آمنة، وتسجيل الخروج عند الخمول.
 */
(function () {
  'use strict';

  // نفس عدد التكرارات المستخدم في النسخ الاحتياطية المشفرة.
  const ITERATIONS = 180000;
  const PREFIX = 'pbkdf2$';
  const encoder = new TextEncoder();

  function toBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }

  function fromBase64(str) {
    const s = atob(str);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  async function derive(password, salt, iterations) {
    const material = await crypto.subtle.importKey('raw', encoder.encode(String(password)), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt, iterations: iterations, hash: 'SHA-256' }, material, 256);
    return new Uint8Array(bits);
  }

  function sameText(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  /** يعيد نصاً بالصيغة pbkdf2$iterations$salt$hash */
  async function hashPassword(password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await derive(password, salt, ITERATIONS);
    return PREFIX + ITERATIONS + '$' + toBase64(salt) + '$' + toBase64(hash);
  }

  function isHash(value) {
    return typeof value === 'string' && value.indexOf(PREFIX) === 0;
  }

  /**
   * يتحقق من كلمة المرور. إذا كان المخزن نصاً عادياً قديماً ونجحت المطابقة
   * يعيد needsUpgrade=true حتى يُحفظ بدلها تجزئة.
   */
  async function verifyPassword(password, stored) {
    if (!stored || password === undefined || password === null) return { ok: false, needsUpgrade: false };
    if (isHash(stored)) {
      const parts = stored.split('$');
      if (parts.length !== 4) return { ok: false, needsUpgrade: false };
      const iterations = parseInt(parts[1], 10);
      if (!iterations || iterations < 1000) return { ok: false, needsUpgrade: false };
      const hash = await derive(password, fromBase64(parts[2]), iterations);
      return { ok: sameText(toBase64(hash), parts[3]), needsUpgrade: false };
    }
    const ok = String(stored) === String(password);
    return { ok: ok, needsUpgrade: ok };
  }

  /** رقم صحيح عشوائي من 0 إلى max-1 باستخدام crypto.getRandomValues */
  function randomInt(max) {
    const limit = Math.floor(0x100000000 / max) * max;
    const buf = new Uint32Array(1);
    let value;
    do {
      crypto.getRandomValues(buf);
      value = buf[0];
    } while (value >= limit);
    return value % max;
  }

  /** كلمة عشوائية من الحروف والأرقام */
  function randomString(length) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    let out = '';
    for (let i = 0; i < length; i++) out += chars.charAt(randomInt(chars.length));
    return out;
  }

  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** خروج تلقائي بعد 30 دقيقة من عدم النشاط */
  const IDLE_LIMIT_MS = 30 * 60 * 1000;
  let idleTimer = null;
  let idleHandler = null;

  function startIdleLogout(onIdle) {
    const events = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'];
    function reset() {
      if (idleTimer) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(function () { onIdle(); }, IDLE_LIMIT_MS);
    }
    if (idleHandler) events.forEach(function (ev) { document.removeEventListener(ev, idleHandler, true); });
    idleHandler = reset;
    events.forEach(function (ev) { document.addEventListener(ev, idleHandler, true); });
    reset();
  }

  function stopIdleLogout() {
    if (idleTimer) window.clearTimeout(idleTimer);
    idleTimer = null;
    if (idleHandler) {
      ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'].forEach(function (ev) { document.removeEventListener(ev, idleHandler, true); });
    }
    idleHandler = null;
  }

  window.FOSSecurity = {
    hashPassword: hashPassword,
    verifyPassword: verifyPassword,
    isHash: isHash,
    randomInt: randomInt,
    randomString: randomString,
    escapeHtml: escapeHtml,
    startIdleLogout: startIdleLogout,
    stopIdleLogout: stopIdleLogout,
    IDLE_LIMIT_MS: IDLE_LIMIT_MS
  };
})();
