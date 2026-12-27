(function () {
  var header = document.querySelector('.site-header');
  var toggle = document.querySelector('.nav-toggle');
  var menu = document.getElementById('nav-menu');

  function setMenu(open) {
    menu.classList.toggle('open', open);
    header.classList.toggle('menu-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  }

  toggle.addEventListener('click', function () {
    setMenu(!menu.classList.contains('open'));
  });
  menu.addEventListener('click', function (e) {
    if (e.target.tagName === 'A') setMenu(false);
  });

  window.addEventListener('scroll', function () {
    header.classList.toggle('scrolled', window.scrollY > 10);
  }, { passive: true });

  var year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  // Pre-select the inquiry topic when arriving from a section page (e.g. ?topic=art)
  var topic = new URLSearchParams(location.search).get('topic');
  var option = topic && document.querySelector('.contact-form option[data-topic="' + topic + '"]');
  if (option) option.selected = true;

  // ♥ 좋아요 · 조회수: 뉴스레터(inherit-newsletter-N) · 작가 이야기(art-story-N) · 전시 이야기(art-exhibit-story-N) 글에 자동으로 붙습니다.
  // 목록 페이지의 카드에도 ♥ 수 · 조회수가 자동으로 표시됩니다.
  // 숫자는 Supabase(supabase/likes.sql)에 저장됩니다.
  // 좋아요는 같은 브라우저에서 한 번만(다시 누르면 취소), 조회수는 같은 브라우저에서 하루 한 번만 올라갑니다.
  var LIKES = {
    url: 'https://qtmonyvtbxtmowkypqro.supabase.co',
    key: 'sb_publishable_s4oGHYXgTsreeAzo_o5klA_vnu4TLE9'  // 공개용 키(publishable). 비밀 키(secret / service_role)는 절대 넣지 마세요.
  };
  var SLUG_RE = /^(art-story|art-exhibit-story|inherit-newsletter)-\d{1,3}$/;
  var CARD_SLUG_RE = /^exhibit-\d{1,3}$/;  // 전시 이야기 목록의 전시 안내 카드(art-exhibitions.html#exhibit-N)
  var article = document.querySelector('article.story');
  var slug = (location.pathname.split('/').pop() || '').replace(/\.html$/, '');
  if (article && SLUG_RE.test(slug)) {
    var get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
    var set = function (k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
    var store = 'syfas-like:' + slug;
    var liked = get(store) === '1';
    var count = null;
    var views = null;
    var ready = !!(LIKES.url && LIKES.key);
    var fmt = function (n) { return n.toLocaleString('ko-KR'); };

    var box = document.createElement('div');
    box.className = 'like-box';
    box.innerHTML = '<p class="like-text">이 글이 도움이 되셨나요?</p>' +
      '<button type="button" class="like-btn"><span class="like-heart" aria-hidden="true">♥</span>' +
      '<span class="like-label">좋아요</span><span class="like-count"></span></button>' +
      '<p class="view-count"></p>';
    var btn = box.querySelector('.like-btn');
    var viewEl = box.querySelector('.view-count');
    var meta = article.querySelector('.story-meta');
    var metaView = null;
    var topBtn = null;
    if (meta) {
      metaView = document.createElement('span');
      metaView.className = 'meta-views';
      meta.appendChild(metaView);
      // 글 맨 위에도 작은 ♥ 버튼(휴대폰에서 글 끝까지 내리지 않아도 누를 수 있게)
      topBtn = document.createElement('button');
      topBtn.type = 'button';
      topBtn.className = 'meta-like';
      topBtn.innerHTML = '<span class="like-heart" aria-hidden="true">♥</span><span class="meta-like-label">좋아요</span><span class="like-count"></span>';
      meta.appendChild(topBtn);
    }
    var btns = topBtn ? [btn, topBtn] : [btn];

    var render = function () {
      btns.forEach(function (b) {
        b.classList.toggle('liked', liked);
        b.setAttribute('aria-pressed', String(liked));
        b.setAttribute('aria-label', liked ? '좋아요 취소' : '좋아요');
        b.querySelector('.like-count').textContent = count === null ? '' : fmt(count);
      });
      viewEl.textContent = views === null ? '' : '조회 ' + fmt(views);
      if (metaView) metaView.textContent = views === null ? '' : ' · 조회 ' + fmt(views);
    };
    var api = function (path, body) {
      var opts = { headers: { apikey: LIKES.key, 'Content-Type': 'application/json' } };
      if (!/^sb_/.test(LIKES.key)) opts.headers.Authorization = 'Bearer ' + LIKES.key;
      if (body) { opts.method = 'POST'; opts.body = JSON.stringify(body); }
      return fetch(LIKES.url.replace(/\/$/, '') + '/rest/v1/' + path, opts).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      });
    };

    var busy = false;
    var onLike = function () {
      if (busy) return;
      liked = !liked;
      set(store, liked ? '1' : null);
      if (count !== null) count = Math.max(0, count + (liked ? 1 : -1));
      btns.forEach(function (b) { b.classList.remove('pop'); void b.offsetWidth; if (liked) b.classList.add('pop'); });
      render();
      if (!ready) return;
      busy = true;
      api('rpc/like_post', { p_slug: slug, p_delta: liked ? 1 : -1 })
        .then(function (n) { if (typeof n === 'number') count = n; })
        .catch(function () {})
        .then(function () { busy = false; render(); });
    };
    btns.forEach(function (b) { b.addEventListener('click', onLike); });

    var anchor = article.querySelector('.nl-consult') || article.querySelector('.story-sources') || article.querySelector('.story-back');
    if (anchor) anchor.parentNode.insertBefore(box, anchor);
    else (article.querySelector('.story-inner') || article).appendChild(box);
    render();

    if (ready) {
      var viewKey = 'syfas-view:' + slug;
      var today = new Date().toISOString().slice(0, 10);
      var apply = function (row) { if (row) { views = row.views; count = row.likes; } else { views = 0; count = 0; } render(); };
      if (get(viewKey) !== today) {
        api('rpc/view_post', { p_slug: slug })
          .then(function (row) { set(viewKey, today); apply(row); })
          .catch(function () {});
      } else {
        api('post_stats?select=views,likes&slug=eq.' + encodeURIComponent(slug))
          .then(function (rows) { apply(rows[0]); })
          .catch(function () {});
      }
    }
  }

  // 전시 이야기 목록(art-exhibitions.html)의 전시 카드마다 ♥ 좋아요 버튼.
  // 해설 글이 있는 카드는 그 글(art-exhibit-story-N)과 숫자를 함께 쓰고, 없는 카드는 exhibit-N 으로 따로 셉니다.
  var likeCards = {};
  if (LIKES.url && LIKES.key && !article) {
    document.querySelectorAll('.news-item[id^="exhibit-"]').forEach(function (card) {
      var meta = card.querySelector('.news-meta');
      if (!meta) return;
      var detail = card.querySelector('a.news-detail[href]');
      var s = detail ? (detail.getAttribute('href') || '').split(/[?#]/)[0].replace(/\.html$/, '') : card.id;
      if (!(SLUG_RE.test(s) || CARD_SLUG_RE.test(s))) return;
      var cget = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
      var cset = function (k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
      var key = 'syfas-like:' + s;
      var st = { liked: cget(key) === '1', count: null, busy: false };
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'meta-like card-like';
      b.innerHTML = '<span class="like-heart" aria-hidden="true">♥</span><span class="meta-like-label">좋아요</span><span class="like-count"></span>';
      meta.appendChild(b);
      var draw = function () {
        b.classList.toggle('liked', st.liked);
        b.setAttribute('aria-pressed', String(st.liked));
        b.setAttribute('aria-label', st.liked ? '좋아요 취소' : '좋아요');
        b.querySelector('.like-count').textContent = st.count === null ? '' : st.count.toLocaleString('ko-KR');
      };
      b.addEventListener('click', function () {
        if (st.busy) return;
        st.liked = !st.liked;
        cset(key, st.liked ? '1' : null);
        if (st.count !== null) st.count = Math.max(0, st.count + (st.liked ? 1 : -1));
        b.classList.remove('pop'); void b.offsetWidth; if (st.liked) b.classList.add('pop');
        draw();
        st.busy = true;
        var o = { method: 'POST', headers: { apikey: LIKES.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_slug: s, p_delta: st.liked ? 1 : -1 }) };
        if (!/^sb_/.test(LIKES.key)) o.headers.Authorization = 'Bearer ' + LIKES.key;
        fetch(LIKES.url.replace(/\/$/, '') + '/rest/v1/rpc/like_post', o)
          .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
          .then(function (n) { if (typeof n === 'number') st.count = n; })
          .catch(function () {})
          .then(function () { st.busy = false; draw(); });
      });
      draw();
      (likeCards[s] = likeCards[s] || []).push({ st: st, draw: draw });
    });
    var lslugs = Object.keys(likeCards);
    if (lslugs.length) {
      var lh = { apikey: LIKES.key };
      if (!/^sb_/.test(LIKES.key)) lh.Authorization = 'Bearer ' + LIKES.key;
      fetch(LIKES.url.replace(/\/$/, '') + '/rest/v1/post_stats?select=slug,likes&slug=in.(' + lslugs.map(encodeURIComponent).join(',') + ')', { headers: lh })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (rows) {
          var got = {};
          rows.forEach(function (row) { got[row.slug] = row.likes; });
          lslugs.forEach(function (k) { likeCards[k].forEach(function (c) { if (c.st.count === null) c.st.count = got[k] || 0; c.draw(); }); });
        })
        .catch(function () {});
    }
  }

  // 목록 카드(작가 이야기 · 뉴스레터 · 전시 이야기)에 ♥ 수 · 조회수 표시
  if (LIKES.url && LIKES.key && !article) {
    var cards = {};
    document.querySelectorAll('a.story-card[href], .news-item a.news-detail[href]').forEach(function (a) {
      if (a.closest('.news-item[id^="exhibit-"]')) return;  // 전시 카드는 위의 ♥ 버튼이 숫자를 보여 줌
      var s = (a.getAttribute('href') || '').split(/[?#]/)[0].replace(/\.html$/, '');
      if (!SLUG_RE.test(s)) return;
      var card = a.classList.contains('story-card') ? a : a.closest('.news-item');
      var meta = card && card.querySelector(card === a ? '.story-card-meta' : '.news-meta');
      if (meta) (cards[s] = cards[s] || []).push(meta);
    });
    var slugs = Object.keys(cards);
    if (slugs.length) {
      var h = { apikey: LIKES.key };
      if (!/^sb_/.test(LIKES.key)) h.Authorization = 'Bearer ' + LIKES.key;
      fetch(LIKES.url.replace(/\/$/, '') + '/rest/v1/post_stats?select=slug,views,likes&slug=in.(' + slugs.map(encodeURIComponent).join(',') + ')', { headers: h })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (rows) {
          rows.forEach(function (row) {
            (cards[row.slug] || []).forEach(function (meta) {
              var el = document.createElement('span');
              el.className = 'card-stats';
              el.innerHTML = '<span class="card-heart" aria-hidden="true">♥</span> ' + row.likes.toLocaleString('ko-KR') +
                ' · 조회 ' + row.views.toLocaleString('ko-KR');
              el.setAttribute('aria-label', '좋아요 ' + row.likes + ', 조회 ' + row.views);
              meta.appendChild(el);
            });
          });
        })
        .catch(function () {});
    }
  }

  // Fade sections in as they scroll into view
  if ('IntersectionObserver' in window) {
    var items = document.querySelectorAll('.strength, .service, .person, .office, .about-text, .contact-form, .news-item, .art-card, .art-step, .art-point');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    items.forEach(function (el) {
      el.classList.add('reveal');
      io.observe(el);
    });
  }
  // 04 미술관 산책 영상: 분류 버튼, 누르면 유튜브 공식 플레이어(youtube-nocookie)로 재생
  var vgrid = document.querySelector('.video-grid');
  if (vgrid) {
    var vbtns = document.querySelectorAll('.video-filter button');
    vbtns.forEach(function (b) {
      b.addEventListener('click', function () {
        var f = b.getAttribute('data-filter');
        vbtns.forEach(function (x) { x.classList.toggle('active', x === b); });
        vgrid.querySelectorAll('.video-card').forEach(function (c) {
          c.hidden = !!f && c.getAttribute('data-cat') !== f;
        });
      });
    });
    var modal = document.querySelector('.video-modal');
    var frame = modal && modal.querySelector('.video-modal-frame');
    var closeModal = function () { if (modal.open) modal.close(); };
    vgrid.addEventListener('click', function (ev) {
      var t = ev.target.closest('.video-thumb');
      if (!t) return;
      var id = t.getAttribute('data-video');
      if (!modal || typeof modal.showModal !== 'function') {
        window.open('https://www.youtube.com/watch?v=' + id, '_blank', 'noopener');
        return;
      }
      var ifr = document.createElement('iframe');
      ifr.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0';
      ifr.title = t.getAttribute('aria-label') || 'YouTube 영상';
      ifr.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      ifr.referrerPolicy = 'strict-origin-when-cross-origin';
      ifr.allowFullscreen = true;
      frame.innerHTML = '';
      frame.appendChild(ifr);
      modal.classList.toggle('short', t.getAttribute('data-format') === 'short');
      modal.showModal();
    });
    if (modal) {
      modal.querySelector('.video-modal-close').addEventListener('click', closeModal);
      modal.addEventListener('click', function (ev) { if (ev.target === modal) closeModal(); });
      modal.addEventListener('close', function () { frame.innerHTML = ''; });
    }
  }
})();

// 첫 화면 그림 자동 넘김(7초) · 번호 버튼 · 멈춤 버튼
(function () {
  var hero = document.querySelector('.hero-full');
  if (!hero) return;
  var slides = hero.querySelectorAll('.hero-slide');
  var dots = hero.querySelectorAll('.hero-dots button');
  var pause = hero.querySelector('.hero-pause');
  var cur = 0, timer = null;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function show(i) {
    cur = (i + slides.length) % slides.length;
    slides.forEach(function (s, k) {
      s.classList.toggle('is-active', k === cur);
      if (k === cur) { var img = s.querySelector('img'); if (img) img.loading = 'eager'; }
    });
    dots.forEach(function (d, k) {
      d.classList.remove('is-active');
      if (k === cur) { void d.offsetWidth; d.classList.add('is-active'); }
      d.setAttribute('aria-current', k === cur ? 'true' : 'false');
    });
  }
  function start() { stop(); timer = setInterval(function () { show(cur + 1); }, 7000); }
  function stop() { if (timer) clearInterval(timer); timer = null; }
  function setPaused(p) {
    hero.classList.toggle('paused', p);
    pause.setAttribute('aria-pressed', String(p));
    pause.setAttribute('aria-label', p ? '그림 넘김 다시 시작' : '그림 넘김 멈춤');
    p ? stop() : start();
  }
  dots.forEach(function (d, k) { d.addEventListener('click', function () { show(k); if (!hero.classList.contains('paused')) start(); }); });
  pause.addEventListener('click', function () { setPaused(!hero.classList.contains('paused')); });
  if (reduce) setPaused(true); else start();
})();

// Latest Updates: 각 목록 페이지에서 가장 최근 글(번호가 가장 큰 글)을 찾아 카드 제목 · 링크를 자동으로 바꿉니다.
(function () {
  var cards = document.querySelectorAll('[data-latest]');
  if (!cards.length || !window.fetch || !window.DOMParser) return;
  cards.forEach(function (card) {
    var src = card.getAttribute('data-latest');
    fetch(src, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.text() : Promise.reject(); }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var best = null, bestNo = -1;
      doc.querySelectorAll(card.getAttribute('data-item')).forEach(function (el) {
        var noEl = el.querySelector(card.getAttribute('data-no'));
        var no = noEl ? parseInt(noEl.textContent.replace(/[^0-9]/g, ''), 10) : NaN;
        if (!isNaN(no) && no > bestNo) { bestNo = no; best = el; }
      });
      if (!best) return;
      var t = best.querySelector(card.getAttribute('data-title'));
      var sub = best.querySelector(card.getAttribute('data-sub'));
      if (t) card.querySelector('.update-title').textContent = t.textContent.trim();
      if (sub && sub.textContent.trim()) card.querySelector('.update-sub').textContent = sub.textContent.trim();
      var href = best.getAttribute('href');
      if (href) card.setAttribute('href', href.charAt(0) === '#' ? src + href : href);
      var cat = card.querySelector('.update-cat');
      if (cat && cat.textContent.indexOf('No.') < 0) cat.textContent += ' · No.' + bestNo;
    }).catch(function () {});
  });
})();

// 정부지원금: 신청 마지막 날(data-closes)이 지나면 '마감', 7일 이내면 '마감임박 D-n' 표시 (한국 시간 기준)
(function () {
  var items = document.querySelectorAll('[data-closes]');
  if (!items.length) return;
  var kst = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  var today = Date.parse(kst);
  Array.prototype.forEach.call(items, function (el) {
    var end = Date.parse(el.getAttribute('data-closes'));
    if (isNaN(end)) return;
    var left = Math.round((end - today) / 86400000);
    var badge = el.querySelector('.news-status');
    el.classList.toggle('is-closed', left < 0);
    el.classList.toggle('is-closing', left >= 0 && left <= 7);
    if (!badge) return;
    if (left < 0) { badge.textContent = '마감'; badge.hidden = false; }
    else if (left <= 7) { badge.textContent = left === 0 ? '오늘 마감' : '마감임박 D-' + left; badge.hidden = false; }
    else { badge.textContent = ''; badge.hidden = true; }
  });
})();
