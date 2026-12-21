/* 친환경 품목만 골라내기 — 웰스토리 내역서(.xlsx) 양식·로고는 그대로 두고 행만 추려서 다시 만든다 */
(function (root) {
  'use strict';
  var NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  var KEYWORDS = ['친환경', '무항생제', '유기농', '무농약'];

  function colNum(s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64); return n; }
  function colStr(n) { var s = ''; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
  function splitRef(ref) { var m = /^\$?([A-Z]+)\$?(\d+)$/.exec(ref); return m ? { c: colNum(m[1]), r: +m[2] } : null; }
  function kids(el, name) { var out = []; for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 1 && (n.localName || n.nodeName) === name) out.push(n); return out; }
  function kid(el, name) { return kids(el, name)[0] || null; }
  function all(doc, name) { return Array.prototype.slice.call(doc.getElementsByTagNameNS('*', name)); }
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ''); }
  function resolvePath(base, target) {
    if (target.charAt(0) === '/') return target.slice(1);
    var parts = base.split('/'); parts.pop();
    target.split('/').forEach(function (p) { if (p === '..') parts.pop(); else if (p !== '.') parts.push(p); });
    return parts.join('/');
  }

  async function process(buf, opts) {
    opts = opts || {};
    var JSZip = opts.JSZip || root.JSZip, DP = opts.DOMParser || root.DOMParser, XS = opts.XMLSerializer || root.XMLSerializer;
    var words = opts.keywords || KEYWORDS;
    var RE = new RegExp(words.join('|'));
    var zip = await JSZip.loadAsync(buf);

    var wbDoc = new DP().parseFromString(await zip.file('xl/workbook.xml').async('string'), 'application/xml');
    var sheetEl = all(wbDoc, 'sheet')[0];
    var rid = sheetEl.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || sheetEl.getAttribute('r:id');
    var rels = new DP().parseFromString(await zip.file('xl/_rels/workbook.xml.rels').async('string'), 'application/xml');
    var sheetPath = null;
    all(rels, 'Relationship').forEach(function (r) { if (r.getAttribute('Id') === rid) sheetPath = resolvePath('xl/workbook.xml', r.getAttribute('Target')); });
    var sst = [];
    var sf = zip.file('xl/sharedStrings.xml');
    if (sf) {
      var sd = new DP().parseFromString(await sf.async('string'), 'application/xml');
      sst = all(sd, 'si').map(function (si) { var t = ''; (function w(n) { for (var k = n.firstChild; k; k = k.nextSibling) { if (k.nodeType !== 1) continue; var ln = k.localName; if (ln === 'rPh') continue; if (ln === 't') t += k.textContent; else w(k); } })(si); return t; });
    }
    var doc = new DP().parseFromString(await zip.file(sheetPath).async('string'), 'application/xml');
    var sheetData = all(doc, 'sheetData')[0];

    function rowsOf() { return kids(sheetData, 'row'); }
    function rnum(row) { return +row.getAttribute('r'); }
    function cells(row) { return kids(row, 'c'); }
    function ccol(c) { return splitRef(c.getAttribute('r')).c; }
    function getCell(row, col) { var cs = cells(row); for (var i = 0; i < cs.length; i++) if (ccol(cs[i]) === col) return cs[i]; return null; }
    function val(c) {
      if (!c) return null; var t = c.getAttribute('t'), v = kid(c, 'v');
      if (t === 's') return v ? sst[+v.textContent] : null;
      if (t === 'inlineStr') { var is = kid(c, 'is'); return is ? is.textContent : null; }
      if (t === 'str') return v ? v.textContent : null;
      return v ? +v.textContent : null;
    }
    function txt(c) { var v = val(c); return v == null ? '' : String(v); }
    function num(c) { var v = val(c); if (typeof v === 'number') return v; var n = parseFloat(String(v || '').replace(/,/g, '')); return isNaN(n) ? null : n; }
    function clear(c) { while (c.firstChild) c.removeChild(c.firstChild); c.removeAttribute('t'); }
    function setText(c, s) { clear(c); if (s === '' || s == null) return; c.setAttribute('t', 'inlineStr'); var is = doc.createElementNS(NS, 'is'), t = doc.createElementNS(NS, 't'); t.textContent = s; is.appendChild(t); c.appendChild(is); }
    function setF(c, f, v) { clear(c); var fe = doc.createElementNS(NS, 'f'); fe.textContent = f; c.appendChild(fe); var ve = doc.createElementNS(NS, 'v'); ve.textContent = String(v); c.appendChild(ve); }
    function ensure(row, col, styleFrom) {
      var c = getCell(row, col); if (c) return c;
      c = doc.createElementNS(NS, 'c'); c.setAttribute('r', colStr(col) + rnum(row));
      if (styleFrom && styleFrom.getAttribute('s')) c.setAttribute('s', styleFrom.getAttribute('s'));
      var after = null; cells(row).some(function (x) { if (ccol(x) > col) { after = x; return true; } return false; });
      row.insertBefore(c, after); return c;
    }

    // ---- 머리글 ----
    var H = null, rows = rowsOf();
    rows.some(function (row) {
      var m = {}; cells(row).forEach(function (c) { var t = norm(txt(c)); if (t) m[t] = ccol(c); });
      if ((m['품목명'] || m['품명']) && m['규격']) {
        H = { row: rnum(row), cat: m['분류'] || 0, site: m['사업장명'] || 0, date: m['일자'] || m['입고일자'] || 0, code: m['품목코드'] || 0,
          name: m['품목명'] || m['품명'], spec: m['규격'], unit: m['단위'] || 0, qty: m['수량'] || 0, price: m['평균단가'] || m['단가'] || 0,
          amt: m['입고금액'] || m['공급가액'] || m['금액'] || 0, vat: m['부가세'] || m['세액'] || 0, total: m['합계'] || m['총액'] || 0 };
        return true;
      }
      return false;
    });
    if (!H) throw new Error('머리글(품목명·규격)을 찾지 못했어요. 내역서 원본 파일이 맞는지 확인해 주세요.');
    var lastCol = Math.max(H.total, H.vat, H.amt, H.spec);
    var numCols = [H.qty, H.price, H.amt, H.vat, H.total].filter(function (c) { return c; });

    // ---- 병합 정보 (세로 병합으로 이어지는 분류·사업장·일자 값) ----
    var mergeParent = all(doc, 'mergeCells')[0];
    var mergeList = mergeParent ? kids(mergeParent, 'mergeCell').map(function (m) { var p = m.getAttribute('ref').split(':'); return { el: m, a: splitRef(p[0]), b: splitRef(p[1] || p[0]) }; }) : [];

    // ---- 행 분류 ----
    var byNum = {}; rows.forEach(function (row) { byNum[rnum(row)] = row; });
    var cur = { cat: '', site: '', date: '' }, items = [], subTpl = {}, totalRow = null, footer = [], firstDataRow = null, lastBodyRow = H.row;
    var origCount = 0, catOrder = [];
    rows.forEach(function (row) {
      var r = rnum(row); if (r <= H.row) return;
      var a = norm(txt(getCell(row, H.cat))), b = norm(txt(getCell(row, H.site)));
      if (b === '소계') { subTpl[txt(getCell(row, H.cat)) || cur.cat] = row; lastBodyRow = r; return; }
      if (a === '합계' || a === '총계') { totalRow = row; lastBodyRow = r; return; }
      var nm = txt(getCell(row, H.name));
      if (nm && num(getCell(row, H.qty)) != null) {
        if (txt(getCell(row, H.cat))) cur.cat = txt(getCell(row, H.cat));
        if (txt(getCell(row, H.site))) cur.site = txt(getCell(row, H.site));
        if (txt(getCell(row, H.date))) cur.date = txt(getCell(row, H.date));
        if (catOrder.indexOf(cur.cat) < 0) catOrder.push(cur.cat);
        origCount++;
        if (firstDataRow == null) firstDataRow = r;
        lastBodyRow = r;
        var spec = txt(getCell(row, H.spec));
        var hay = nm + ' ' + spec;
        if (RE.test(hay)) {
          var found = words.filter(function (w) { return hay.indexOf(w) >= 0; });
          items.push({ row: row, r: r, cat: cur.cat, site: cur.site, date: cur.date, name: nm, spec: spec, words: found,
            code: txt(getCell(row, H.code)), unit: txt(getCell(row, H.unit)), qty: num(getCell(row, H.qty)) || 0, price: num(getCell(row, H.price)) || 0,
            amt: num(getCell(row, H.amt)) || 0, vat: num(getCell(row, H.vat)) || 0, total: num(getCell(row, H.total)) || 0 });
        }
        return;
      }
      if (r > lastBodyRow) footer.push(row);
    });
    if (!origCount) throw new Error('품목 행을 찾지 못했어요.');

    // ---- 본문 다시 만들기 ----
    var bodyRows = rows.filter(function (row) { var r = rnum(row); return r > H.row; });
    bodyRows.forEach(function (row) { sheetData.removeChild(row); });
    // 본문·바닥글에 걸친 병합 제거
    mergeList.forEach(function (m) { if (m.a.r > H.row || m.b.r > H.row) mergeParent.removeChild(m.el); });
    var tplMerges = function (srcRow) { var r = rnum(srcRow); return mergeList.filter(function (m) { return m.a.r === r && m.b.r === r; }).map(function (m) { return [m.a.c, m.b.c]; }); };
    var newMerges = [];
    var R = H.row;
    function place(srcRow) {
      var row = srcRow.cloneNode(true); R++;
      row.setAttribute('r', R); row.removeAttribute('spans');
      cells(row).forEach(function (c) { c.setAttribute('r', colStr(ccol(c)) + R); });
      sheetData.appendChild(row); return row;
    }
    var groups = [], subRows = [], grand = { qty: 0, price: 0, amt: 0, vat: 0, total: 0 };
    var cats = catOrder.filter(function (cn) { return items.some(function (it) { return it.cat === cn; }); });
    var anySub = Object.keys(subTpl).length > 0;
    cats.forEach(function (cn) {
      var list = items.filter(function (it) { return it.cat === cn; });
      var start = R + 1;
      var g = { cat: cn, items: list, qty: 0, price: 0, amt: 0, vat: 0, total: 0 };
      var dateStart = null, prevDate = null;
      list.forEach(function (it, i) {
        var row = place(it.row); it.outRow = R;
        // 분류·사업장명은 묶음 첫 행에만, 일자는 바뀔 때만
        [H.cat, H.site, H.date].forEach(function (col) { if (col) setText(ensure(row, col, getCell(row, col + 1)), ''); });
        if (i === 0) { if (H.cat) setText(ensure(row, H.cat), cn); if (H.site) setText(ensure(row, H.site), it.site); }
        if (H.date) {
          if (it.date !== prevDate) {
            if (dateStart != null && R - 1 > dateStart) newMerges.push([H.date, dateStart, H.date, R - 1]);
            setText(ensure(row, H.date), it.date); dateStart = R; prevDate = it.date;
          }
        }
        g.qty += it.qty; g.price += it.price; g.amt += it.amt; g.vat += it.vat; g.total += it.total;
      });
      if (H.date && dateStart != null && R > dateStart) newMerges.push([H.date, dateStart, H.date, R]);
      if (R > start) { if (H.cat) newMerges.push([H.cat, start, H.cat, R]); if (H.site) newMerges.push([H.site, start, H.site, R]); }
      var end = R;
      var tpl = subTpl[cn] || subTpl[Object.keys(subTpl)[0]];
      if (tpl) {
        var sr = place(tpl);
        if (H.cat) setText(ensure(sr, H.cat), cn);
        var vals = { }; vals[H.qty] = g.qty; vals[H.price] = g.price; vals[H.amt] = g.amt; vals[H.vat] = g.vat; vals[H.total] = g.total;
        numCols.forEach(function (col) { setF(ensure(sr, col), 'SUM(' + colStr(col) + start + ':' + colStr(col) + end + ')', Math.round(vals[col] * 1000) / 1000); });
        tplMerges(tpl).forEach(function (p) { newMerges.push([p[0], R, p[1], R]); });
        subRows.push(R);
      }
      groups.push(g);
      grand.qty += g.qty; grand.price += g.price; grand.amt += g.amt; grand.vat += g.vat; grand.total += g.total;
    });
    if (totalRow) {
      var tr = place(totalRow);
      var gv = {}; gv[H.qty] = grand.qty; gv[H.price] = grand.price; gv[H.amt] = grand.amt; gv[H.vat] = grand.vat; gv[H.total] = grand.total;
      numCols.forEach(function (col) {
        var f = anySub ? subRows.map(function (s) { return colStr(col) + s; }).join('+') : ('SUM(' + colStr(col) + (H.row + 1) + ':' + colStr(col) + (R - 1) + ')');
        setF(ensure(tr, col), f || '0', Math.round(gv[col] * 1000) / 1000);
      });
      tplMerges(totalRow).forEach(function (p) { newMerges.push([p[0], R, p[1], R]); });
    }
    footer.forEach(function (fr) {
      var oldR = rnum(fr); var row = place(fr);
      mergeList.forEach(function (m) { if (m.a.r === oldR) newMerges.push([m.a.c, R, m.b.c, R + (m.b.r - m.a.r)]); });
    });
    // 병합 다시 쓰기
    if (mergeParent) {
      newMerges.forEach(function (m) { var e = doc.createElementNS(NS, 'mergeCell'); e.setAttribute('ref', colStr(m[0]) + m[1] + ':' + colStr(m[2]) + m[3]); mergeParent.appendChild(e); });
      mergeParent.setAttribute('count', kids(mergeParent, 'mergeCell').length);
    }
    var dim = all(doc, 'dimension')[0]; if (dim) dim.setAttribute('ref', 'A1:' + colStr(lastCol) + Math.max(R, H.row));
    // 인쇄 영역 등 이름 정의 안의 마지막 행 정리
    all(wbDoc, 'definedName').forEach(function (d) { d.textContent = d.textContent.replace(/(\$?[A-Z]+\$?)(\d+)(?!.*\d)/, function (_, c, n) { return +n > H.row ? c + Math.max(R, H.row) : _; }); });
    var calc = all(wbDoc, 'calcPr')[0]; if (!calc) { calc = wbDoc.createElementNS(NS, 'calcPr'); wbDoc.documentElement.appendChild(calc); } calc.setAttribute('fullCalcOnLoad', '1');
    if (zip.file('xl/calcChain.xml')) {
      zip.remove('xl/calcChain.xml');
      var ct = await zip.file('[Content_Types].xml').async('string'); zip.file('[Content_Types].xml', ct.replace(/<Override[^>]*calcChain[^>]*\/>/, ''));
      var wr = await zip.file('xl/_rels/workbook.xml.rels').async('string'); zip.file('xl/_rels/workbook.xml.rels', wr.replace(/<Relationship[^>]*calcChain[^>]*\/>/, ''));
    }
    var ser = new XS();
    zip.file(sheetPath, ser.serializeToString(doc));
    zip.file('xl/workbook.xml', ser.serializeToString(wbDoc));
    var file = await zip.generateAsync({ type: opts.outType || 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

    var buyer = '';
    rows.some(function (row) { if (rnum(row) >= H.row) return true; return cells(row).some(function (c) { var t = txt(c); var m = /사업장\s*:\s*(.+)/.exec(t); if (m) { buyer = m[1].trim(); return true; } return false; }); });
    var counts = {}; words.forEach(function (w) { counts[w] = items.filter(function (it) { return it.words.indexOf(w) >= 0; }).length; });
    return { file: file, eco: true, buyer: buyer, items: items.map(function (it) { var o = {}; Object.keys(it).forEach(function (k) { if (k !== 'row') o[k] = it[k]; }); return o; }),
      groups: groups.map(function (g) { return { cat: g.cat, count: g.items.length, qty: g.qty, amt: g.amt, vat: g.vat, total: g.total }; }),
      grand: grand, origCount: origCount, counts: counts, keywords: words };
  }

  root.EcoFilter = { process: process, KEYWORDS: KEYWORDS };
})(typeof window !== 'undefined' ? window : globalThis);
