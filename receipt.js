/* 티켓존 상품권 인수증 — 입력, 서명, 이미지 저장·공유 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- 인수 일시 기본값: 지금 ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function localNow() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  $('when').value = localNow();

  /* ---------- 상품권 줄 ---------- */
  var tbody = $('tbody');
  var PRICES = (window.TICKETZONE_PRICES && window.TICKETZONE_PRICES.rows) || [];

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  }
  function faceOf(sel) {
    if (!sel) return '';
    var o = sel.options[sel.selectedIndex];
    return (o && o.dataset.face) || '';
  }
  function faceFromName(name) {
    var m = String(name).match(/([0-9][0-9,]*)\s*(만|천)?\s*원/);
    if (!m) return '';
    var n = parseInt(m[1].replace(/,/g, ''), 10) || 0;
    if (m[2] === '만') n *= 10000;
    else if (m[2] === '천') n *= 1000;
    return String(n);
  }
  var OPTS = '<option value="">권종</option>' + PRICES.map(function (r) {
    return '<option value="' + esc(r.name) + '" data-face="' + faceFromName(r.name) + '">' + esc(r.name) + '</option>';
  }).join('');

  function won(n) { return (n || 0).toLocaleString('ko-KR') + '원'; }
  function num(v) { return parseInt(String(v).replace(/[^0-9]/g, ''), 10) || 0; }

  function fmtNum(v) {
    var n = num(v);
    return n > 0 ? n.toLocaleString('ko-KR') : '';
  }

  function recalc() {
    var total = 0;
    Array.prototype.forEach.call(tbody.querySelectorAll('.item'), function (it) {
      var unitEl = it.querySelector('.unit');
      var unit = unitEl ? num(unitEl.value) : num(faceOf(it.querySelector('.kind')));
      var qty = num(it.querySelector('.qty').value);
      var amt = unit * qty;
      it.querySelector('.amt').textContent = won(amt);
      total += amt;
    });
    $('total').textContent = won(total);
  }

  function addRow(kindName, qty, unitVal) {
    var it = document.createElement('div');
    it.className = 'item';
    it.innerHTML =
      '<select class="kind">' + OPTS + '</select>' +
      '<div class="itemprice"><span class="lb">단가</span>' +
      '<input class="unit" type="text" inputmode="numeric" placeholder="원">' +
      '<span class="lb lb-qty">수량</span>' +
      '<input class="qty" type="text" inputmode="numeric" value="' + (qty || '1') + '"></div>' +
      '<div class="itembar"><span class="lb">금액</span>' +
      '<span class="amt">0원</span>' +
      '<button type="button" class="del" aria-label="삭제">✕</button></div>';
    var sel = it.querySelector('.kind');
    var unitEl = it.querySelector('.unit');
    if (kindName) sel.value = kindName;
    if (unitVal !== undefined && unitVal !== null && String(unitVal) !== '') {
      unitEl.value = fmtNum(unitVal);
    } else if (kindName) {
      var f0 = faceOf(sel);
      unitEl.value = f0 ? fmtNum(f0) : '';
    }
    sel.addEventListener('change', function () {
      var f = faceOf(sel);
      unitEl.value = f ? fmtNum(f) : '';
      recalc(); updateSaveMsg(); saveDraft();
    });
    unitEl.addEventListener('input', function () {
      var raw = unitEl.value.replace(/[^0-9]/g, '').slice(0, 10);
      unitEl.value = raw ? parseInt(raw, 10).toLocaleString('ko-KR') : '';
    });
    it.addEventListener('input', function () { recalc(); updateSaveMsg(); saveDraft(); });
    it.querySelector('.del').addEventListener('click', function () {
      it.parentNode.removeChild(it);
      syncDel(); recalc(); updateSaveMsg(); saveDraft();
    });
    tbody.appendChild(it);
    syncDel(); recalc();
  }
  function syncDel() {
    var items = tbody.querySelectorAll('.item');
    Array.prototype.forEach.call(items, function (x) {
      x.querySelector('.del').style.visibility = items.length > 1 ? 'visible' : 'hidden';
    });
  }
  $('addRow').addEventListener('click', function () { addRow('', '1'); updateSaveMsg(); saveDraft(); });
  ['when', 'name', 'tel'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('input', function () { updateSaveMsg(); saveDraft(); });
  });
  addRow('', '1');

  /* ---------- 서명 ---------- */
  var cv = $('sig');
  var ctx = cv.getContext('2d');
  var hint = $('sighint');
  var signed = false;
  var sigData = '';
  var sigC = document.createElement('canvas');
  sigC.width = 1000; sigC.height = 618;
  function snapSig() {
    try {
      var sg = sigC.getContext('2d');
      sg.setTransform(1, 0, 0, 1, 0, 0);
      sg.clearRect(0, 0, sigC.width, sigC.height);
      if (signed && cv.width > 0 && cv.height > 0) sg.drawImage(cv, 0, 0, sigC.width, sigC.height);
    } catch (e) {}
  }
  function setSigFromData(url) {
    sigData = url;
    var im = new Image();
    im.onload = function () {
      var sg = sigC.getContext('2d');
      sg.setTransform(1, 0, 0, 1, 0, 0);
      sg.clearRect(0, 0, sigC.width, sigC.height);
      sg.drawImage(im, 0, 0, sigC.width, sigC.height);
    };
    im.src = url;
  }
  var drawing = false;
  var last = null;

  function fitCanvas() {
    var r = cv.parentNode.getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    var data = sigData;
    if (!data && signed) { try { data = cv.toDataURL(); } catch (e) {} }
    cv.width = Math.round(r.width * dpr);
    cv.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#14171c';
    ctx.lineWidth = 2.4;
    if (data) {
      var img = new Image();
      img.onload = function () { ctx.drawImage(img, 0, 0, r.width, r.height); };
      img.src = data;
    }
  }

  function pt(e) {
    var r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  cv.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    drawing = true; last = pt(e);
    if (!signed) { signed = true; hint.style.display = 'none'; }
  });
  cv.addEventListener('pointermove', function (e) {
    if (!drawing) return;
    var p = pt(e);
    ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    last = p;
  });
  function stop() {
    if (drawing && signed) { try { sigData = cv.toDataURL(); } catch (e) {} snapSig(); saveDraft(); }
    drawing = false; last = null;
  }
  cv.addEventListener('pointerup', stop);
  cv.addEventListener('pointercancel', stop);
  cv.addEventListener('pointerleave', stop);

  $('clearSig').addEventListener('click', function () {
    ctx.clearRect(0, 0, cv.width, cv.height);
    signed = false; sigData = ''; snapSig(); hint.style.display = '';
    saveDraft();
  });

  window.addEventListener('resize', fitCanvas);
  fitCanvas();

  /* ---------- 단계 이동 ---------- */
  var step = 1, LAST = 4, restored = false, loaded = false;
  var sts = document.querySelectorAll('#steps .st');
  var secs = document.querySelectorAll('.step');
  function go(n) {
    if (n < 1) n = 1;
    if (n > LAST) n = LAST;
    step = n;
    Array.prototype.forEach.call(secs, function (s) {
      s.hidden = Number(s.getAttribute('data-step')) !== n;
    });
    Array.prototype.forEach.call(sts, function (s) {
      var k = Number(s.getAttribute('data-s'));
      s.className = 'st' + (k === n ? ' on' : (k < n ? ' done' : ''));
    });
    $('prev').hidden = n === 1;
    $('next').hidden = n === LAST;
    window.scrollTo(0, 0);
    if (n === 3) fitCanvas();
    if (n === LAST) updateSaveMsg();
    if (n !== LAST) setPreview(false);
    if (loaded) saveDraft();
  }
  $('next').addEventListener('click', function () { go(step + 1); });
  $('prev').addEventListener('click', function () { go(step - 1); });
  Array.prototype.forEach.call(sts, function (s) {
    s.addEventListener('click', function () { go(Number(s.getAttribute('data-s'))); });
  });
  go(1);

  /* ---------- 임시 저장(새로고침해도 유지) ---------- */
  var DKEY = 'ticketzone.receipt.draft.v1';
  function saveDraft() {
    try {
      var items = Array.prototype.map.call(tbody.querySelectorAll('.item'), function (it) {
        return {
          kind: it.querySelector('.kind').value,
          unit: it.querySelector('.unit').value,
          qty: it.querySelector('.qty').value
        };
      });
      localStorage.setItem(DKEY, JSON.stringify({
        when: $('when').value, name: $('name').value, tel: $('tel').value,
        items: items, sig: sigData, step: step, prev: previewOpen
      }));
    } catch (e) {}
  }
  function restoreDraft() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(DKEY) || 'null'); } catch (e) {}
    if (!d) return;
    if (d.when) $('when').value = d.when;
    if (d.name) $('name').value = d.name;
    if (d.tel) $('tel').value = d.tel;
    if (d.items && d.items.length) {
      tbody.innerHTML = '';
      d.items.forEach(function (r) { addRow(r.kind || '', r.qty || '1', r.unit); });
    }
    if (d.sig) {
      sigData = d.sig; signed = true; hint.style.display = 'none'; setSigFromData(d.sig);
      var img = new Image();
      img.onload = function () {
        var r = cv.parentNode.getBoundingClientRect();
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
        ctx.restore();
      };
      img.src = d.sig;
    }
    if (d.step) go(d.step);
    recalc();
    if (d.prev && d.step === LAST) setPreview(true);
  }
  restoreDraft();
  restored = true; loaded = true; saveDraft();


  /* ---------- 티켓존 도장 ---------- */
  var STAMP_DATA = 'data:image/png;base64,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';
  var stampImg = new Image();
  stampImg.src = STAMP_DATA;

  /* ---------- 이미지 만들기 ---------- */
  function fmtWhen() {
    var v = $('when').value;
    if (!v) return '';
    var p = v.split('T');
    var d = p[0].split('-'), t = (p[1] || '00:00').split(':');
    return d[0] + '년 ' + parseInt(d[1], 10) + '월 ' + parseInt(d[2], 10) + '일 ' + t[0] + '시 ' + t[1] + '분';
  }

  function drawReceipt() {
    var W = 1080;
    var rows = [];
    Array.prototype.forEach.call(tbody.querySelectorAll('.item'), function (tr) {
      var kind = tr.querySelector('.kind').value.trim() || '상품권';
      var unitEl = tr.querySelector('.unit');
      var unit = unitEl ? num(unitEl.value) : num(faceOf(tr.querySelector('.kind')));
      var qty = num(tr.querySelector('.qty').value);
      if (unit > 0 && qty > 0) rows.push({ kind: kind, face: unit, qty: qty, amt: unit * qty });
    });
    var total = rows.reduce(function (s, r) { return s + r.amt; }, 0);

    var H = 730 + rows.length * 150 + 240;
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
    var x0 = 70, x1 = W - 70;

    g.fillStyle = '#0f2a4a';
    g.font = '400 64px "Black Han Sans", "Noto Sans KR", sans-serif';
    g.fillText('티켓존', x0, 100);
    g.fillStyle = '#14171c';
    g.font = '900 44px "Noto Sans KR", sans-serif';
    g.textAlign = 'right';
    g.fillText('상품권 인수증', x1, 100);
    g.textAlign = 'left';
    g.fillRect ? null : null;
    g.fillStyle = '#14171c'; g.fillRect(x0, 126, x1 - x0, 4);

    var y = 196;
    g.font = '500 30px "Noto Sans KR", sans-serif';
    g.fillStyle = '#4d5560';
    g.fillText('일시', x0, y);
    g.fillStyle = '#14171c';
    g.fillText(fmtWhen(), x0 + 190, y);
    y += 54;
    g.fillStyle = '#4d5560';
    g.fillText('인계자', x0, y);
    g.fillStyle = '#14171c';
    g.fillText('티켓존', x0 + 190, y);
    y += 54;
    g.fillStyle = '#4d5560';
    g.fillText('인수자', x0, y);
    g.fillStyle = '#14171c';
    g.fillText($('name').value.trim() || '', x0 + 190, y);
    g.fillStyle = '#4d5560';
    g.fillText('연락처', x0 + 600, y);
    g.fillStyle = '#14171c';
    g.fillText($('tel').value.trim() || '', x0 + 750, y);

    y += 50;
    rows.forEach(function (r) {
      g.strokeStyle = '#c9d2dc'; g.lineWidth = 2;
      g.strokeRect(x0, y, x1 - x0, 132);
      g.fillStyle = '#14171c';
      g.font = '800 32px "Noto Sans KR", sans-serif';
      g.fillText(r.kind, x0 + 24, y + 52);
      g.fillStyle = '#4d5560';
      g.font = '600 26px "Noto Sans KR", sans-serif';
      g.fillText('단가', x0 + 24, y + 104);
      g.fillStyle = '#14171c';
      g.fillText(won(r.face), x0 + 92, y + 104);
      g.fillStyle = '#4d5560';
      g.fillText('수량', x0 + 290, y + 104);
      g.fillStyle = '#14171c';
      g.fillText(r.qty + '장', x0 + 358, y + 104);
      g.font = '800 32px "Noto Sans KR", sans-serif';
      g.textAlign = 'right';
      g.fillText(won(r.amt), x1 - 24, y + 104);
      g.textAlign = 'left';
      y += 150;
    });

    y += 24;
    g.fillStyle = '#14171c'; g.fillRect(x0, y - 14, x1 - x0, 3);
    g.font = '900 34px "Noto Sans KR", sans-serif';
    g.fillText('합계', x0, y + 36);
    g.fillStyle = '#c0271d';
    g.textAlign = 'right';
    g.fillText(won(total), x1, y + 36);
    g.textAlign = 'left';
    y += 86;

    g.fillStyle = '#f4f7fb'; g.fillRect(x0, y, x1 - x0, 148);
    g.fillStyle = '#14171c';
    g.font = '500 25px "Noto Sans KR", sans-serif';
    g.fillText('위 기재된 상품권을 정히 수령(인수)하였음을 확인합니다.', x0 + 20, y + 40);
    g.fillText('본 상품권의 수령 이후 발생하는 분실, 훼손 및 부정 사용으로', x0 + 20, y + 82);
    g.fillText('인한 모든 민·형사상의 책임은 인수자 본인에게 있음을 확인합니다.', x0 + 20, y + 124);
    y += 190;

    g.fillStyle = '#4d5560';
    g.font = '600 26px "Noto Sans KR", sans-serif';
    g.fillText('서명', x0, y);
    y += 24;
    g.strokeStyle = '#14171c'; g.lineWidth = 2;
    g.strokeRect(x0, y, 420, 170);
    if (signed) {
      var bw = 400, bh = 150, ar = sigC.width / sigC.height;
      var dw = bw, dh = bw / ar;
      if (dh > bh) { dh = bh; dw = bh * ar; }
      g.drawImage(sigC, x0 + 10 + (bw - dw) / 2, y + 10 + (bh - dh) / 2, dw, dh);
    }
    g.fillStyle = '#7a8491';
    g.font = '400 22px "Noto Sans KR", sans-serif';
    g.fillText('티켓존 · 상품권 매입·판매', x0 + 520, y + 100);
    g.fillText(fmtWhen(), x0 + 520, y + 138);
    if (stampImg.complete && stampImg.naturalWidth > 0) {
      var ss = 122;
      g.drawImage(stampImg, x1 - ss, y + 36, ss, ss);
    }
    return c;
  }

  var previewOpen = false;
  function setPreview(open) {
    var box = $('preview');
    previewOpen = !!open;
    if (!open) {
      box.hidden = true; box.innerHTML = '';
      $('previewBtn').textContent = '미리보기';
      return;
    }
    var c = drawReceipt();
    box.innerHTML = '';
    var img = new Image();
    img.src = c.toDataURL('image/png');
    img.alt = '인수증 미리보기';
    box.appendChild(img);
    box.hidden = false;
    $('previewBtn').textContent = '미리보기 닫기';
  }
  $('previewBtn').addEventListener('click', function () {
    setPreview(!previewOpen);
    saveDraft();
  });

  /* ---------- 저장 / 공유 ---------- */
  function dataURLtoFile(dataUrl, name) {
    var a = dataUrl.split(','), mime = a[0].match(/:(.*?);/)[1];
    var b = atob(a[1]), u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return new File([u], name, { type: mime });
  }

  function fileName() {
    var nm = ($('name').value || '').trim().replace(/[\\/:*?"<>|]+/g, '');
    var m = ($('when').value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    var dt = m ? m[1] + '.' + m[2] + '.' + m[3] : '';
    return (nm || '티켓존') + '_' + (dt || '인수증') + '.png';
  }

  function dataURLtoBlob(dataUrl) {
    var a = dataUrl.split(','), mime = a[0].match(/:(.*?);/)[1];
    var bin = atob(a[1]), n = bin.length, u8 = new Uint8Array(n);
    for (var i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: mime });
  }

  function missingRequired() {
    var miss = [];
    if (!$('name').value.trim()) miss.push('인수자를 입력해주세요');
    if (!$('tel').value.trim()) miss.push('전화번호를 입력해주세요');
    var items = tbody.querySelectorAll('.item');
    var badKind = !items.length;
    Array.prototype.forEach.call(items, function (it) {
      if (!it.querySelector('.kind').value.trim()) badKind = true;
    });
    if (badKind) miss.push('상품권 권종을 선택해주세요');
    return miss;
  }

  var saveErr = document.createElement('p');
  saveErr.id = 'saveErr';
  saveErr.className = 'note';
  saveErr.style.color = '#c0271d';
  saveErr.style.fontWeight = '700';
  saveErr.style.whiteSpace = 'pre-line';
  saveErr.hidden = true;
  if ($('save') && $('save').parentNode && $('save').parentNode.parentNode) {
    $('save').parentNode.parentNode.insertBefore(saveErr, $('save').parentNode.nextSibling);
  }

  function updateSaveMsg() {
    var miss = missingRequired();
    var saveBtn = $('save');
    if (saveBtn) saveBtn.style.opacity = miss.length ? '.45' : '';
    if (saveErr && !miss.length) {
      saveErr.hidden = true;
      saveErr.textContent = '';
    }
  }
  updateSaveMsg();

  function guardRequired() {
    var miss = missingRequired();
    if (miss.length) {
      saveErr.textContent = miss.join('\n');
      saveErr.hidden = false;
      return false;
    }
    saveErr.hidden = true;
    return true;
  }

  $('save').addEventListener('click', function () {
    if (!guardRequired()) return;
    var c = drawReceipt();
    var blob = dataURLtoBlob(c.toDataURL('image/png'));
    var name = fileName();
    var objUrl = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = objUrl; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(objUrl); }, 60000);
  });

  $('newBtn').addEventListener('click', function () {
    if (!window.confirm('새 인수증을 쓸까요? 지금 내용은 지워집니다.')) return;
    try { localStorage.removeItem(DKEY); } catch (e) {}
    $('when').value = localNow();
    $('name').value = ''; $('tel').value = '';
    tbody.innerHTML = '';
    addRow('', '1');
    signed = false; sigData = ''; hint.style.display = '';
    snapSig();
    try { ctx.clearRect(0, 0, cv.width, cv.height); } catch (e) {}
    setPreview(false);
    updateSaveMsg();
    go(1);
  });

  $('share').addEventListener('click', function () {
    if (!guardRequired()) return;
    var c = drawReceipt();
    var url = c.toDataURL('image/png');
    var name = fileName();
    if (navigator.canShare) {
      try {
        var file = dataURLtoFile(url, name);
        if (navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: '티켓존 상품권 인수증' }).catch(function () {});
          return;
        }
      } catch (e) {}
    }
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  });

})();
