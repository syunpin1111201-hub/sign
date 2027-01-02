/**
 * 我喜歡上班：班表發布（Apps Script 網頁應用程式）
 * 綁定方式：獨立專案即可，部署為「網頁應用程式」，執行身分選「我」，存取權選「任何人」。
 * App 會把老闆的登入 token 一起送過來，資料庫會檢查權限，這裡不存放任何金鑰。
 * 2027-01-02 版：沒寫名字、只寫一個字的支援班也會發布。改完要在 Apps Script 重新部署才會生效。
 */

var SCHEDULE_SHEETS = {
  '熱河': '12C1R6RInJy9dP7gxeKro0eFKEXwh3JOPwUCdht2KHb0',
  '鳳山中山': '12mwz4Tlsc3qTvGso-5a1c4mrAhfh9au3g06IKRYBwmU'
};
var SB_URL = 'https://ylspqmehskskhhrauwoo.supabase.co';
var SB_KEY = 'sb_publishable_2bQtxKJW2B3vCfyex21l8Q_z5aqWFMM';
var SKIP_NAMES = ['可樂', '籃可樂'];
var OFF_CODES = ['休', '指休', '特休', '請假', '排休', '颱風假'];
// 時段後面的標記。沒有寫名字的列，標記以外剩下的那個字就是暱稱（幹部晚上來支援的班）
var TAG_CHARS = '補加鳳熱';
var NAME_RE = /^[\u4e00-\u9fff]{2,4}$/;

function pad4_(s) {
  s = String(s).trim();
  while (s.length < 4) s = '0' + s;
  return s;
}

function parseTime_(v) {
  // 時段後面可能有標記（補、加、鳳、人名字…），原樣保留
  var m = /^(\d{3,4})\s*-\s*(\d{3,4})\s*(.*)$/.exec(v);
  if (!m) return null;
  var tag = m[3].trim();
  return { start: pad4_(m[1]), text: pad4_(m[1]) + '-' + pad4_(m[2]) + tag };
}

function ymdKey_(t) {
  var d = new Date(t);
  var mm = ('0' + (d.getUTCMonth() + 1)).slice(-2);
  var dd = ('0' + d.getUTCDate()).slice(-2);
  return d.getUTCFullYear() + '-' + mm + '-' + dd;
}

/** 沒寫名字的列：'1800-2300甲鳳' → ['甲', '1800-2300鳳']。沒有暱稱就回傳 null。真名在資料庫對照 */
function nickShift_(v) {
  var m = /^(\d{3,4})\s*-\s*(\d{3,4})\s*(.*)$/.exec(v);
  if (!m) return null;
  var nick = '', tag = '';
  m[3].trim().split('').forEach(function (ch) { if (TAG_CHARS.indexOf(ch) >= 0) tag += ch; else nick += ch; });
  if (!/^[\u4e00-\u9fff]{1,2}$/.test(nick)) return null;
  return { nick: nick, start: pad4_(m[1]), text: pad4_(m[1]) + '-' + pad4_(m[2]) + tag };
}

/** 找出分頁裡每個班表區塊：從「時間」列開始，到「早班人數／晚班人數」或下一個「時間」列前結束 */
function blocksOf_(values) {
  var blocks = [];
  for (var i = 0; i < values.length; i++) {
    if (String((values[i] || [])[1] || '').trim() !== '時間') continue;
    var end = i + 1;
    while (end < values.length) {
      var b = String((values[end] || [])[1] || '').trim();
      if (b === '早班人數' || b === '晚班人數' || b === '時間') break;
      end++;
    }
    blocks.push({ header: i, end: end });
  }
  return blocks;
}

/**
 * 解析單一區塊。表頭只有 M/D，年份取最接近 refTime 的那一年（表格裡的年份不可靠，不用）。
 * 結果寫入 out： { 'YYYY-MM-DD': { e: [[姓名, 時段]], l: [...], off: [[姓名, 休假別]] } }
 */
function parseBlock_(values, block, refTime, out) {
  var head = values[block.header] || [];
  var refY = new Date(refTime).getUTCFullYear();

  var dateCols = {};
  for (var c = 0; c < head.length; c++) {
    var h = /^[一二三四五六日]\s*(\d{1,2})\/(\d{1,2})$/.exec(String(head[c]).trim());
    if (!h) continue;
    var best = null;
    [refY - 1, refY, refY + 1].forEach(function (y) {
      var t = Date.UTC(y, +h[1] - 1, +h[2]);
      if (best === null || Math.abs(t - refTime) < Math.abs(best - refTime)) best = t;
    });
    dateCols[c] = ymdKey_(best);
  }

  Object.keys(dateCols).forEach(function (k) {
    var col = +k;
    var key = dateCols[col];
    if (out[key]) return;
    // 姓名欄：往左找第一個非日期欄且有人名的欄位（每個區塊的姓名欄不同）
    var nameCol = -1;
    for (var j = col - 1; j >= 0 && nameCol < 0; j--) {
      if (dateCols[j]) continue;
      for (var r = block.header + 1; r < block.end; r++) {
        if (NAME_RE.test(String((values[r] || [])[j] || '').trim())) { nameCol = j; break; }
      }
    }
    if (nameCol < 0) return;

    var day = { e: [], l: [], off: [] };
    for (r = block.header + 1; r < block.end; r++) {
      var row = values[r] || [];
      var name = String(row[nameCol] || '').trim();
      if (!name) {
        var nk = nickShift_(String(row[col] || '').trim());
        if (nk) day[+nk.start >= 1400 ? 'l' : 'e'].push([nk.nick, nk.text]);
        continue;
      }
      if (!NAME_RE.test(name) || SKIP_NAMES.indexOf(name) >= 0) continue;
      var cell = String(row[col] || '').trim();
      if (!cell) continue;
      var tm = parseTime_(cell);
      if (tm) {
        day[+tm.start >= 1400 ? 'l' : 'e'].push([name, tm.text]);
      } else if (OFF_CODES.indexOf(cell) >= 0) {
        day.off.push([name, cell]);
      }
    }
    if (day.e.length || day.l.length || day.off.length) out[key] = day;
  });
}

