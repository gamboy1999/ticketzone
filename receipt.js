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
