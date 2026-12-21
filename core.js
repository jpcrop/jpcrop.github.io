/* 거래명세서 가공 엔진 — 원본 xlsx 의 서식/이미지/페이지 구성을 그대로 두고 XML 수준에서 가공 */
(function (root) {
  'use strict';
  var NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  var XDR = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';

  function colNum(s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64); return n; }
  function colStr(n) { var s = ''; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
  function splitRef(ref) { var m = /^\$?([A-Z]+)\$?(\d+)$/.exec(ref); return m ? { c: colNum(m[1]), r: +m[2] } : null; }
  function mkRef(c, r) { return colStr(c) + r; }
  function kids(el, name) { var out = []; for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 1 && (n.localName || n.nodeName) === name) out.push(n); return out; }
  function kid(el, name) { return kids(el, name)[0] || null; }
  function all(doc, name) { return Array.prototype.slice.call(doc.getElementsByTagNameNS('*', name)); }

  // 엑셀 ROUND 와 동일 (0.5 는 0에서 먼 쪽으로)
  function xround(x, digits) {
    var p = Math.pow(10, -digits);
    var v = Math.abs(x) / p;
    var r = Math.floor(v + 0.5 + 1e-9);
    return Math.sign(x) * r * p;
  }

  function parseShared(xml, DP) {
    if (!xml) return [];
    var doc = new DP().parseFromString(xml, 'application/xml');
    return all(doc, 'si').map(function (si) {
      var txt = '';
      (function walk(n) {
        for (var k = n.firstChild; k; k = k.nextSibling) {
          if (k.nodeType !== 1) continue;
          var ln = k.localName || k.nodeName;
          if (ln === 'rPh' || ln === 'phoneticPr') continue;
          if (ln === 't') txt += k.textContent; else walk(k);
        }
      })(si);
      return txt;
    });
  }

  function resolvePath(base, target) {
    if (target.charAt(0) === '/') return target.slice(1);
    var parts = base.split('/'); parts.pop();
    target.split('/').forEach(function (p) { if (p === '..') parts.pop(); else if (p !== '.') parts.push(p); });
    return parts.join('/');
  }
  function relsPath(p) { var i = p.lastIndexOf('/'); return p.slice(0, i) + '/_rels/' + p.slice(i + 1) + '.rels'; }

  async function process(buf, opts) {
    opts = opts || {};
    var JSZip = opts.JSZip || root.JSZip;
    var DP = opts.DOMParser || root.DOMParser;
    var XS = opts.XMLSerializer || root.XMLSerializer;
    var rate = opts.rate != null ? +opts.rate : 151.2;
    var vatIncluded = !!opts.vatIncluded;   // 원본 단가가 부가세 포함가인 경우 (신세계푸드)
    var sumNewPrice = !!opts.sumNewPrice;   // 소계·총계에 새 단가 열 합계도 넣기
    var vendorName = opts.vendorName || '웰스토리';
    var zip = await JSZip.loadAsync(buf);

    // ---------- 시트 찾기 ----------
    var wbXml = await zip.file('xl/workbook.xml').async('string');
    var wbDoc = new DP().parseFromString(wbXml, 'application/xml');
    var sheetEl = all(wbDoc, 'sheet')[0];
    var rid = sheetEl.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || sheetEl.getAttribute('r:id');
    var sheetName = sheetEl.getAttribute('name');
    var wbRels = new DP().parseFromString(await zip.file('xl/_rels/workbook.xml.rels').async('string'), 'application/xml');
    var sheetPath = null;
    all(wbRels, 'Relationship').forEach(function (r) { if (r.getAttribute('Id') === rid) sheetPath = resolvePath('xl/workbook.xml', r.getAttribute('Target')); });
    var sstFile = zip.file('xl/sharedStrings.xml');
    var sst = parseShared(sstFile ? await sstFile.async('string') : '', DP);

    var stylesFile = zip.file('xl/styles.xml');
    var stDoc = stylesFile ? new DP().parseFromString(await stylesFile.async('string'), 'application/xml') : null;
    var cellXfs = stDoc ? all(stDoc, 'cellXfs')[0] : null;
    var xfList = cellXfs ? kids(cellXfs, 'xf') : [];
    var stylesTouched = false, styleCache = {};
    // 텍스트(@) 서식 셀을 숫자 서식으로 바꾼 스타일 번호
    function numStyle(sIdx, fmtId) {
      if (!cellXfs) return sIdx;
      var xf = xfList[+sIdx || 0]; if (!xf) return sIdx;
      var cur = +(xf.getAttribute('numFmtId') || 0);
      if (cur !== 49) return sIdx;
      var key = sIdx + ':' + fmtId; if (styleCache[key] != null) return styleCache[key];
      var nx = xf.cloneNode(true); nx.setAttribute('numFmtId', fmtId); nx.setAttribute('applyNumberFormat', '1');
      cellXfs.appendChild(nx); xfList.push(nx); cellXfs.setAttribute('count', xfList.length);
      stylesTouched = true;
      return (styleCache[key] = xfList.length - 1);
    }
    var doc = new DP().parseFromString(await zip.file(sheetPath).async('string'), 'application/xml');
    var sheetData = all(doc, 'sheetData')[0];

    // 드로잉(이미지) 문서
    var drawDoc = null, drawPath = null;
    var sRels = zip.file(relsPath(sheetPath));
    if (sRels) {
      var srd = new DP().parseFromString(await sRels.async('string'), 'application/xml');
      all(srd, 'Relationship').forEach(function (r) {
        if (/\/drawing$/.test(r.getAttribute('Type'))) drawPath = resolvePath(sheetPath, r.getAttribute('Target'));
      });
      if (drawPath && zip.file(drawPath)) drawDoc = new DP().parseFromString(await zip.file(drawPath).async('string'), 'application/xml');
    }

    // ---------- 셀 헬퍼 ----------
    function rows() { return kids(sheetData, 'row'); }
    function rowNum(row) { return +row.getAttribute('r'); }
    function cellsOf(row) { return kids(row, 'c'); }
    function cellCol(c) { return splitRef(c.getAttribute('r')).c; }
    function rowMap() { var m = {}; rows().forEach(function (r) { m[rowNum(r)] = r; }); return m; }
    function getCell(row, col) { var cs = cellsOf(row); for (var i = 0; i < cs.length; i++) if (cellCol(cs[i]) === col) return cs[i]; return null; }
    function ensureCell(row, col, styleFrom) {
      var c = getCell(row, col); if (c) return c;
      c = doc.createElementNS(NS, 'c');
      c.setAttribute('r', mkRef(col, rowNum(row)));
      if (styleFrom && styleFrom.getAttribute('s')) c.setAttribute('s', styleFrom.getAttribute('s'));
      var after = null; cellsOf(row).some(function (x) { if (cellCol(x) > col) { after = x; return true; } return false; });
      row.insertBefore(c, after);
      return c;
    }
    function val(c) {
      if (!c) return null;
      var t = c.getAttribute('t'); var v = kid(c, 'v');
      if (t === 's') return v ? sst[+v.textContent] : null;
      if (t === 'inlineStr') { var is = kid(c, 'is'); return is ? is.textContent : null; }
      if (t === 'str' || t === 'e') return v ? v.textContent : null;
      if (t === 'b') return v ? v.textContent === '1' : null;
      return v ? +v.textContent : null;
    }
    function num(c) { var v = val(c); if (typeof v === 'number') return v; if (typeof v === 'string') { var n = parseFloat(v.replace(/,/g, '')); return isNaN(n) ? null : n; } return null; }
    function txt(c) { var v = val(c); return v == null ? '' : String(v); }
    function clearCell(c) { while (c.firstChild) c.removeChild(c.firstChild); c.removeAttribute('t'); }
    function setFormula(c, f, v) { clearCell(c); var fe = doc.createElementNS(NS, 'f'); fe.textContent = f; c.appendChild(fe); var ve = doc.createElementNS(NS, 'v'); ve.textContent = String(v); c.appendChild(ve); }
    function setNum(c, v) { clearCell(c); var ve = doc.createElementNS(NS, 'v'); ve.textContent = String(v); c.appendChild(ve); }
    function setText(c, s) { clearCell(c); c.setAttribute('t', 'inlineStr'); var is = doc.createElementNS(NS, 'is'); var t = doc.createElementNS(NS, 't'); t.textContent = s; is.appendChild(t); c.appendChild(is); }
    function norm(s) { return String(s || '').replace(/\s+/g, ''); }
    function fixStyle(c, fmtId) { if (!c) return; var s0 = c.getAttribute('s') || '0'; var s1 = numStyle(s0, fmtId); if (String(s1) !== s0) c.setAttribute('s', s1); }
    // 숫자처럼 생긴 텍스트 셀을 진짜 숫자로
    function toNumber(c, fmtId) {
      if (!c) return null; var t = c.getAttribute('t');
      if (t === 's' || t === 'inlineStr' || t === 'str') { var n = num(c); if (n == null) return null; setNum(c, n); fixStyle(c, fmtId); return n; }
      fixStyle(c, fmtId); return num(c);
    }

    // ---------- 헤더 찾기 ----------
    var H = null;
    rows().some(function (row) {
      var m = {};
      cellsOf(row).forEach(function (c) { var t = norm(txt(c)); if (t) { (m[t] = m[t] || []).push(cellCol(c)); } });
      function pick() { for (var i = 0; i < arguments.length; i++) if (m[arguments[i]]) return { key: arguments[i], cols: m[arguments[i]] }; return null; }
      var pr = pick('단가', '평균단가', '판매단가'), su = pick('공급가액', '금액'), tx = pick('세액', '부가세'), to = pick('총액', '합계', '합계금액');
      if (pr && su && tx && to) {
        H = { row: rowNum(row), price: pr.cols[0], priceLabel: pr.key, priceCount: pr.cols.length, supply: su.cols[0], tax: tx.cols[0], total: to.cols[0],
          no: (m['NO'] || m['No'] || m['순번'] || [0])[0], date: (m['입고일자'] || m['입고일'] || m['일자'] || m['납품일자'] || [2])[0], code: (m['품목코드'] || [0])[0],
          name: (m['품명'] || m['품목명'] || [0])[0], spec: (m['규격'] || [0])[0], qty: (m['수량'] || [0])[0], unit: (m['단위'] || [0])[0] };
        return true;
      }
      return false;
    });
    if (!H) throw new Error('헤더(단가·금액·세액·합계)를 찾지 못했어요. ' + vendorName + '에서 내려받은 원본 파일이 맞는지 확인해 주세요.');
    if (H.priceCount > 1) throw new Error('이미 가공된 파일 같아요 (단가 열이 2개). ' + vendorName + ' 원본 파일을 넣어 주세요.');
    if (!H.qty) throw new Error('수량 열을 찾지 못했어요.');

    var K = H.supply; // 새 단가 열이 들어갈 자리 (원본 공급가액 자리)

    // ---------- 1) 열 삽입 ----------
    function shiftRefStr(ref, fn) {
      return ref.replace(/(\$?)([A-Z]{1,3})(\$?)(\d+)/g, function (_, d1, c, d2, r) { var o = fn(colNum(c), +r); return d1 + colStr(o.c) + d2 + o.r; });
    }
    var headerStyleCell = null;
    rows().forEach(function (row) {
      var r = rowNum(row);
      var cs = cellsOf(row);
      if (!cs.length) return;
      var prev = null;
      cs.forEach(function (c) { var col = cellCol(c); if (col >= K) c.setAttribute('r', mkRef(col + 1, r)); else if (col === K - 1) prev = c; });
      var priceCell = getCell(row, H.price);
      var nc = ensureCell(row, K, null);
      var src = prev || priceCell;
      if (src && src.getAttribute('s')) nc.setAttribute('s', src.getAttribute('s'));
      if (r === H.row && priceCell) { nc.setAttribute('s', priceCell.getAttribute('s') || '0'); headerStyleCell = priceCell; }
      row.removeAttribute('spans');
    });
    // 병합
    var mergeParent = all(doc, 'mergeCells')[0];
    function merges() { return mergeParent ? kids(mergeParent, 'mergeCell') : []; }
    merges().forEach(function (m) {
      var p = m.getAttribute('ref').split(':'); var a = splitRef(p[0]), b = splitRef(p[1] || p[0]);
      if (a.c >= K) { a.c++; b.c++; } else if (b.c >= K) { b.c++; }
      m.setAttribute('ref', mkRef(a.c, a.r) + ':' + mkRef(b.c, b.r));
    });
    // 열 너비
    var colsEl = all(doc, 'cols')[0];
    if (colsEl) {
      kids(colsEl, 'col').forEach(function (ce) {
        var mn = +ce.getAttribute('min'), mx = +ce.getAttribute('max');
        if (mn >= K) { ce.setAttribute('min', mn + 1); ce.setAttribute('max', mx + 1); }
        else if (mx >= K) {
          ce.setAttribute('max', K - 1);
          var c2 = ce.cloneNode(true); c2.setAttribute('min', K + 1); c2.setAttribute('max', mx + 1);
          colsEl.insertBefore(c2, ce.nextSibling);
        }
      });
      var nce = doc.createElementNS(NS, 'col');
      nce.setAttribute('min', K); nce.setAttribute('max', K); nce.setAttribute('width', '7.77734375'); nce.setAttribute('customWidth', '1');
      var before = null; kids(colsEl, 'col').some(function (ce) { if (+ce.getAttribute('min') > K) { before = ce; return true; } return false; });
      colsEl.insertBefore(nce, before);
    }
    // 원본 단가 열(병합 포함) 숨기기 — 기존 가공 파일과 동일
    if (colsEl && opts.hideOrigPrice !== false) {
      for (var hcI = H.price; hcI < K; hcI++) {
        var hit = null;
        kids(colsEl, 'col').some(function (ce) { var mn = +ce.getAttribute('min'), mx = +ce.getAttribute('max'); if (mn <= hcI && hcI <= mx) { hit = ce; return true; } return false; });
        if (hit) {
          var mn = +hit.getAttribute('min'), mx = +hit.getAttribute('max');
          if (mn < hcI) { var pre = hit.cloneNode(true); pre.setAttribute('max', hcI - 1); colsEl.insertBefore(pre, hit); }
          if (mx > hcI) { var post = hit.cloneNode(true); post.setAttribute('min', hcI + 1); colsEl.insertBefore(post, hit.nextSibling); }
          hit.setAttribute('min', hcI); hit.setAttribute('max', hcI); hit.setAttribute('hidden', '1');
        } else {
          var ne = doc.createElementNS(NS, 'col'); ne.setAttribute('min', hcI); ne.setAttribute('max', hcI); ne.setAttribute('width', '9'); ne.setAttribute('hidden', '1'); ne.setAttribute('customWidth', '1');
          var bf = null; kids(colsEl, 'col').some(function (ce) { if (+ce.getAttribute('min') > hcI) { bf = ce; return true; } return false; });
          colsEl.insertBefore(ne, bf);
        }
      }
    }
    // 이미지 위치
    function anchors() { if (!drawDoc) return []; return all(drawDoc, 'from').concat(all(drawDoc, 'to')).filter(function (e) { return e.namespaceURI === XDR; }); }
    if (drawDoc) {
      all(drawDoc, 'twoCellAnchor').concat(all(drawDoc, 'oneCellAnchor')).forEach(function (a) {
        var fr = kid(a, 'from'), to = kid(a, 'to');
        var fc = fr ? +kid(fr, 'col').textContent : null;
        if (fc != null && fc >= K - 1) { kid(fr, 'col').textContent = fc + 1; if (to) kid(to, 'col').textContent = +kid(to, 'col').textContent + 1; }
        else if (to) { var tc = +kid(to, 'col').textContent, to2 = +kid(to, 'colOff').textContent; if (tc > K - 1 || (tc === K - 1 && to2 > 0)) kid(to, 'col').textContent = tc + 1; }
      });
    }
    // 인쇄영역 등 이름 정의
    var dnShiftCol = function (c, r) { return { c: c >= K ? c + 1 : c, r: r }; };
    all(wbDoc, 'definedName').forEach(function (d) { d.textContent = shiftRefStr(d.textContent, dnShiftCol); });
    var cB = all(doc, 'colBreaks')[0];
    if (cB) kids(cB, 'brk').forEach(function (b) { var id = +b.getAttribute('id'); if (id >= K - 1) b.setAttribute('id', id + 1); });

    // 열 위치 재계산
    var C = {};
    Object.keys(H).forEach(function (k) { C[k] = (typeof H[k] === 'number' && k !== 'row' && k !== 'priceCount' && H[k] >= K) ? H[k] + 1 : H[k]; });
    C.newPrice = K;
    // 헤더 '단가'
    var hRow = rowMap()[H.row];
    var hc = ensureCell(hRow, K, headerStyleCell); setText(hc, H.priceLabel);
    var supLabel = norm(txt(getCell(hRow, C.supply)));
    // 페이지마다 반복되는 머리글에도 같은 이름 넣기
    rows().forEach(function (row) {
      if (rowNum(row) === H.row) return;
      var pc = getCell(row, C.price);
      if (pc && norm(txt(pc)) === H.priceLabel && norm(txt(getCell(row, C.supply))) === supLabel) {
        var c2 = ensureCell(row, K, pc); c2.setAttribute('s', pc.getAttribute('s') || '0'); setText(c2, H.priceLabel);
      }
    });

    // ---------- 2) 행 분류 / 빠진 소계 삽입 ----------
    var DATE_RE = /^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})/;
    function dateOf(row) {
      var c = getCell(row, C.date); var v = val(c);
      if (typeof v === 'number' && v > 20000 && v < 80000) { var d = new Date(Math.round((v - 25569) * 86400000)); return d.getUTCFullYear() + '/' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '/' + ('0' + d.getUTCDate()).slice(-2); }
      if (typeof v === 'string') { var m = DATE_RE.exec(v.trim()); if (m) return m[1] + '/' + ('0' + m[2]).slice(-2) + '/' + ('0' + m[3]).slice(-2); }
      return null;
    }
    function labelOf(row) {
      var found = null;
      cellsOf(row).some(function (c) { var col = cellCol(c); if (col > C.price) return false; var t = norm(txt(c)); if (t === '소계') { found = 'sub'; return true; } if (t === '총계' || t === '합계' || t === '총합계') { found = 'total'; return true; } return false; });
      return found;
    }
    function classify() {
      var out = [];
      rows().forEach(function (row) {
        var r = rowNum(row);
        if (r <= H.row) return;
        var lab = labelOf(row);
        if (lab) { out.push({ type: lab, r: r, row: row }); return; }
        var d = dateOf(row);
        if (d && num(getCell(row, C.price)) != null && num(getCell(row, C.qty)) != null) out.push({ type: 'data', r: r, row: row, date: d });
      });
      return out;
    }

    function insertRowAfter(after, template, label) {
      // 뒤쪽 행 밀기
      rows().forEach(function (row) {
        var r = rowNum(row); if (r <= after) return;
        row.setAttribute('r', r + 1);
        cellsOf(row).forEach(function (c) { c.setAttribute('r', mkRef(cellCol(c), r + 1)); });
      });
      var tplMerges = [];
      merges().forEach(function (m) {
        var p = m.getAttribute('ref').split(':'); var a = splitRef(p[0]), b = splitRef(p[1] || p[0]);
        if (a.r === template && b.r === template) tplMerges.push([a.c, b.c]);
        if (a.r > after) { a.r++; b.r++; } else if (b.r > after) { b.r++; }
        m.setAttribute('ref', mkRef(a.c, a.r) + ':' + mkRef(b.c, b.r));
      });
      if (drawDoc) anchors().forEach(function (e) { var re = kid(e, 'row'); if (+re.textContent >= after) re.textContent = +re.textContent + 1; });
      var rB = all(doc, 'rowBreaks')[0];
      if (rB) kids(rB, 'brk').forEach(function (b) { var id = +b.getAttribute('id'); if (id > after) b.setAttribute('id', id + 1); });
      var shiftRow = function (c, r) { return { c: c, r: r > after ? r + 1 : r }; };
      all(wbDoc, 'definedName').forEach(function (d) { d.textContent = shiftRefStr(d.textContent, shiftRow); });
      // 새 행 = 템플릿 복제 (템플릿 행 번호는 이미 밀렸을 수 있음)
      var m = rowMap();
      var tplRow = m[template > after ? template + 1 : template];
      var nr = tplRow.cloneNode(true);
      nr.setAttribute('r', after + 1);
      cellsOf(nr).forEach(function (c) { c.setAttribute('r', mkRef(cellCol(c), after + 1)); clearCell(c); });
      var next = null; rows().some(function (row) { if (rowNum(row) > after + 1) { next = row; return true; } return false; });
      sheetData.insertBefore(nr, next);
      var lc = ensureCell(nr, C.date, getCell(nr, C.no)); setText(lc, label);
      if (mergeParent) tplMerges.forEach(function (pr) {
        var me = doc.createElementNS(NS, 'mergeCell'); me.setAttribute('ref', mkRef(pr[0], after + 1) + ':' + mkRef(pr[1], after + 1)); mergeParent.appendChild(me);
      });
      inserted.push({ after: after, label: label });
    }

    var inserted = [];
    for (var guard = 0; guard < 2000; guard++) {
      var list = classify();
      var subTpl = null, totTpl = null; list.forEach(function (x) { if (x.type === 'sub' && !subTpl) subTpl = x.r; if (x.type === 'total') totTpl = x.r; });
      var open = null, need = null, lastSub = null, hasTotal = false;
      for (var i = 0; i < list.length && !need; i++) {
        var x = list[i];
        if (x.type === 'data') {
          if (open && open.date !== x.date) need = open.last;
          else if (!open) open = { date: x.date, last: x.r }; else open.last = x.r;
        } else if (x.type === 'sub') { if (open) { open = null; lastSub = x.r; } }
        else if (x.type === 'total') { hasTotal = true; if (open) need = open.last; break; }
      }
      if (!need && open) need = open.last;
      if (need) { var lastData = list.filter(function (y) { return y.type === 'data'; }).slice(-1)[0]; insertRowAfter(need, subTpl || lastData.r, '소계'); continue; }
      if (!hasTotal && lastSub) { insertRowAfter(lastSub, totTpl || lastSub, '총계'); continue; }
      break;
    }

    // ---------- 3) 수식 넣기 ----------
    var L = { o: colStr(C.price), j: colStr(C.qty), r: colStr(C.newPrice), s: colStr(C.supply), u: colStr(C.tax), w: colStr(C.total) };
    var list = classify();
    var groups = [], cur = null, subs = [], grand = { supply: 0, tax: 0, total: 0, orig: 0, origTax: 0 }, totalRowInfo = null;
    list.forEach(function (x) {
      var row = x.row, r = x.r;
      if (x.type === 'data') {
        var origSupply = num(getCell(row, C.supply)) || 0, origTax = num(getCell(row, C.tax)) || 0;
        var J = toNumber(getCell(row, C.qty), 0), O = toNumber(getCell(row, C.price), 3);
        var np = xround(O * rate / 100, -1);
        var taxable = origTax !== 0;
        var useVat = vatIncluded && taxable;
        var sup = useVat ? xround(np * J / 1.1, 0) : xround(np * J, 0);
        var tax = taxable ? xround(sup / 10, 0) : 0;
        var cR = ensureCell(row, C.newPrice), cS = ensureCell(row, C.supply), cU = ensureCell(row, C.tax), cW = ensureCell(row, C.total);
        setFormula(cR, 'ROUND((' + L.o + r + '*' + rate + '%),-1)', np);
        setFormula(cS, 'ROUND((' + L.r + r + '*' + L.j + r + (useVat ? '/1.1' : '') + '),0)', sup);
        if (taxable) setFormula(cU, 'ROUND((' + L.s + r + '/10),0)', tax); else setNum(cU, 0);
        setFormula(cW, taxable ? (L.s + r + '+' + L.u + r) : (L.s + r), sup + tax);
        [cR, cS, cU, cW].forEach(function (c) { fixStyle(c, 3); });
        if (!cur || cur.date !== x.date || cur.closed) { cur = { date: x.date, first: r, items: [], supply: 0, tax: 0, total: 0, origSupply: 0, origTax: 0 }; groups.push(cur); }
        cur.np = (cur.np || 0) + np;
        cur.items.push({ r: r, no: txt(getCell(row, C.no)), code: H.code ? txt(getCell(row, C.code)) : '', name: H.name ? txt(getCell(row, C.name)) : '', spec: H.spec ? txt(getCell(row, C.spec)) : '', unit: H.unit ? txt(getCell(row, C.unit)) : '', qty: J, price: O, newPrice: np, supply: sup, tax: tax, total: sup + tax, taxable: taxable });
        cur.supply += sup; cur.tax += tax; cur.total += sup + tax; cur.origSupply += origSupply; cur.origTax += origTax;
        grand.orig += origSupply; grand.origTax += origTax;
      } else if (x.type === 'sub' && cur && !cur.closed) {
        var a = cur.first, b = r - 1;
        setFormula(ensureCell(row, C.supply), 'SUM(' + L.s + a + ':' + L.s + b + ')', cur.supply);
        setFormula(ensureCell(row, C.tax), 'SUM(' + L.u + a + ':' + L.u + b + ')', cur.tax);
        setFormula(ensureCell(row, C.total), 'SUM(' + L.w + a + ':' + L.w + b + ')', cur.total);
        var rc = ensureCell(row, C.newPrice);
        if (sumNewPrice) setFormula(rc, 'SUM(' + L.r + a + ':' + L.r + b + ')', cur.np || 0); else clearCell(rc);
        cellsOf(row).forEach(function (c) { if (cellCol(c) >= C.qty) toNumber(c, cellCol(c) === C.qty ? 0 : 3); });
        grand.np = (grand.np || 0) + (cur.np || 0);
        cur.closed = true; cur.subRow = r; subs.push(r);
        grand.supply += cur.supply; grand.tax += cur.tax; grand.total += cur.total;
      } else if (x.type === 'total') {
        var mk = function (col) { var f = subs.map(function (s) { return col + s; }).join('+'); return f.length > 7000 ? 'SUMIF(' + colStr(C.date) + ':' + colStr(C.date) + ',"소계",' + col + ':' + col + ')' : f; };
        if (subs.length) {
          setFormula(ensureCell(row, C.supply), mk(L.s), grand.supply);
          setFormula(ensureCell(row, C.tax), mk(L.u), grand.tax);
          setFormula(ensureCell(row, C.total), mk(L.w), grand.total);
        }
        var rc2 = ensureCell(row, C.newPrice);
        if (sumNewPrice && subs.length) setFormula(rc2, mk(L.r), grand.np || 0); else clearCell(rc2);
        cellsOf(row).forEach(function (c) { if (cellCol(c) >= C.qty) toNumber(c, cellCol(c) === C.qty ? 0 : 3); });
        totalRowInfo = r;
      }
    });

    // dimension
    var dim = all(doc, 'dimension')[0];
    if (dim) { var rs = rows(); var maxR = rs.length ? rowNum(rs[rs.length - 1]) : 1; var maxC = 1; rs.forEach(function (row) { cellsOf(row).forEach(function (c) { maxC = Math.max(maxC, cellCol(c)); }); }); dim.setAttribute('ref', 'A1:' + mkRef(maxC, maxR)); }

    // 열어볼 때 재계산
    var calc = all(wbDoc, 'calcPr')[0];
    if (!calc) { calc = wbDoc.createElementNS(NS, 'calcPr'); wbDoc.documentElement.appendChild(calc); }
    calc.setAttribute('fullCalcOnLoad', '1');
    if (zip.file('xl/calcChain.xml')) {
      zip.remove('xl/calcChain.xml');
      var ct = await zip.file('[Content_Types].xml').async('string');
      zip.file('[Content_Types].xml', ct.replace(/<Override[^>]*calcChain[^>]*\/>/, ''));
      var wr = await zip.file('xl/_rels/workbook.xml.rels').async('string');
      zip.file('xl/_rels/workbook.xml.rels', wr.replace(/<Relationship[^>]*calcChain[^>]*\/>/, ''));
    }

    var ser = new XS();
    zip.file(sheetPath, ser.serializeToString(doc));
    zip.file('xl/workbook.xml', ser.serializeToString(wbDoc));
    if (drawDoc) zip.file(drawPath, ser.serializeToString(drawDoc));
    if (stylesTouched) zip.file('xl/styles.xml', ser.serializeToString(stDoc));

    var out = await zip.generateAsync({ type: opts.outType || 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

    // 거래처 정보 (공급받는자 상호)
    var buyer = '';
    rows().some(function (row) {
      if (rowNum(row) >= H.row) return true;
      var cs = cellsOf(row), hit = false, found = '';
      cs.forEach(function (c) { var t = norm(txt(c)); if (/^※?사업장/.test(t)) hit = true; else if (hit && !found && txt(c).trim()) found = txt(c).trim(); });
      if (found) { buyer = found; return true; } return false;
    });
    if (!buyer) rows().some(function (row) {
      if (rowNum(row) >= H.row) return true;
      var cs = cellsOf(row); var hit = false;
      cs.forEach(function (c, i) { if (norm(txt(c)) === '상호') { hit = true; } });
      if (hit) { var texts = cs.map(txt).filter(function (t) { return t && norm(t) !== '상호' && norm(t) !== '성명'; }); if (texts.length >= 3) buyer = texts[2]; return true; }
      return false;
    });

    return {
      file: out, sheetName: sheetName, rate: rate, buyer: buyer,
      groups: groups, grand: grand, inserted: inserted, totalRow: totalRowInfo,
      itemCount: groups.reduce(function (a, g) { return a + g.items.length; }, 0),
      columns: { newPrice: L.r, supply: L.s, tax: L.u, total: L.w }
    };
  }

  root.StatementProcessor = { process: process, xround: xround };
})(typeof window !== 'undefined' ? window : globalThis);