/**
 * 解析整個月份分頁。refTime 是要發布的開始日（毫秒）。
 * 回傳 { 'YYYY-MM-DD': { e, l, off } }
 */
function parseTab_(values, refTime) {
  var out = {};
  blocksOf_(values).forEach(function (b) { parseBlock_(values, b, refTime, out); });
  return out;
}

/**
 * 組出要發布的班表。tabs: { '2601': values, ... }
 * 同一天若多個分頁都有，優先採用分頁名稱符合該月的（例如 12 月用 2512）。
 */
function buildPublishDays_(tabs, startKey, endKey) {
  var parsed = {};
  var refTime = Date.UTC(+startKey.slice(0, 4), +startKey.slice(5, 7) - 1, +startKey.slice(8, 10));
  Object.keys(tabs).forEach(function (name) { parsed[name] = parseTab_(tabs[name], refTime); });

  var keys = {};
  Object.keys(parsed).forEach(function (name) {
    Object.keys(parsed[name]).forEach(function (k) { keys[k] = true; });
  });

  var days = [];
  Object.keys(keys).sort().forEach(function (k) {
    if (k < startKey || k > endKey) return;
    var yymm = k.slice(2, 4) + k.slice(5, 7);
    var pick = null, fallback = null;
    Object.keys(parsed).forEach(function (name) {
      if (!parsed[name][k]) return;
      if (name.slice(0, 4) === yymm) pick = parsed[name][k];
      fallback = parsed[name][k];
    });
    var src = pick || fallback;
    days.push({ d: k.replace(/-/g, '/'), e: src.e, l: src.l, off: src.off });
  });
  return days;
}

function doPost(e) {
  var out = function (obj) {
    return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
  };
  try {
    var body = JSON.parse(e.postData.contents);
    var store = body.store, start = body.start, end = body.end;
    if (!SCHEDULE_SHEETS[store]) return out({ ok: false, error: 'store_invalid' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return out({ ok: false, error: 'date_invalid' });

    var ss = SpreadsheetApp.openById(SCHEDULE_SHEETS[store]);
    var tabs = {};
    ss.getSheets().forEach(function (sh) {
      var n = sh.getName();
      if (!/^\d{4}(-\d)?$/.test(n)) return;
      var rows = Math.min(sh.getLastRow(), 200), cols = Math.min(sh.getLastColumn(), 40);
      tabs[n] = sh.getRange(1, 1, rows, cols).getDisplayValues();
    });

    var days = buildPublishDays_(tabs, start, end);
    if (!days.length) return out({ ok: false, error: 'no_days' });

    var res = UrlFetchApp.fetch(SB_URL + '/rest/v1/rpc/publish_shifts', {
      method: 'post',
      contentType: 'application/json',
      headers: { apikey: SB_KEY },
      payload: JSON.stringify({ p_token: body.token, p_store: store, p_start: start, p_end: end, p_days: days }),
      muteHttpExceptions: true
    });
    var code = res.getResponseCode();
    var text = res.getContentText();
    if (code !== 200) {
      var msg = 'publish_failed';
      try { msg = JSON.parse(text).message || msg; } catch (err) {}
      return out({ ok: false, error: msg });
    }
    return out({ ok: true, days: days.length, result: JSON.parse(text) });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}

/** 測試用：在 Apps Script 編輯器執行，會把解析結果寫入記錄檔（不發布）。 */
function testParse() {
  var ss = SpreadsheetApp.openById(SCHEDULE_SHEETS['熱河']);
  var tabs = {};
  ss.getSheets().forEach(function (sh) {
    var n = sh.getName();
    if (/^\d{4}(-\d)?$/.test(n)) tabs[n] = sh.getRange(1, 1, Math.min(sh.getLastRow(), 200), Math.min(sh.getLastColumn(), 40)).getDisplayValues();
  });
  var days = buildPublishDays_(tabs, '2026-12-20', '2027-01-02');
  Logger.log(JSON.stringify(days.slice(0, 2)));
  Logger.log('days=' + days.length);
}
