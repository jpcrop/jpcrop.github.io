/* CJ프레시웨이 친환경 식재 발주율(일자별) .xls 가공
   원본 주문금액 오른쪽에 배율 적용 주문금액 열을 넣고(원본 열은 숨김) 부가세·합계·일자별 소계·총계를 수식으로 채운다 */
(function (root) {
  'use strict';
  function colStr(n) { var s = ''; n++; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; } // 0-based
  function xround(x, d) { var p = Math.pow(10, -d); return Math.sign(x) * Math.floor(Math.abs(x) / p + 0.5 + 1e-9) * p; }
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ''); }

  async function process(buf, opts) {
    opts = opts || {};
    var XLSX = opts.XLSX || root.XLSX, ExcelJS = opts.ExcelJS || root.ExcelJS;
    var rate = opts.rate != null ? +opts.rate : 168.7;
    var wb = XLSX.read(buf, { type: 'array', cellStyles: true, cellNF: true });
    var sheetName = wb.SheetNames[0], ws = wb.Sheets[sheetName];
    var rng = XLSX.utils.decode_range(ws['!ref']), R1 = rng.e.r, C1 = rng.e.c;
    function cell(r, c) { return ws[XLSX.utils.encode_cell({ r: r, c: c })]; }
    function v(r, c) { var x = cell(r, c); return x ? x.v : null; }
    function n(r, c) { var x = v(r, c); if (typeof x === 'number') return x; if (typeof x === 'string') { var k = parseFloat(x.replace(/,/g, '')); return isNaN(k) ? null : k; } return null; }

    // 머리글
    var H = null;
    for (var r = 0; r <= R1 && !H; r++) {
      var m = {};
      for (var c = 0; c <= C1; c++) { var t = norm(v(r, c)); if (t) (m[t] = m[t] || []).push(c); }
      if (m['주문금액'] && m['부가세'] && m['합계'] && (m['상품명'] || m['품명'])) {
        if (m['주문금액'].length > 1) throw new Error('이미 가공된 파일 같아요 (주문금액 열이 2개). CJ프레시웨이 친환경 원본 파일을 넣어 주세요.');
        H = { row: r, no: (m['No'] || m['NO'] || [0])[0], kind: (m['식재구분'] || [1])[0], date: (m['일자'] || [2])[0], code: (m['상품코드'] || [-1])[0],
          name: (m['상품명'] || m['품명'])[0], unit: (m['단위'] || [-1])[0], qty: (m['수량'] || [-1])[0], amt: m['주문금액'][0], vat: m['부가세'][0], total: m['합계'][0] };
      }
    }
    if (!H) throw new Error('머리글(상품명·주문금액·부가세·합계)을 찾지 못했어요. CJ프레시웨이 친환경 내역서 원본(.xls)이 맞는지 확인해 주세요.');
    var K = H.amt + 1;                                    // 새 주문금액 열 자리
    var sh = function (c) { return c >= K ? c + 1 : c; };
    var O = { qty: sh(H.qty), amt: sh(H.amt), np: K, vat: sh(H.vat), total: sh(H.total) };
    var L = {}; Object.keys(O).forEach(function (k) { L[k] = colStr(O[k]); });

    var headerRows = {}, types = {};
    for (r = H.row; r <= R1; r++) {
      if (norm(v(r, H.amt)) === '주문금액' && norm(v(r, H.vat)) === '부가세') { headerRows[r] = 1; continue; }
      if (r <= H.row) continue;
      var a = norm(v(r, 0));
      if (typeof v(r, H.no) === 'number' && n(r, H.amt) != null) types[r] = 'data';
      else if (/소계$/.test(a)) types[r] = 'sub';
      else if (a === '총계' || a === '합계') types[r] = 'total';
    }

    var book = new ExcelJS.Workbook();
    var out = book.addWorksheet(sheetName || 'sheet1', {
      pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0, right: 0, top: 0, bottom: 0, header: 0, footer: 0 }, horizontalCentered: true },
      views: [{ showGridLines: false }]
    });
    var cols = ws['!cols'] || [];
    for (var c0 = 0; c0 <= C1; c0++) {
      var src = cols[c0] || {}; var w = src.width != null ? src.width : (src.wch != null ? src.wch + 0.83 : 8.43);
      var col = out.getColumn(sh(c0) + 1); col.width = w;
      if (c0 === H.amt) col.hidden = true;                // 원본 주문금액 숨김
    }
    var srcW = (cols[H.amt] || {}); out.getColumn(K + 1).width = Math.max(11.55, srcW.width || 0);
    var rowsMeta = ws['!rows'] || [];
    for (r = 0; r <= R1; r++) { var rm = rowsMeta[r]; if (rm && (rm.hpt || rm.hpx)) out.getRow(r + 1).height = rm.hpt || rm.hpx; }

    var FONT = '굴림체', thin = { style: 'thin' }, hair = { style: 'hair' };
    function inTable(r) { return headerRows[r] || types[r]; }
    function fillOf(src) {
      if (src && src.s && src.s.patternType === 'solid' && src.s.fgColor && src.s.fgColor.rgb) { var rgb = String(src.s.fgColor.rgb).slice(-6).toUpperCase(); if (rgb !== 'FFFFFF') return { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + rgb } }; }
      return null;
    }
    function styleFor(r, oc, src) {
      var t = types[r], st = { font: { name: FONT, size: 9 }, alignment: { vertical: 'middle', wrapText: true } };
      if (headerRows[r]) { st.alignment.horizontal = 'center'; st.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC0C0C0' } }; st.border = { top: thin, left: thin, bottom: thin, right: thin }; }
      else if (t) {
        st.font.bold = t === 'total';
        st.border = t === 'data' ? { top: hair, left: hair, bottom: hair, right: hair } : { top: thin, left: hair, bottom: thin, right: hair };
        if (oc === 0) st.border.left = thin;
        var f = fillOf(src); if (f) st.fill = f;
        if (t === 'sub' && !st.fill) st.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCCCCFF' } };
        if (t === 'total' && !st.fill) st.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFCC' } };
      }
      if (src && src.z && src.z !== 'General') st.numFmt = src.z;
      return st;
    }
    var amtFmt = '#,##0_ ';
    for (r = 0; r <= R1; r++) {
      var rowFill = null;
      for (var c = 0; c <= C1; c++) {
        var s0 = cell(r, c), oc = sh(c);
        if (!s0 && !inTable(r)) continue;
        if (inTable(r) && c > H.total && !(s0 && s0.v != null && s0.v !== '')) continue;
        var dst = out.getCell(r + 1, oc + 1);
        if (s0 && s0.v != null && s0.t !== 'z') dst.value = s0.v;
        var st = styleFor(r, oc, s0);
        if (inTable(r)) {
          if (headerRows[r]) {} else if (s0 && typeof s0.v === 'number') st.alignment.horizontal = 'right';
          else if (c === H.name || types[r] !== 'data') st.alignment.horizontal = 'left';
          else st.alignment.horizontal = 'center';
          if (c === H.amt || c === H.vat || c === H.total) st.numFmt = amtFmt;
          if (st.fill && !headerRows[r]) rowFill = st.fill;
        } else if (s0 && typeof s0.v === 'string') {
          var txt = s0.v;
          if (/발주율|명세서|내역서/.test(txt)) { st.font = { name: FONT, size: 15, bold: true }; st.alignment.horizontal = 'center'; }
          else if (/^\s*\d+\s*\/\s*\d+\s*$/.test(txt)) { st.font = { name: '바탕체', size: 10 }; st.alignment.horizontal = 'center'; }
          else if (/출력시간/.test(txt)) st.alignment.horizontal = 'right';
          else st.alignment.horizontal = 'left';
          st.alignment.wrapText = false;
        }
        dst.style = st;
      }
      if (inTable(r)) {
        var nc = out.getCell(r + 1, K + 1), stn = styleFor(r, K, null);
        stn.alignment.horizontal = headerRows[r] ? 'center' : 'right'; stn.numFmt = amtFmt;
        if (rowFill && !headerRows[r]) stn.fill = rowFill;
        if (types[r] === 'total') stn.font.bold = true;
        nc.style = stn; if (headerRows[r]) nc.value = '주문금액';
      }
    }
    (ws['!merges'] || []).forEach(function (mg) {
      var a = mg.s.c, b = mg.e.c, na = a >= K ? a + 1 : a, nb = b >= K ? b + 1 : b;
      try { out.mergeCells(mg.s.r + 1, na + 1, mg.e.r + 1, nb + 1); } catch (e) {}
    });
    for (r = 0; r <= R1; r++) for (c = 0; c <= C1; c++) { var pv = v(r, c); if (typeof pv === 'string' && /^\s*\d+\s*\/\s*\d+\s*$/.test(pv)) { var br = r + 2; if (br <= R1) out.getRow(br).addPageBreak(); break; } }

    // 수식
    function setF(r, c, f, val) { out.getCell(r + 1, c + 1).value = { formula: f, result: val }; }
    function setV(r, c, val) { out.getCell(r + 1, c + 1).value = val; }
    var groups = [], pending = [], subs = [], first = null, segStart = null, grand = { supply: 0, tax: 0, total: 0, orig: 0, origTax: 0, qty: 0, oamt: 0 };
    for (r = H.row + 1; r <= R1; r++) {
      var ty = types[r]; if (!ty) continue;
      var Rn = r + 1;
      if (ty === 'data') {
        if (segStart == null) segStart = r;
        var A0 = n(r, H.amt), V0 = n(r, H.vat) || 0, Q0 = n(r, H.qty) || 0;
        var taxable = V0 !== 0, np = xround(A0 * rate / 100, -1), vat = taxable ? xround(np / 10, 0) : 0;
        setF(r, O.np, 'ROUND((' + L.amt + Rn + '*' + rate + '%),-1)', np);
        if (taxable) { setF(r, O.vat, 'ROUND((' + L.np + Rn + '/10),0)', vat); setF(r, O.total, L.np + Rn + '+' + L.vat + Rn, np + vat); }
        else { setV(r, O.vat, 0); setF(r, O.total, L.np + Rn, np); }
        var ds = String(v(r, H.date) || '');
        pending.push({ r: Rn, no: String(v(r, H.no)), code: H.code >= 0 ? String(v(r, H.code) || '') : '', name: String(v(r, H.name) || ''), spec: '', unit: H.unit >= 0 ? String(v(r, H.unit) || '') : '',
          qty: Q0, price: A0, newPrice: np, supply: np, tax: vat, total: np + vat, taxable: taxable, date: ds });
        grand.orig += A0; grand.origTax += V0;
      } else if (ty === 'sub') {
        var a1 = (first == null ? (segStart == null ? r : segStart) : first) + 1, b1 = Rn - 1;
        var g = { date: (String(v(r, 0)).match(/\d{4}-\d{2}-\d{2}/) || [''])[0].replace(/-/g, '/') || (pending[0] && pending[0].date) || '', items: pending, supply: 0, tax: 0, total: 0, qty: 0, oamt: 0 };
        pending.forEach(function (x) { g.supply += x.supply; g.tax += x.tax; g.total += x.total; g.qty += x.qty; g.oamt += x.price; });
        setF(r, O.qty, 'SUM(' + L.qty + a1 + ':' + L.qty + b1 + ')', g.qty);
        setF(r, O.amt, 'SUM(' + L.amt + a1 + ':' + L.amt + b1 + ')', g.oamt);
        setF(r, O.np, 'SUM(' + L.np + a1 + ':' + L.np + b1 + ')', g.supply);
        setF(r, O.vat, 'SUM(' + L.vat + a1 + ':' + L.vat + b1 + ')', g.tax);
        setF(r, O.total, 'SUM(' + L.total + a1 + ':' + L.total + b1 + ')', g.total);
        groups.push(g); subs.push(Rn); pending = []; first = r + 1; segStart = null;
        grand.supply += g.supply; grand.tax += g.tax; grand.total += g.total; grand.qty += g.qty; grand.oamt += g.oamt;
      } else if (ty === 'total') {
        var mk = function (cl) { return subs.map(function (s) { return cl + s; }).join('+') || '0'; };
        setF(r, O.qty, mk(L.qty), grand.qty); setF(r, O.amt, mk(L.amt), grand.oamt);
        setF(r, O.np, mk(L.np), grand.supply); setF(r, O.vat, mk(L.vat), grand.tax); setF(r, O.total, mk(L.total), grand.total);
      }
    }
    if (pending.length) groups.push({ date: '소계 없음', items: pending, supply: 0, tax: 0, total: 0 });
    book.calcProperties = { fullCalcOnLoad: true };

    var buyer = '';
    for (r = 0; r < H.row && !buyer; r++) for (c = 0; c <= C1; c++) { var bv = v(r, c); if (typeof bv === 'string' && /사\s*업\s*장/.test(bv)) { buyer = bv.replace(/^.*?사\s*업\s*장\s*:?\s*/, '').trim(); break; } }
    var data = await book.xlsx.writeBuffer();
    var file = (typeof Blob !== 'undefined' && !opts.outType) ? new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) : data;
    return { file: file, sheetName: sheetName, rate: rate, buyer: buyer, groups: groups, grand: grand, inserted: [], mergeNP: true,
      itemCount: groups.reduce(function (a, g) { return a + g.items.length; }, 0), columns: { newPrice: L.np, supply: L.np, tax: L.vat, total: L.total } };
  }
  root.CJEcoProcessor = { process: process };
})(typeof window !== 'undefined' ? window : globalThis);
