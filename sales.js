/* 식자재 매출현황 — 거래명세서 원본을 거래처 자동 판별 → 가공 금액으로 원별·월별 매출 집계 */
(function (root) {
  'use strict';
  var VNAME = { welstory: '웰스토리', cj: 'CJ프레시웨이', shinsegae: '신세계푸드' };

  function siteName(s) {
    s = String(s || '');
    var m = /([가-힣A-Za-z0-9]+(?:유치원|어린이집|어린이 집))/.exec(s);
    if (m) return m[1].replace(/\s+/g, '');
    return s.replace(/^\[\d+\]\s*/, '').replace(/[_\s]*(급간식|급식|간식)$/, '').trim() || '이름 없음';
  }
  function monthOf(groups) {
    var cnt = {};
    (groups || []).forEach(function (g) {
      var ds = [g.date].concat((g.items || []).map(function (i) { return i.date; }));
      ds.forEach(function (d) { var m = /(\d{4})[\/.\-](\d{1,2})/.exec(String(d || '')); if (m) { var k = m[1] + '-' + ('0' + m[2]).slice(-2); cnt[k] = (cnt[k] || 0) + (g.items ? g.items.length : 1); } });
    });
    var best = null; Object.keys(cnt).forEach(function (k) { if (!best || cnt[k] > cnt[best]) best = k; });
    return best || '날짜 없음';
  }

  // 파일 안 글자로 거래처·종류 판별
  async function sniff(buf, name, libs) {
    name = String(name || '');
    if (/\.xls$/i.test(name)) {
      await libs.load();
      var wb = root.XLSX.read(new Uint8Array(buf), { type: 'array', sheetRows: 40 });
      var ws = wb.Sheets[wb.SheetNames[0]];
      var txt = root.XLSX.utils.sheet_to_csv(ws).replace(/\s+/g, '');
      if (/비과세/.test(txt) && /총합계/.test(txt)) return { vendor: 'cj' };
      if (/친환경/.test(txt) || /주문금액/.test(txt)) return { skip: 'CJ 친환경 내역서는 거래명세서와 금액이 겹쳐서 매출에 넣지 않아요' };
      return { skip: '어떤 거래처 파일인지 알아보지 못했어요' };
    }
    var zip = await root.JSZip.loadAsync(buf);
    var sf = zip.file('xl/sharedStrings.xml');
    var t = sf ? (await sf.async('string')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, '') : '';
    if (/매입금액/.test(t) && /품목코드/.test(t)) return { skip: '월별 발주품목 파일이라 매출에 넣지 않아요 (월별 사용품목 탭용)' };
    if (/입고금액/.test(t) && /사업장명/.test(t)) return { skip: '웰스토리 친환경 내역서는 거래명세서와 금액이 겹쳐서 매출에 넣지 않아요' };
    if (/평균단가/.test(t) && /부가세/.test(t)) return { vendor: 'shinsegae' };
    if (/공급가액/.test(t) && /세액/.test(t) && /총액/.test(t)) return { vendor: 'welstory' };
    if (/신세계/.test(name)) return { vendor: 'shinsegae' };
    if (/웰스토리/.test(name)) return { vendor: 'welstory' };
    return { skip: '어떤 거래처 파일인지 알아보지 못했어요' };
  }

  function toRecord(res, vendor, fileName) {
    var g = res.grand || {};
    var cost = (g.orig || 0) + (g.origTax || 0);
    var site = siteName(res.buyer || fileName);
    var month = monthOf(res.groups);
    return { key: vendor + '|' + site + '|' + month, file: fileName, vendor: vendor, site: site, month: month, rate: res.rate,
      supply: Math.round(g.supply || 0), tax: Math.round(g.tax || 0), total: Math.round(g.total || 0), cost: Math.round(cost), items: res.itemCount || 0, at: Date.now() };
  }

  // 엑셀로 받기
  async function buildExcel(records, ExcelJS) {
    var book = new ExcelJS.Workbook();
    var sites = Array.from(new Set(records.map(function (r) { return r.site; }))).sort();
    var months = Array.from(new Set(records.map(function (r) { return r.month; }))).sort();
    var font = { name: '맑은 고딕', size: 10 };
    var thin = { style: 'thin', color: { argb: 'FFBFBFBF' } };
    var border = { top: thin, left: thin, bottom: thin, right: thin };
    var head = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1A3A73' } };
    var sub = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2F8' } };
    function pivot(title, metric, label) {
      var ws = book.addWorksheet(title, { views: [{ state: 'frozen', xSplit: 1, ySplit: 3, showGridLines: false }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
      ws.getCell('A1').value = '㈜제이피코퍼레이션 식자재 ' + label + ' — 원별 · 월별';
      ws.getCell('A1').font = { name: '맑은 고딕', size: 14, bold: true };
      ws.getCell('A2').value = '단위: 원 · ' + (metric === 'profit' ? '차익 = 매출 합계 − 매입(원본) 합계' : metric === 'total' ? '부가세 포함' : metric === 'supply' ? '부가세 제외' : '원본 거래명세서 합계');
      ws.getCell('A2').font = { name: '맑은 고딕', size: 9, color: { argb: 'FF777777' } };
      var hdr = ['원'].concat(months.map(function (m) { return m.replace('-', '년 ') + '월'; })).concat(['합계']);
      var hr = ws.getRow(3); hdr.forEach(function (h, i) { var c = hr.getCell(i + 1); c.value = h; c.font = { name: '맑은 고딕', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = head; c.border = border; c.alignment = { horizontal: 'center', vertical: 'middle' }; });
      hr.height = 22;
      sites.forEach(function (s, i) {
        var row = ws.getRow(4 + i); row.getCell(1).value = s;
        months.forEach(function (m, j) {
          var v = records.filter(function (r) { return r.site === s && r.month === m; }).reduce(function (a, r) { return a + (metric === 'profit' ? r.total - r.cost : r[metric]); }, 0);
          var has = records.some(function (r) { return r.site === s && r.month === m; });
          row.getCell(j + 2).value = has ? v : null;
        });
        var lc = ws.getColumn(months.length + 1).letter;
        row.getCell(months.length + 2).value = { formula: 'SUM(B' + (4 + i) + ':' + lc + (4 + i) + ')' };
        row.eachCell({ includeEmpty: true }, function (c, k) { c.font = Object.assign({}, font, k === months.length + 2 ? { bold: true } : {}); c.border = border; if (k > 1) c.numFmt = '#,##0'; });
      });
      var tr = ws.getRow(4 + sites.length); tr.getCell(1).value = '합계';
      for (var k = 2; k <= months.length + 2; k++) { var L = ws.getColumn(k).letter; tr.getCell(k).value = { formula: 'SUM(' + L + '4:' + L + (3 + sites.length) + ')' }; }
      tr.eachCell({ includeEmpty: true }, function (c) { c.font = Object.assign({}, font, { bold: true }); c.fill = sub; c.border = border; c.numFmt = '#,##0'; });
      ws.getColumn(1).width = 22; for (k = 2; k <= months.length + 2; k++) ws.getColumn(k).width = 14;
    }
    pivot('매출 합계', 'total', '매출(부가세 포함)');
    pivot('공급가액', 'supply', '매출 공급가액');
    pivot('차익', 'profit', '차익');
    var d = book.addWorksheet('상세', { views: [{ state: 'frozen', ySplit: 1, showGridLines: false }] });
    var cols = [['월', 10], ['원', 20], ['거래처', 14], ['배율(%)', 9], ['품목 수', 8], ['공급가액', 13], ['세액', 11], ['매출 합계', 13], ['매입(원본)', 13], ['차익', 13], ['파일', 40]];
    var r1 = d.getRow(1); cols.forEach(function (c, i) { var x = r1.getCell(i + 1); x.value = c[0]; x.font = { name: '맑은 고딕', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; x.fill = head; x.border = border; x.alignment = { horizontal: 'center' }; d.getColumn(i + 1).width = c[1]; });
    records.slice().sort(function (a, b) { return a.month < b.month ? -1 : a.month > b.month ? 1 : a.site.localeCompare(b.site); }).forEach(function (r, i) {
      var row = d.getRow(i + 2), n = i + 2;
      [r.month, r.site, VNAME[r.vendor] || r.vendor, r.rate, r.items, r.supply, r.tax, { formula: 'F' + n + '+G' + n, result: r.total }, r.cost, { formula: 'H' + n + '-I' + n, result: r.total - r.cost }, r.file]
        .forEach(function (v, k) { var c = row.getCell(k + 1); c.value = v; c.font = font; c.border = border; if (k >= 5 && k <= 9) c.numFmt = '#,##0'; });
    });
    book.calcProperties = { fullCalcOnLoad: true };
    return book.xlsx.writeBuffer();
  }

  root.SalesBook = { sniff: sniff, toRecord: toRecord, buildExcel: buildExcel, siteName: siteName, VNAME: VNAME };
})(typeof window !== 'undefined' ? window : globalThis);
