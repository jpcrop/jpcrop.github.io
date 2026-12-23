/* 월별 사용품목 — 이번 달 시트와 바로 앞 달 시트를 품목코드로 비교
   · 이번 달 시트에서 새로 생긴 품목 행을 연한 노랑으로 칠하고
   · "N월 비교" 시트를 새로 만들어 [전달 대비 새로운 품목] [전달 대비 없어진 품목] 두 표를 넣는다 */
(function (root) {
  'use strict';
  var NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  var RNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  var YELLOW = 'FFFFF2CC';

  function colNum(s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64); return n; }
  function colStr(n) { var s = ''; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
  function splitRef(ref) { var m = /^\$?([A-Z]+)\$?(\d+)$/.exec(ref); return m ? { c: colNum(m[1]), r: +m[2] } : null; }
  function kids(el, name) { var out = []; for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 1 && (n.localName || n.nodeName) === name) out.push(n); return out; }
  function kid(el, name) { return kids(el, name)[0] || null; }
  function all(doc, name) { return Array.prototype.slice.call(doc.getElementsByTagNameNS('*', name)); }
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ''); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function resolvePath(base, target) {
    if (target.charAt(0) === '/') return target.slice(1);
    var parts = base.split('/'); parts.pop();
    target.split('/').forEach(function (p) { if (p === '..') parts.pop(); else if (p !== '.') parts.push(p); });
    return parts.join('/');
  }

  async function open(buf, opts) {
    var JSZip = opts.JSZip || root.JSZip, DP = opts.DOMParser || root.DOMParser;
    var zip = await JSZip.loadAsync(buf);
    var wbDoc = new DP().parseFromString(await zip.file('xl/workbook.xml').async('string'), 'application/xml');
    var relDoc = new DP().parseFromString(await zip.file('xl/_rels/workbook.xml.rels').async('string'), 'application/xml');
    var relMap = {}; all(relDoc, 'Relationship').forEach(function (r) { relMap[r.getAttribute('Id')] = r; });
    var sst = [];
    var sf = zip.file('xl/sharedStrings.xml');
    if (sf) {
      var sd = new DP().parseFromString(await sf.async('string'), 'application/xml');
      sst = all(sd, 'si').map(function (si) { var t = ''; (function w(n) { for (var k = n.firstChild; k; k = k.nextSibling) { if (k.nodeType !== 1) continue; if (k.localName === 'rPh') continue; if (k.localName === 't') t += k.textContent; else w(k); } })(si); return t; });
    }
    var sheets = [];
    for (var i = 0, list = all(wbDoc, 'sheet'); i < list.length; i++) {
      var el = list[i], rid = el.getAttributeNS(RNS, 'id') || el.getAttribute('r:id');
      var path = resolvePath('xl/workbook.xml', relMap[rid].getAttribute('Target'));
      var doc = new DP().parseFromString(await zip.file(path).async('string'), 'application/xml');
      sheets.push({ name: el.getAttribute('name'), el: el, path: path, doc: doc, parsed: parseSheet(doc, sst) });
    }
    return { zip: zip, wbDoc: wbDoc, relDoc: relDoc, sst: sst, sheets: sheets };
  }

  function parseSheet(doc, sst) {
    var sheetData = all(doc, 'sheetData')[0];
    var rows = kids(sheetData, 'row');
    function val(c) {
      if (!c) return null; var t = c.getAttribute('t'), v = kid(c, 'v');
      if (t === 's') return v ? sst[+v.textContent] : null;
      if (t === 'inlineStr') { var is = kid(c, 'is'); return is ? is.textContent : null; }
      if (t === 'str') return v ? v.textContent : null;
      return v ? +v.textContent : null;
    }
    function rowMap(row) { var m = {}; kids(row, 'c').forEach(function (c) { m[splitRef(c.getAttribute('r')).c] = c; }); return m; }
    var H = null, hIdx = -1;
    for (var i = 0; i < rows.length && !H; i++) {
      var m = rowMap(rows[i]), lab = {};
      Object.keys(m).forEach(function (k) { var t = norm(val(m[k])); if (t) lab[t] = +k; });
      if (lab['품목코드'] && lab['품목명']) {
        H = { code: lab['품목코드'], cat: lab['분류'] || 0, name: lab['품목명'], spec: lab['규격'] || 0, unit: lab['단위'] || 0, qty: lab['수량'] || 0 };
        hIdx = i;
        // 바로 아래 줄(매입/매출 세부 머리글)에서 매출금액·매출 평균단가 찾기
        var nx = rows[i + 1] ? rowMap(rows[i + 1]) : {};
        var lab2 = {}; Object.keys(nx).forEach(function (k) { var t = norm(val(nx[k])); if (t) (lab2[t] = lab2[t] || []).push(+k); });
        if (lab2['매출금액']) { H.amt = lab2['매출금액'][0]; H.price = H.amt - 1; }
        else if (lab['매출금액']) { H.amt = lab['매출금액']; }
        if (lab2['매입금액']) H.buy = lab2['매입금액'][0];
      }
    }
    var items = [], period = '', site = '';
    rows.forEach(function (row, idx) {
      var m = rowMap(row);
      if (idx < hIdx) {
        Object.keys(m).forEach(function (k) { var t = String(val(m[k]) || ''); var a = /거래기간\s*:\s*([0-9\/.\-]+\s*~\s*[0-9\/.\-]+)/.exec(t); if (a) period = a[1]; var b = /사업[소장]\s*:\s*(.+)/.exec(t); if (b) site = b[1].trim(); });
        return;
      }
      if (!H || idx <= hIdx) return;
      var code = String(val(m[H.code]) == null ? '' : val(m[H.code])).trim();
      var name = String(val(m[H.name]) || '').trim();
      if (!name || norm(name) === '소계' || !/^\d{4,}$/.test(code)) return;
      var num = function (c) { var v = val(m[c]); return typeof v === 'number' ? v : (parseFloat(String(v || '').replace(/,/g, '')) || 0); };
      items.push({ row: row, r: +row.getAttribute('r'), code: code, cat: String(val(m[H.cat]) || ''), name: name, spec: String(val(m[H.spec]) || ''), unit: String(val(m[H.unit]) || ''),
        qty: num(H.qty), price: H.price ? num(H.price) : 0, amt: H.amt ? num(H.amt) : 0 });
    });
    return { H: H, items: items, period: period, site: site };
  }

  function keyOf(it) { return it.code || (norm(it.name) + '|' + norm(it.spec)); }

  async function inspect(buf, opts) {
    var o = await open(buf, opts || {});
    return o.sheets.map(function (s) { return { name: s.name, count: s.parsed.items.length, period: s.parsed.period }; });
  }

  async function process(buf, opts) {
    opts = opts || {};
    var XS = opts.XMLSerializer || root.XMLSerializer, DP = opts.DOMParser || root.DOMParser;
    var o = await open(buf, opts);
    var usable = o.sheets.filter(function (s) { return s.parsed.H && s.parsed.items.length; });
    if (usable.length < 2) throw new Error('비교하려면 월별 시트가 2개 이상 있어야 해요. 지난달 시트 옆에 이번 달 주문 내역을 붙여 넣은 파일을 넣어 주세요.');
    var ti = opts.target != null ? usable.findIndex(function (s) { return s.name === opts.target; }) : usable.length - 1;
    if (ti < 1) ti = usable.length - 1;
    var cur = usable[ti], prev = usable[ti - 1];

    var prevKeys = {}; prev.parsed.items.forEach(function (it) { prevKeys[keyOf(it)] = it; });
    var curKeys = {}; cur.parsed.items.forEach(function (it) { curKeys[keyOf(it)] = it; });
    var added = cur.parsed.items.filter(function (it) { return !prevKeys[keyOf(it)]; });
    var removed = prev.parsed.items.filter(function (it) { return !curKeys[keyOf(it)]; });

    // ---- 스타일 준비 ----
    var stDoc = new DP().parseFromString(await o.zip.file('xl/styles.xml').async('string'), 'application/xml');
    var fills = all(stDoc, 'fills')[0], fonts = all(stDoc, 'fonts')[0], cellXfs = all(stDoc, 'cellXfs')[0];
    var xfs = kids(cellXfs, 'xf');
    function addFill(argb) {
      var f = stDoc.createElementNS(NS, 'fill'), p = stDoc.createElementNS(NS, 'patternFill'); p.setAttribute('patternType', 'solid');
      var fg = stDoc.createElementNS(NS, 'fgColor'); fg.setAttribute('rgb', argb); p.appendChild(fg);
      var bg = stDoc.createElementNS(NS, 'bgColor'); bg.setAttribute('indexed', '64'); p.appendChild(bg);
      f.appendChild(p); fills.appendChild(f); var n = kids(fills, 'fill').length; fills.setAttribute('count', n); return n - 1;
    }
    function addFont(baseIdx, size, bold, color) {
      var base = kids(fonts, 'font')[baseIdx] || kids(fonts, 'font')[0];
      var f = base.cloneNode(true);
      kids(f, 'sz').forEach(function (e) { f.removeChild(e); }); kids(f, 'b').forEach(function (e) { f.removeChild(e); }); kids(f, 'color').forEach(function (e) { f.removeChild(e); });
      var first = f.firstChild;
      if (bold) { var b = stDoc.createElementNS(NS, 'b'); f.insertBefore(b, first); }
      var sz = stDoc.createElementNS(NS, 'sz'); sz.setAttribute('val', size); f.insertBefore(sz, kid(f, 'name') || null);
      if (color) { var c = stDoc.createElementNS(NS, 'color'); c.setAttribute('rgb', color); f.insertBefore(c, kid(f, 'name') || null); }
      fonts.appendChild(f); var n = kids(fonts, 'font').length; fonts.setAttribute('count', n); return n - 1;
    }
    function addXf(fromIdx, ch) {
      var x = (xfs[+fromIdx || 0] || xfs[0]).cloneNode(true);
      Object.keys(ch).forEach(function (k) {
        if (k === 'align') {
          var al = kid(x, 'alignment'); if (!al) { al = stDoc.createElementNS(NS, 'alignment'); x.appendChild(al); }
          Object.keys(ch.align).forEach(function (a) { al.setAttribute(a, ch.align[a]); }); x.setAttribute('applyAlignment', '1');
        } else x.setAttribute(k, ch[k]);
      });
      if (ch.fillId != null) x.setAttribute('applyFill', '1');
      if (ch.fontId != null) x.setAttribute('applyFont', '1');
      if (ch.numFmtId != null) x.setAttribute('applyNumberFormat', '1');
      cellXfs.appendChild(x); xfs.push(x); cellXfs.setAttribute('count', xfs.length); return xfs.length - 1;
    }
    var yellowFill = addFill(YELLOW);
    var yCache = {};
    function yellowOf(s) { s = s || '0'; if (yCache[s] == null) yCache[s] = addXf(s, { fillId: yellowFill }); return yCache[s]; }

    // ---- 이번 달 시트: 새 품목 행 칠하기 ----
    var maxCol = Math.max(cur.parsed.H.amt || 0, 14);
    added.forEach(function (it) {
      var cs = kids(it.row, 'c'), have = {};
      cs.forEach(function (c) { var col = splitRef(c.getAttribute('r')).c; have[col] = c; });
      for (var col = 1; col <= maxCol; col++) {
        var c = have[col];
        if (!c) {
          c = cur.doc.createElementNS(NS, 'c'); c.setAttribute('r', colStr(col) + it.r);
          var after = null; kids(it.row, 'c').some(function (x) { if (splitRef(x.getAttribute('r')).c > col) { after = x; return true; } return false; });
          it.row.insertBefore(c, after);
        }
        c.setAttribute('s', yellowOf(c.getAttribute('s')));
      }
    });

    // ---- 비교 시트 스타일 (원본 표 서식을 바탕으로) ----
    var sample = cur.parsed.items[0].row, H = cur.parsed.H;
    var sOf = function (col) { var c = kids(sample, 'c').filter(function (x) { return splitRef(x.getAttribute('r')).c === col; })[0]; return c ? (c.getAttribute('s') || '0') : '0'; };
    var hdrRow = null; kids(all(cur.doc, 'sheetData')[0], 'row').some(function (r) { return kids(r, 'c').some(function (c) { var v = kid(c, 'v'); if (c.getAttribute('t') === 's' && v && norm(o.sst[+v.textContent]) === '품목코드') { hdrRow = r; return true; } return false; }); });
    var hdrS = hdrRow ? (kids(hdrRow, 'c')[0].getAttribute('s') || '0') : '0';
    var baseFont = +(xfs[+sOf(H.name)].getAttribute('fontId') || 0);
    var S = {
      title: addXf('0', { fontId: addFont(baseFont, 14, true), borderId: 0, fillId: 0 }),
      sub: addXf('0', { fontId: addFont(baseFont, 9, false, 'FF666666'), borderId: 0, fillId: 0 }),
      cap: addXf('0', { fontId: addFont(baseFont, 11, true), borderId: 0, fillId: 0 }),
      hdr: hdrS,
      code: sOf(H.code), cat: sOf(H.cat || H.code), name: sOf(H.name), spec: sOf(H.spec || H.name), unit: sOf(H.unit || H.code),
      qty: sOf(H.qty || H.amt), num: addXf(sOf(H.amt || H.qty), { numFmtId: 3 }),
      no: addXf(sOf(H.code), { numFmtId: 0 })
    };
    S.totL = addXf(S.hdr, {}); S.totN = addXf(S.hdr, { numFmtId: 3, align: { horizontal: 'right' } });
    S.yName = yellowOf(S.name); S.yCode = yellowOf(S.code); S.yCat = yellowOf(S.cat); S.ySpec = yellowOf(S.spec); S.yUnit = yellowOf(S.unit); S.yQty = yellowOf(S.qty); S.yNum = yellowOf(String(S.num)); S.yNo = yellowOf(String(S.no));

    // ---- 비교 시트 만들기 ----
    var rowsXml = [], R = 0, merges = [];
    function cellT(col, s, text) { return '<c r="' + colStr(col) + R + '" s="' + s + '" t="inlineStr"><is><t xml:space="preserve">' + esc(text) + '</t></is></c>'; }
    function cellN(col, s, n) { return '<c r="' + colStr(col) + R + '" s="' + s + '"><v>' + (Math.round(n * 1000) / 1000) + '</v></c>'; }
    function cellF(col, s, f, n) { return '<c r="' + colStr(col) + R + '" s="' + s + '"><f>' + esc(f) + '</f><v>' + n + '</v></c>'; }
    function row(cells, ht) { R++; rowsXml.push('<row r="' + R + '"' + (ht ? ' ht="' + ht + '" customHeight="1"' : '') + '>' + cells() + '</row>'); }
    var COLS = ['No', '품목코드', '분류', '품목명', '규격', '단위', '수량', '평균단가', '매출금액'];
    var curLabel = cur.name, prevLabel = prev.name;
    row(function () { return cellT(1, S.title, curLabel + ' 사용품목 · 전달(' + prevLabel + ') 대비'); }, 24);
    row(function () { return cellT(1, S.sub, (cur.parsed.site ? '사업소 : ' + cur.parsed.site + '   ' : '') + '이번 달 ' + cur.parsed.items.length + '개 품목 · 지난달 ' + prev.parsed.items.length + '개 품목 · 품목코드 기준 비교'); });
    function table(caption, list, yellow) {
      R++; rowsXml.push('<row r="' + R + '"/>');
      row(function () { return cellT(1, S.cap, caption + ' (' + list.length + '건)'); }, 20);
      row(function () { return COLS.map(function (t, i) { return cellT(i + 1, S.hdr, t); }).join(''); }, 18);
      var first = R + 1;
      list.forEach(function (it, i) {
        row(function () {
          return cellN(1, yellow ? S.yNo : S.no, i + 1) + cellT(2, yellow ? S.yCode : S.code, it.code) + cellT(3, yellow ? S.yCat : S.cat, it.cat) + cellT(4, yellow ? S.yName : S.name, it.name)
            + cellT(5, yellow ? S.ySpec : S.spec, it.spec) + cellT(6, yellow ? S.yUnit : S.unit, it.unit) + cellN(7, yellow ? S.yQty : S.qty, it.qty)
            + cellN(8, yellow ? S.yNum : S.num, it.price) + cellN(9, yellow ? S.yNum : S.num, it.amt);
        });
      });
      var last = R, sumAmt = list.reduce(function (a, x) { return a + x.amt; }, 0);
      row(function () {
        var c = cellT(1, S.totL, '합계'); for (var k = 2; k <= 8; k++) c += cellT(k, S.totL, '');
        return c + (list.length ? cellF(9, S.totN, 'SUM(I' + first + ':I' + last + ')', sumAmt) : cellN(9, S.totN, 0));
      });
      merges.push('A' + R + ':H' + R);
    }
    table('전달 대비 새로운 품목 — ' + prevLabel + '에는 없고 ' + curLabel + '에 새로 주문한 품목', added, true);
    table('전달 대비 없어진 품목 — ' + prevLabel + '에는 주문했지만 ' + curLabel + '에는 없는 품목 (금액은 ' + prevLabel + ' 기준)', removed, false);
    var widths = [5, 11, 11, 24, 26, 6, 8, 10, 12];
    var sheetXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="' + NS + '" xmlns:r="' + RNS + '">'
      + '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:I' + R + '"/>'
      + '<sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/>'
      + '<cols>' + widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols>'
      + '<sheetData>' + rowsXml.join('') + '</sheetData>'
      + (merges.length ? '<mergeCells count="' + merges.length + '">' + merges.map(function (m) { return '<mergeCell ref="' + m + '"/>'; }).join('') + '</mergeCells>' : '')
      + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>'
      + '<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/></worksheet>';

    // 통합문서에 시트 추가 (비교한 달 바로 뒤)
    var zip = o.zip, n = 1; while (zip.file('xl/worksheets/sheet' + n + '.xml')) n++;
    var newPath = 'xl/worksheets/sheet' + n + '.xml';
    zip.file(newPath, sheetXml);
    var rels = all(o.relDoc, 'Relationships')[0], rid = 'rId' + (Date.now() % 100000 + 100);
    var rel = o.relDoc.createElementNS('http://schemas.openxmlformats.org/package/2006/relationships', 'Relationship');
    rel.setAttribute('Id', rid); rel.setAttribute('Type', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet'); rel.setAttribute('Target', 'worksheets/sheet' + n + '.xml');
    rels.appendChild(rel);
    var sheetsEl = all(o.wbDoc, 'sheets')[0];
    var maxId = 0; all(o.wbDoc, 'sheet').forEach(function (s) { maxId = Math.max(maxId, +s.getAttribute('sheetId')); });
    var baseName = curLabel + ' 비교', nm = baseName, k2 = 2, names = all(o.wbDoc, 'sheet').map(function (s) { return s.getAttribute('name'); });
    while (names.indexOf(nm) >= 0) nm = baseName + ' (' + (k2++) + ')';
    var se = o.wbDoc.createElementNS(NS, 'sheet'); se.setAttribute('name', nm); se.setAttribute('sheetId', maxId + 1); se.setAttributeNS(RNS, 'r:id', rid);
    sheetsEl.insertBefore(se, cur.el.nextSibling);
    // 열었을 때 비교 시트가 보이도록
    var order = all(o.wbDoc, 'sheet'), pos = order.indexOf(se);
    all(o.wbDoc, 'workbookView').forEach(function (v) { v.setAttribute('activeTab', pos); v.removeAttribute('firstSheet'); });
    o.sheets.forEach(function (s) { all(s.doc, 'sheetView').forEach(function (v) { v.removeAttribute('tabSelected'); }); });
    sheetXml = sheetXml.replace('<sheetView workbookViewId="0"', '<sheetView tabSelected="1" workbookViewId="0"'); zip.file(newPath, sheetXml);
    var ct = await zip.file('[Content_Types].xml').async('string');
    zip.file('[Content_Types].xml', ct.replace('</Types>', '<Override PartName="/' + newPath + '" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'));
    // 앱 속성의 시트 목록은 엑셀이 다시 만들므로 지워 둔다
    if (zip.file('docProps/app.xml')) {
      var app = await zip.file('docProps/app.xml').async('string');
      zip.file('docProps/app.xml', app.replace(/<HeadingPairs>[\s\S]*?<\/HeadingPairs>/, '').replace(/<TitlesOfParts>[\s\S]*?<\/TitlesOfParts>/, ''));
    }
    if (zip.file('xl/calcChain.xml')) {
      zip.remove('xl/calcChain.xml');
      var ct2 = await zip.file('[Content_Types].xml').async('string'); zip.file('[Content_Types].xml', ct2.replace(/<Override[^>]*calcChain[^>]*\/>/, ''));
      all(o.relDoc, 'Relationship').forEach(function (r) { if (/calcChain/.test(r.getAttribute('Type'))) r.parentNode.removeChild(r); });
    }
    var ser = new XS();
    zip.file('xl/styles.xml', ser.serializeToString(stDoc));
    zip.file(cur.path, ser.serializeToString(cur.doc));
    o.sheets.forEach(function (s) { if (s !== cur) zip.file(s.path, ser.serializeToString(s.doc)); });
    zip.file('xl/workbook.xml', ser.serializeToString(o.wbDoc));
    zip.file('xl/_rels/workbook.xml.rels', ser.serializeToString(o.relDoc));
    var file = await zip.generateAsync({ type: opts.outType || 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

    var strip = function (it) { return { code: it.code, cat: it.cat, name: it.name, spec: it.spec, unit: it.unit, qty: it.qty, price: it.price, amt: it.amt }; };
    return {
      file: file, monthly: true, cur: cur.name, prev: prev.name, site: cur.parsed.site, period: cur.parsed.period,
      sheets: usable.map(function (s) { return s.name; }), target: cur.name,
      curCount: cur.parsed.items.length, prevCount: prev.parsed.items.length,
      added: added.map(strip), removed: removed.map(strip), newSheet: nm,
      all: cur.parsed.items.map(function (it) { var o2 = strip(it); o2.isNew = !prevKeys[keyOf(it)]; return o2; })
    };
  }

  root.MonthlyDiff = { process: process, inspect: inspect };
})(typeof window !== 'undefined' ? window : globalThis);
