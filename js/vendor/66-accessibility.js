/**
 * تحسينات وصول بسيطة: العناصر القابلة للنقر التي ليست أزراراً أصلية
 * تصبح قابلة للتركيز بلوحة المفاتيح، وتعمل بزري Enter و Space.
 */
(function () {
  'use strict';

  function prepare(root) {
    if (!root || !root.querySelectorAll) return;
    const nodes = root.querySelectorAll('[onclick]');
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      const tag = el.tagName;
      if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') continue;
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
      if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
    }
  }

  function onKey(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const el = event.target;
    if (!el || !el.hasAttribute || !el.hasAttribute('onclick')) return;
    const tag = el.tagName;
    if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    event.preventDefault();
    el.click();
  }

  function init() {
    prepare(document.body);
    document.addEventListener('keydown', onKey, true);
    if (typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(function (records) {
        for (let i = 0; i < records.length; i++) {
          const added = records[i].addedNodes;
          for (let j = 0; j < added.length; j++) {
            if (added[j].nodeType === 1) prepare(added[j]);
          }
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
