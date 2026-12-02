/* Nạp mã đo lường Google sau khi trang đã hiện xong (hoặc ngay khi khách chạm/cuộn/gõ).
   Sự kiện phát sinh trước đó nằm chờ trong dataLayer, không mất.
   Search Console xác minh chủ sở hữu bằng thẻ meta google-site-verification ở trang chủ: không xóa thẻ đó. */
(function () {
  'use strict';
  var list = window.TD_LAZY_TAGS || [];
  var EVENTS = ['pointerdown', 'touchstart', 'keydown', 'scroll'];
  var done = false;

  function load() {
    if (done) return;
    done = true;
    EVENTS.forEach(function (n) { window.removeEventListener(n, load, true); });
    list.forEach(function (src) {
      var s = document.createElement('script');
      s.async = true;
      s.src = src;
      document.head.appendChild(s);
    });
  }

  EVENTS.forEach(function (n) { window.addEventListener(n, load, { capture: true, passive: true }); });
  function later() { setTimeout(load, 2500); }
  if (document.readyState === 'complete') later();
  else window.addEventListener('load', later);
})();
