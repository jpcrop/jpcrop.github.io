/* CJ프레시웨이 대금청구서(.xls/.xlsx) 가공 엔진
   원본을 읽어 같은 배치로 새 엑셀(.xlsx)을 만들고, 단가 열 추가 · 과세/비과세 수식 · 일자별 소계 · 합계를 넣는다. */
(function (root) {
  'use strict';

  function colStr(n) { var s = ''; n++; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; } // 0-based
  function xround(x, digits) { var p = Math.pow(10, -digits); var r = Math.floor(Math.abs(x) / p + 0.5 + 1e-9); return Math.sign(x) * r * p; }
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ''); }
  var DATE_RE = /^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})$/;

  async function process(buf, opts) {
    opts = opts || {};
    var XLSX = opts.XLSX || root.XLSX, ExcelJS = opts.ExcelJS || root.ExcelJS;
    var rate = opts.rate != null ? +opts.rate : 168.7;
    var vendorName = opts.vendorName || 'CJ프레시웨이';

    var wb = XLSX.read(buf, { type: 'array', cellStyles: true, cellNF: true });
    var sheetName = wb.SheetNames[0];
    var ws = wb.Sheets[sheetName];
    var rng = XLSX.utils.decode_range(ws['!ref']);
    var R0 = rng.s.r, R1 = rng.e.r, C1 = rng.e.c;

    function cell(r, c) { return ws[XLSX.utils.encode_cell({ r: r, c: c })]; }
    function v(r, c) { var x = cell(r, c); return x ? x.v : null; }
    function n(r, c) { var x = v(r, c); if (typeof x === 'number') return x; if (typeof x === 'string') { var k = parseFloat(x.replace(/,/g, '')); return isNaN(k) ? null : k; } return null; }

    // ---- 머리글 찾기 ----
    var H = null;
    for (var r = R0; r <= R1 && !H; r++) {
      var m = {};
      for (var c = 0; c <= C1; c++) { var t = norm(v(r, c)); if (t) (m[t] = m[t] || []).push(c); }
      if (m['단가'] && m['과세'] && m['부가세'] && m['비과세'] && (m['총합계'] || m['합계'])) {
        if (m['단가'].length > 1) throw new Error('이미 가공된 파일 같아요 (단가 열이 2개). ' + vendorName + ' 원본 파일을 넣어 주세요.');
        H = { row: r, no: (m['No'] || m['NO'] || [0])[0], kind: (m['구분'] || [1])[0], code: (m['상품코드'] || [2])[0], name: (m['상품명'] || [3])[0],
          origin: (m['원산지'] || [-1])[0], unit: (m['단위'] || [-1])[0], qty: (m['수량'] || [-1])[0], price: m['단가'][0],
          taxable: m['과세'][0], vat: m['부가세'][0], sum: (m['합계'] || [-1])[0], free: m['비과세'][0], grand: (m['총합계'] || m['합계'])[0] };
      }
    }
    if (!H) throw new Error('머리글(단가·과세·부가세·비과세·총합계)을 찾지 못했어요. ' + vendorName + '에서 내려받은 원본 파일이 맞는지 확인해 주세요.');
    if (H.qty < 0) throw new Error('수량 열을 찾지 못했어요.');

    var K = H.taxable;                       // 새 단가 열 자리 (0-based)
    var sh = function (c) { return c >= K ? c + 1 : c; };
    var O = { no: sh(H.no), kind: sh(H.kind), qty: sh(H.qty), price: sh(H.price), np: K, tx: sh(H.taxable), vat: sh(H.vat), sum: sh(H.sum), free: sh(H.free), grand: sh(H.grand) };
    var L = {}; Object.keys(O).forEach(function (k) { L[k] = colStr(O[k]); });

    // ---- 행 분류 ----
    var headerRows = {}, types = {};
    for (r = H.row; r <= R1; r++) {
      var isHeader = norm(v(r, H.price)) === '단가' && norm(v(r, H.taxable)) === '과세';
      if (isHeader) { headerRows[r] = 1; continue; }
      if (r <= H.row) continue;
      var kv = norm(v(r, H.kind)), nv = v(r, H.no);
      if (typeof nv === 'number' && n(r, H.price) != null && n(r, H.qty) != null) types[r] = 'data';
      else if (kv === '합계' || kv === '총합계' || kv === '총계') types[r] = 'total';
      else if (DATE_RE.test(kv) && (nv == null || norm(nv) === '')) types[r] = 'sub';
    }

    // ---- 새 통합문서 ----
    var book = new ExcelJS.Workbook();
    var out = book.addWorksheet(sheetName || 'sheet1', {
      pageSetup: { paperSize: 9, orientation: 'portrait', scale: 100, margins: { left: 0, right: 0, top: 0, bottom: 0, header: 0, footer: 0 }, horizontalCentered: true },
      views: [{ showGridLines: false }]
    });
    // 열 너비
    var cols = ws['!cols'] || [];
    for (c = 0; c <= C1; c++) {
      var src = cols[c] || {}; var w = src.width != null ? src.width : (src.wch != null ? src.wch + 0.83 : 8.43);
      var col = out.getColumn(sh(c) + 1); col.width = w;
      if (c >= H.price && c < K) col.hidden = true;     // 원본 단가 열 숨김
    }
    out.getColumn(K + 1).width = 7.66;
    // 행 높이
    var rowsMeta = ws['!rows'] || [];
    for (r = 0; r <= R1; r++) { var rm = rowsMeta[r]; if (rm && (rm.hpt || rm.hpx)) out.getRow(r + 1).height = rm.hpt || rm.hpx; }

    // 표 영역 (첫 머리글 ~ 합계 행) 판단용
    function inTable(r) { return headerRows[r] || types[r]; }
    var FONT = '굴림체';
    var thin = { style: 'thin' }, hair = { style: 'hair' };

    function styleFor(r, c, src) {
      var st = { font: { name: FONT, size: 9 }, alignment: { vertical: 'middle', wrapText: true } };
      var t = types[r];
      if (headerRows[r]) {
        st.font = { name: FONT, size: 9 };
        st.alignment.horizontal = 'center';
        st.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC0C0C0' } };
        st.border = { top: thin, left: thin, bottom: thin, right: thin };
      } else if (t) {
        st.font = { name: FONT, size: 7, bold: t !== 'data' };
        st.border = { top: thin, left: hair, bottom: t === 'data' ? hair : thin, right: hair };
        if (t === 'total') st.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFCC' } };
      }
      if (src && src.s && src.s.patternType === 'solid' && src.s.fgColor && src.s.fgColor.rgb && !headerRows[r]) {
        var rgb = String(src.s.fgColor.rgb).slice(-6).toUpperCase();
        if (rgb !== 'FFFFFF') st.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + rgb } };
      }
      if (src && src.z && src.z !== 'General') st.numFmt = src.z;
      return st;
    }
    function align(st, src, c, r) {
      if (st.alignment.horizontal) return;
      var t = types[r];
      if (src && typeof src.v === 'number') st.alignment.horizontal = 'right';
      else if (t === 'sub' && c === sh(H.kind)) st.alignment.horizontal = 'left';
      else if (t && (c === sh(H.name))) st.alignment.horizontal = 'left';
      else if (t) st.alignment.horizontal = 'center';
    }

    // 값 + 서식 복사
    for (r = 0; r <= R1; r++) {
      for (c = 0; c <= C1; c++) {
        var s0 = cell(r, c); var oc = sh(c);
        if (!s0 && !inTable(r)) continue;
        if (inTable(r) && oc > O.grand && !(s0 && s0.v != null && s0.v !== '')) continue;
        var dst = out.getCell(r + 1, oc + 1);
        if (s0 && s0.v != null && s0.t !== 'z') dst.value = s0.v;
        var st = styleFor(r, oc, s0); align(st, s0, oc, r);
        if (!inTable(r) && s0 && typeof s0.v === 'string') {
          var txt = s0.v;
          if (/청구서|명세서/.test(txt)) { st.font = { name: FONT, size: 15, bold: true }; st.alignment.horizontal = 'center'; }
          else if (/^\d+\s*\/\s*\d+$/.test(txt.trim())) { st.font = { name: '바탕체', size: 10 }; st.alignment.horizontal = 'center'; }
          else if (/출력시간/.test(txt)) { st.alignment.horizontal = 'right'; }
          else if (/사\s*업\s*장/.test(txt)) { st.alignment.horizontal = 'left'; }
          else st.alignment.horizontal = 'left';
          st.alignment.wrapText = false;
        }
        dst.style = st;
      }
      // 새 단가 열
      if (inTable(r)) {
        var nc = out.getCell(r + 1, K + 1);
        var stn = styleFor(r, K, null); stn.alignment.horizontal = headerRows[r] ? 'center' : 'right'; stn.numFmt = '#,##0_ ';
        nc.style = stn;
        if (headerRows[r]) nc.value = '단가';
      }
    }
    // 병합
    (ws['!merges'] || []).forEach(function (mg) {
      var a = mg.s.c, b = mg.e.c;
      var na = a >= K ? a + 1 : a, nb = b >= K ? b + 1 : b;
      if (a < K && b >= K) nb = b + 1;
      try { out.mergeCells(mg.s.r + 1, na + 1, mg.e.r + 1, nb + 1); } catch (e) { /* 겹침 무시 */ }
    });
    // 사업장 줄이 얇은 행에 걸려 잘리지 않도록 아래 행과 합치기 (기존 가공 파일과 동일)
    var mergedTL = {}; (ws['!merges'] || []).forEach(function (mg) { for (var rr = mg.s.r; rr <= mg.e.r; rr++) for (var cc = mg.s.c; cc <= mg.e.c; cc++) mergedTL[rr + ':' + cc] = 1; });
    for (r = 0; r <= R1; r++) for (c = 0; c <= C1; c++) {
      if (inTable(r)) continue;
      var sv = v(r, c);
      if (typeof sv === 'string' && /사\s*업\s*장/.test(sv) && !mergedTL[r + ':' + c] && !mergedTL[(r + 1) + ':' + c]) {
        var endC = Math.max(c, sh(H.name));
        try { out.mergeCells(r + 1, c + 1, r + 2, endC + 1); } catch (e) {}
      }
    }
    // 페이지 나누기
    var breaks = [];
    // 원본 페이지 구분(쪽번호 행 다음)을 그대로 유지
    for (r = 0; r <= R1; r++) {
      for (c = 0; c <= C1; c++) { var pv = v(r, c); if (typeof pv === 'string' && /^\s*\d+\s*\/\s*\d+\s*$/.test(pv)) { breaks.push(r + 2); break; } }
    }
    breaks.forEach(function (br) { if (br <= R1 + 1) out.getRow(br).addPageBreak(); });

    // ---- 수식 ----
    var groups = [], cur = null, subs = [], grand = { supply: 0, tax: 0, total: 0, orig: 0, origTax: 0 }, segStart = null;
    var first = null;
    function setF(r, c, f, val) { out.getCell(r + 1, c + 1).value = { formula: f, result: val }; }
    function setV(r, c, val) { out.getCell(r + 1, c + 1).value = val; }
    var pending = [];
    for (r = H.row + 1; r <= R1; r++) {
      var ty = types[r]; if (!ty) continue;
      var R = r + 1;
      if (ty === 'data') {
        if (segStart == null) segStart = r;
        var P0 = n(r, H.price), Q0 = n(r, H.qty);
        var oTx = n(r, H.taxable) || 0, oVat = n(r, H.vat) || 0, oFree = n(r, H.free) || 0;
        var taxable = oTx !== 0 || oVat !== 0;
        var np = xround(P0 * rate / 100, -1);
        var amt = xround(np * Q0, 0);
        var tx = taxable ? amt : 0, vat = taxable ? xround(amt / 10, 0) : 0, fr = taxable ? 0 : amt;
        setF(r, O.np, 'ROUND((' + L.price + R + '*' + rate + '%),-1)', np);
        if (taxable) {
          setF(r, O.tx, 'ROUND((' + L.np + R + '*' + L.qty + R + '),0)', tx);
          setF(r, O.vat, 'ROUND((' + L.tx + R + '/10),0)', vat);
          if (H.sum >= 0) setF(r, O.sum, L.tx + R + '+' + L.vat + R, tx + vat);
          setV(r, O.free, 0);
          setF(r, O.grand, H.sum >= 0 ? (L.sum + R) : (L.tx + R + '+' + L.vat + R), tx + vat);
        } else {
          setV(r, O.tx, 0); setV(r, O.vat, 0); if (H.sum >= 0) setV(r, O.sum, 0);
          setF(r, O.free, 'ROUND((' + L.np + R + '*' + L.qty + R + '),0)', fr);
          setF(r, O.grand, L.free + R, fr);
        }
        var it = { r: R, no: String(v(r, H.no)), code: String(v(r, H.code) || ''), name: String(v(r, H.name) || ''), spec: H.origin >= 0 ? String(v(r, H.origin) || '') : '', unit: H.unit >= 0 ? String(v(r, H.unit) || '') : '',
          qty: Q0, price: P0, newPrice: np, supply: tx + fr, tax: vat, total: tx + vat + fr, taxable: taxable };
        pending.push(it);
        grand.orig += oTx + oFree; grand.origTax += oVat;
      } else if (ty === 'sub') {
        var a = (first == null ? (segStart == null ? r : segStart) : first) + 1, b = R - 1;
        var g = { date: norm(v(r, H.kind)).replace(/-/g, '/'), items: pending, supply: 0, tax: 0, total: 0, tx: 0, vat: 0, sum: 0, fr: 0 };
        pending.forEach(function (x) { g.supply += x.supply; g.tax += x.tax; g.total += x.total; if (x.taxable) { g.tx += x.supply; g.vat += x.tax; } else g.fr += x.supply; });
        setF(r, O.tx, 'SUM(' + L.tx + a + ':' + L.tx + b + ')', g.tx);
        setF(r, O.vat, 'SUM(' + L.vat + a + ':' + L.vat + b + ')', g.vat);
        if (H.sum >= 0) setF(r, O.sum, 'SUM(' + L.sum + a + ':' + L.sum + b + ')', g.tx + g.vat);
        setF(r, O.free, 'SUM(' + L.free + a + ':' + L.free + b + ')', g.fr);
        setF(r, O.grand, 'SUM(' + L.grand + a + ':' + L.grand + b + ')', g.total);
        out.getCell(r + 1, O.np + 1).value = null;
        groups.push(g); subs.push(R); pending = []; first = r + 1; segStart = null;
        grand.supply += g.supply; grand.tax += g.tax; grand.total += g.total;
      } else if (ty === 'total') {
        var mk = function (col) { return subs.map(function (s) { return col + s; }).join('+') || '0'; };
        var sumOf = function (k) { return groups.reduce(function (acc, g) { return acc + g[k]; }, 0); };
        setF(r, O.tx, mk(L.tx), sumOf('tx'));
        setF(r, O.vat, mk(L.vat), sumOf('vat'));
        if (H.sum >= 0) setF(r, O.sum, mk(L.sum), sumOf('tx') + sumOf('vat'));
        setF(r, O.free, mk(L.free), sumOf('fr'));
        setF(r, O.grand, mk(L.grand), grand.total);
        out.getCell(r + 1, O.np + 1).value = null;
      }
    }
    if (pending.length) groups.push({ date: '소계 없음', items: pending, supply: 0, tax: 0, total: 0 });
    book.calcProperties = { fullCalcOnLoad: true };

    // 사업장 이름
    var buyer = '';
    for (r = 0; r < H.row && !buyer; r++) for (c = 0; c <= C1; c++) {
      var bv = v(r, c); if (typeof bv === 'string' && /사\s*업\s*장/.test(bv)) { buyer = bv.replace(/^.*?사\s*업\s*장\s*:?\s*/, '').replace(/^\[\d+\]\s*/, '').trim(); break; }
    }

    var data = await book.xlsx.writeBuffer();
    var file = (typeof Blob !== 'undefined' && !opts.outType) ? new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) : data;
    return {
      file: file, sheetName: sheetName, rate: rate, buyer: buyer, groups: groups, grand: grand, inserted: [],
      itemCount: groups.reduce(function (a, g) { return a + g.items.length; }, 0),
      columns: { newPrice: L.np, supply: L.tx + '+' + L.free, tax: L.vat, total: L.grand }
    };
  }

  root.CJProcessor = { process: process };
})(typeof window !== 'undefined' ? window : globalThis);
