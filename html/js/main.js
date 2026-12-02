/* =====================================================================
   TIẾN ĐỨC — main.js  |  Vanilla JS, không thư viện ngoài
   ===================================================================== */
(function () {
  'use strict';

  /* Dán URL /exec của Web App Google Apps Script vào đây sau khi deploy CMS (xem
     gas/README.md). Rỗng = form vẫn validate/hiện thông báo cục bộ như trước nhưng
     KHÔNG gửi đi đâu — chỉ để tránh vỡ trang khi chưa deploy xong CMS. */
  var GAS_EXEC_URL = 'https://script.google.com/macros/s/AKfycbwuJx-20EuTcb_U1FhfFZgBxvn_fHmfCw0fjJ9oLlqC2lPNHM84uoJIGApgF5gvxKXp/exec';

  /* ---------- 1. Mobile menu ---------- */
  var toggle = document.querySelector('.nav-toggle');
  var navlist = document.getElementById('navlist');

  if (toggle && navlist) {
    toggle.addEventListener('click', function () {
      var open = navlist.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    navlist.addEventListener('click', function (e) {
      /* Mobile (≤900px): mục có submenu (vd DỊCH VỤ) bấm để xổ ra thay vì điều
         hướng ngay — desktop vẫn dùng hover nên bỏ qua nhánh này. */
      var submenuLink = e.target.closest('.has-submenu > a');
      if (submenuLink && window.matchMedia('(max-width:900px)').matches) {
        e.preventDefault();
        e.stopPropagation(); // chặn handler cuộn mượt ở mục 3 (cùng khớp a[href^="#"])
        var li = submenuLink.parentElement;
        var open = li.classList.toggle('is-open');
        submenuLink.setAttribute('aria-expanded', open ? 'true' : 'false');
        return;
      }

      if (e.target.closest('a')) {
        navlist.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* ---------- 2. Đánh dấu menu đang xem ---------- */
  var links = Array.prototype.slice.call(document.querySelectorAll('.navlist a[href^="#"]'));
  var targets = links
    .map(function (a) {
      return { link: a, el: document.querySelector(a.getAttribute('href')) };
    })
    .filter(function (t) { return t.el; });

  function markActive() {
    var y = window.scrollY + 140;
    var current = targets[0];
    for (var i = 0; i < targets.length; i++) {
      if (targets[i].el.offsetTop <= y) current = targets[i];
    }
    links.forEach(function (a) { a.classList.remove('is-active'); });
    if (current) current.link.classList.add('is-active');
  }

  /* Scroll-spy chỉ chạy trên chính trang chủ (nav single-page thật sự). Các
     trang con (dịch vụ, liên hệ...) tự cố định is-active riêng cho mục của
     mình trong HTML — kể cả khi trang con đó có vài anchor cục bộ (vd trang
     dịch vụ sân bay có #bang-gia, #doi-xe, #dat-xe), scroll-spy vẫn không
     được đụng vào vì sẽ đè mất is-active tĩnh của "DỊCH VỤ" một cách lộn xộn. */
  var path = location.pathname.replace(/index\.html$/, '');
  var isHomepage = path === '/' || path === '';
  if (isHomepage && targets.length > 1) {
    var ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        markActive();
        ticking = false;
      });
    }, { passive: true });
    markActive();
  }

  /* ---------- 3. Cuộn mượt tới section ---------- */
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute('href');
    if (id === '#' || id.length < 2) return;
    var el = document.querySelector(id);
    if (!el) return;
    e.preventDefault();
    var top = el.getBoundingClientRect().top + window.scrollY - 10;
    window.scrollTo({ top: top < 0 ? 0 : top, behavior: 'smooth' });
  });

  /* ---------- 3b. Đo lường từng nút bấm ----------
     Mỗi lượt bấm Gọi / Zalo / nút dẫn tới form "Đặt xe" gửi 2 nơi, kèm id nút + khu vực:
       - GA4 (gtag gắn thẳng trên mọi trang, GTM KHÔNG có thẻ GA4 nên không bị đếm đôi):
           call_click / zalo_click / book_click  - params cta_id, cta_section, cta_text
       - dataLayer cho GTM -> Google Ads conversion:
           event 'tienduc_contact', contact_type 'call' | 'zalo', cta_id, cta_section
         (CỐ Ý không dùng chung tên 'tienduc_conversion' của form để trigger cũ của form
         không bắn nhầm cho lượt gọi/Zalo.)
     Nút nào chưa có id thì tự đặt tên theo khu vực ("auto-<khu vực>-call") để vẫn phân biệt
     được - nhưng nên gắn id cta-* cố định cho nút mới để báo cáo không đổi tên theo layout.
     Không preventDefault: tel:/zalo.me phải điều hướng ngay trong lượt click gốc (xem
     ads-tracking.js), ping đo lường chỉ bắn song song. */
  var lastBookCta = '';

  /* ---------- 3a. Ghi nhớ lượt click quảng cáo (gclid) + gửi lead về CMS ----------
     Khách vào từ Google Ads có ?gclid=... (auto-tagging) - iPhone đôi khi chỉ có gbraid/
     wbraid. Lưu vào localStorage 90 ngày (đúng hạn Google Ads nhận conversion offline) vì
     khách hay xem trang khác rồi mới bấm Gọi. Chỉ GHI ĐÈ khi URL có click id mới - vào lại
     bằng link thường không xoá dấu vết quảng cáo cũ.
     Mỗi lượt Gọi / Zalo / gửi form -> ghi 1 dòng vào sheet Leads của CMS (tab "Chuyển đổi
     Ads"), admin xác minh khách thật rồi CMS xuất file cho Google Ads tự lấy về. */
  var CLICK_KEY = 'td_ad_click';
  var CLICK_TTL_MS = 90 * 24 * 3600 * 1000;

  function readAdClick() {
    try {
      var c = JSON.parse(localStorage.getItem(CLICK_KEY) || 'null');
      if (c && c.ts && Date.now() - c.ts < CLICK_TTL_MS) return c;
    } catch (err) { /* localStorage bị chặn (ẩn danh Safari cũ) - bỏ qua */ }
    return null;
  }

  (function captureAdClick() {
    var q = new URLSearchParams(location.search);
    /* tdgc = bản sao gclid do Final URL suffix của Google Ads gắn thêm (tdgc={gclid}).
       Safari (chống theo dõi) xoá tham số tên "gclid" nhưng không xoá tên lạ như tdgc -
       nên khách iPhone vẫn giữ được click id. */
    var gclid = q.get('gclid') || q.get('tdgc'), gbraid = q.get('gbraid'), wbraid = q.get('wbraid');
    if (!gclid && !gbraid && !wbraid) return;
    var c = {
      gclid: gclid || '', gbraid: gbraid || '', wbraid: wbraid || '',
      ts: Date.now(),
      landing: location.pathname,
      campaign: q.get('utm_campaign') || '',
      term: q.get('utm_term') || '',
      matchtype: q.get('matchtype') || ''
    };
    try { localStorage.setItem(CLICK_KEY, JSON.stringify(c)); } catch (err) {}
  })();

  function visitorId() {
    try {
      var v = localStorage.getItem('td_vid');
      if (!v) {
        v = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        localStorage.setItem('td_vid', v);
      }
      return v;
    } catch (err) { return ''; }
  }

  /** Thông tin nguồn gắn kèm mọi lead (lượt bấm lẫn form). */
  function adFields() {
    var c = readAdClick() || {};
    return {
      gclid: c.gclid || '', gbraid: c.gbraid || '', wbraid: c.wbraid || '',
      click_ts: c.ts ? new Date(c.ts).toISOString() : '',
      landing: c.landing || '', utm_campaign: c.campaign || '', utm_term: c.term || '',
      matchtype: c.matchtype || '',
      vid: visitorId(),
      page: location.pathname,
      device: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop'
    };
  }

  /** Gửi lượt bấm Gọi/Zalo về CMS. keepalive: request vẫn đi tiếp dù trình duyệt rời trang
     ngay sau đó (mở app gọi / Zalo). no-cors + text/plain: không preflight, không cần đọc
     kết quả - mất 1 ping cũng không ảnh hưởng gì tới khách. */
  function logLead(type, params) {
    if (!GAS_EXEC_URL) return;
    var body = adFields();
    body.formType = 'lead_event';
    body.type = type;
    body.cta_id = params.cta_id;
    body.cta_section = params.cta_section;
    try {
      fetch(GAS_EXEC_URL, {
        method: 'POST', mode: 'no-cors', keepalive: true, credentials: 'omit',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body)
      }).catch(function () {});
    } catch (err) {}
  }

  function ctaSection(el) {
    if (el.closest('.mobile-actionbar')) return 'mobile-bar';
    if (el.closest('.callnow')) return 'floating';
    if (el.closest('.site-header')) return 'header';
    if (el.closest('.site-footer')) return 'footer';
    if (el.closest('.promo-hero__form')) return 'hero-form';
    if (el.closest('.promo-hero, .hero')) return 'hero';
    var sec = el.closest('section[id]');
    return sec ? sec.id : 'other';
  }

  function trackCta(type, el) {
    var section = ctaSection(el);
    var params = {
      cta_id: el.id || ('auto-' + section + '-' + type),
      cta_section: section,
      cta_text: (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 60)
    };
    if (typeof window.gtag === 'function') window.gtag('event', type + '_click', params);
    if (type === 'call' || type === 'zalo') {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({
        event: 'tienduc_contact',
        contact_type: type,
        cta_id: params.cta_id,
        cta_section: params.cta_section
      });
      logLead(type, params);
    }
    return params;
  }

  document.addEventListener('click', function (e) {
    var link = e.target.closest('a[href^="tel:"], a[href*="zalo.me"], a[href="#dat-xe"]');
    if (!link) return;
    var href = link.getAttribute('href');
    if (href.indexOf('tel:') === 0) trackCta('call', link);
    else if (href === '#dat-xe') lastBookCta = trackCta('book', link).cta_id;
    else trackCta('zalo', link);
  }, true);

  /* ---------- 4. Form đặt xe / liên hệ ----------
     Validate cục bộ như cũ, sau đó gửi thật lên GAS doPost() qua fetch(). Content-Type
     text/plain (không phải application/json) để request ở lại dạng "simple request" —
     trình duyệt không gửi OPTIONS preflight trước, vì GAS không xử lý được OPTIONS (xem
     skill free-cms-static-site-pipeline, gas-backend-patterns.md mục 6). */
  var forms = Array.prototype.slice.call(document.querySelectorAll('form[novalidate]'));

  /* Số điện thoại Việt Nam — dùng chung cho cả form đặt xe lẫn form liên hệ.
     Luật CÙNG NỘI DUNG được cài lại ở phía server (normalizePhoneVn_ trong gas/Code.js):
     JS ở đây chỉ để báo lỗi ngay cho người dùng, ai tắt JS hoặc gọi thẳng doPost vẫn phải
     qua cửa server. Sửa luật thì SỬA CẢ HAI CHỖ.

     Chấp nhận (sau khi bỏ hết dấu cách/chấm/gạch/ngoặc):
       - Di động: 10 số, 0 + đầu số 3/5/7/8/9  -> 0964074043, 0862933233
       - Cố định: 11 số, bắt đầu 02 + mã vùng  -> 02033 xxx xxx (Quảng Ninh), 024 xxxx xxxx
       - Dạng quốc tế +84 / 0084 / 84 (11 số) được quy về dạng 0 rồi mới xét.
     "84..." chỉ coi là quốc tế khi dài đúng 11 số: số trong nước LUÔN bắt đầu bằng 0, nên
     không sợ nhầm với đầu số 084 (Vinaphone) — 0842074043 vẫn là di động hợp lệ. */
  function normalizePhoneVn(raw) {
    var v = String(raw || '').trim();
    var plus = v.charAt(0) === '+';
    var d = v.replace(/\D/g, '');
    if (plus && d.indexOf('84') === 0) return '0' + d.slice(2);
    if (d.indexOf('0084') === 0) return '0' + d.slice(4);
    if (d.indexOf('84') === 0 && d.length === 11) return '0' + d.slice(2);
    return d;
  }

  function isValidPhoneVn(raw) {
    return /^(0[35789]\d{8}|02\d{9})$/.test(normalizePhoneVn(raw));
  }

  function withLoading(button, run) {
    if (!button) return run();
    var originalText = button.innerHTML;
    button.disabled = true;
    button.innerHTML = 'Đang gửi...';
    return run().finally(function () {
      button.disabled = false;
      button.innerHTML = originalText;
    });
  }

  forms.forEach(function (form) {
    var msg = form.querySelector('[role="status"]');
    if (!msg) return;

    var submitBtn = form.querySelector('button[type="submit"]');
    var apiAction = form.dataset.apiAction || '';

    form.addEventListener('submit', function (e) {
      e.preventDefault();

      var fields = Array.prototype.slice.call(form.querySelectorAll('.field__input'));
      var invalid = null;

      fields.forEach(function (f) {
        var value = f.value.trim();
        var bad = f.required && !value;
        if (value && f.type === 'tel') {
          bad = bad || !isValidPhoneVn(value);
        }
        if (value && f.type === 'email') {
          bad = bad || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
        }
        f.classList.toggle('is-error', bad);
        if (bad && !invalid) invalid = f;
      });

      if (invalid) {
        var invalidFilled = invalid.value.trim();
        if (invalid.type === 'tel' && invalidFilled) {
          /* Nói rõ SAI Ở ĐÂU - "chưa đúng định dạng" chung chung khiến khách gõ đi gõ lại
             cùng 1 số mà không biết thiếu gì. */
          msg.textContent = 'Số điện thoại chưa đúng, Quý khách nhập giúp em số Việt Nam 10 số (ví dụ 0964074043) nhé.';
        } else if (invalid.type === 'email' && invalidFilled) {
          msg.textContent = 'Email chưa đúng định dạng, Quý khách kiểm tra lại giúp em nhé.';
        } else {
          msg.textContent = 'Quý khách vui lòng điền đầy đủ thông tin giúp em nhé.';
        }
        msg.classList.add('is-error');
        invalid.focus();
        return;
      }

      // Honeypot: field ẩn bằng CSS (.hp-field), người dùng thật không bao giờ điền.
      // Bot form-filler tự động điền vào mọi input kể cả ẩn — có giá trị là biết ngay bot.
      // Âm thầm báo "thành công" (không gửi gì) để không "dạy" bot biết nó bị phát hiện.
      var hp = form.querySelector('input[name="_hp"]');
      var isBot = hp && hp.value.trim();

      function showSuccess() {
        msg.classList.remove('is-error');
        msg.textContent = form.dataset.successMsg || 'Đã ghi nhận yêu cầu! Tiến Đức sẽ liên hệ lại với Quý khách trong ít phút.';
        form.reset();
        fields.forEach(function (f) {
          if (f.type === 'datetime-local') f.type = 'text';
        });
      }

      if (isBot) {
        showSuccess();
        return;
      }

      if (!GAS_EXEC_URL || !apiAction) {
        // Chưa deploy CMS / chưa dán URL — vẫn hiện thông báo để không vỡ trải nghiệm
        // demo, nhưng KHÔNG gửi đi đâu cả.
        showSuccess();
        return;
      }

      var payload = { formType: apiAction, _hp: '' };
      fields.forEach(function (f) {
        if (!f.name) return;
        /* Gửi số điện thoại ở dạng đã chuẩn hoá (0xxxxxxxxx) để Sheet, email thông báo và
           link tel: trong email đều đồng nhất, không lẫn "+84 96 407 40 43" với "0964074043"
           - server cũng tự chuẩn hoá lại lần nữa, đây chỉ là cho gọn. */
        payload[f.name] = f.type === 'tel' ? normalizePhoneVn(f.value) : f.value.trim();
      });
      /* Nguồn quảng cáo (gclid...) đi kèm đơn - server ghi thêm 1 dòng vào sheet Leads để
         admin xác minh khách thật và gửi lại cho Google Ads. Prefix "ad_" để không đụng tên
         ô form. */
      var src = adFields();
      Object.keys(src).forEach(function (k) { payload['ad_' + k] = src[k]; });
      payload.ad_cta_id = lastBookCta || 'direct';

      withLoading(submitBtn, function () {
        return fetch(GAS_EXEC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload),
        })
          .then(function (res) { return res.json(); })
          .then(function (json) {
            if (json && json.ok) {
              showSuccess();
              // Báo cho ads-tracking.js (nếu có, chỉ tồn tại ở trang chủ) rằng vừa có 1
              // chuyển đổi thật (không phải bot, không phải demo mode) - main.js cố tình
              // không biết gì về Google Ads, chỉ phát 1 sự kiện DOM chung.
              document.dispatchEvent(new CustomEvent('tienduc:conversion', { detail: { type: apiAction } }));
              // Đồng thời đẩy vào dataLayer để Google Tag Manager đọc được trực tiếp (GTM
              // Custom Event trigger chỉ nghe dataLayer.push, không nghe DOM CustomEvent ở trên).
              window.dataLayer = window.dataLayer || [];
              window.dataLayer.push({ event: 'tienduc_conversion', tienduc_type: apiAction });
              // GA4: đơn gửi THÀNH CÔNG (khác lượt bấm nút gửi), kèm nút đã dẫn khách tới form
              // (vd cta-book-mobilebar) - 'direct' nếu khách tự cuộn tới form.
              if (typeof window.gtag === 'function') {
                window.gtag('event', apiAction + '_success', {
                  form_id: form.id,
                  entry_cta: lastBookCta || 'direct'
                });
              }
            } else {
              msg.classList.add('is-error');
              /* Ưu tiên câu server trả về (vd "Số điện thoại không hợp lệ...", "Quý khách vui
                 lòng đợi ít giây...") - những câu đó nói đúng chỗ sai và đều đã được viết cho
                 khách đọc; chỉ rơi về câu chung khi server không nói gì. */
              msg.textContent = (json && json.error)
                ? json.error + ' Nếu cần gấp, Quý khách gọi hotline 0862 933 233 giúp em nhé.'
                : 'Có lỗi xảy ra, Quý khách vui lòng gọi trực tiếp hotline 0862 933 233 giúp em nhé.';
            }
          })
          .catch(function () {
            msg.classList.add('is-error');
            msg.textContent = 'Không gửi được yêu cầu (lỗi mạng), Quý khách vui lòng gọi trực tiếp hotline 0862 933 233 giúp em nhé.';
          });
      });
    });

    form.addEventListener('input', function (e) {
      if (e.target.classList.contains('field__input')) {
        e.target.classList.remove('is-error');
      }
    });
  });
})();
