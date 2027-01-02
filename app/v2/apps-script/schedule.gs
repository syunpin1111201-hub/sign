/**
 * 我喜歡上班：班表發布＋檔案抄本＋員工紀錄（Apps Script 網頁應用程式）
 * 貼上這一整份取代「班表發布」專案裡的程式，執行一次 setup（按授權），再用「管理部署 → 編輯 → 新版本」部署，網址不會變。
 * 綁定方式：獨立專案即可，部署為「網頁應用程式」，執行身分選「我」，存取權選「任何人」。
 * App 會把老闆的登入 token 一起送過來，資料庫會檢查權限，程式裡不放任何金鑰。
 * 檔案抄本：每 10 分鐘看一次資料庫，有變的分頁才重寫。專用金鑰由這裡自己產生，只放在這個專案的指令碼屬性，只能讀抄本要的資料。
 * 員工紀錄：同一個時間去讀「員工表現追蹤」兩店的工作表現紀錄（每日回報、週報寫員工的部分），送進資料庫給打考核時看。只讀，不改那個檔案。
 * 權限（appsscript.json 的 oauthScopes）：試算表、連外部網址、定時觸發、雲端硬碟只能讀。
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
    if (body.action === 'copy') return out(copyNow_(body.token));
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

// ---------- 檔案抄本 ----------
var COPY_NAME = '我喜歡上班_資料抄本（只能看）';

/** 第一次在編輯器執行：按授權、建檔案、設定每 10 分鐘看一次。可以重複執行。 */
function setup() {
  copyFile_();
  copyTrigger_();
  SpreadsheetApp.openById(SCHEDULE_SHEETS['熱河']).getName();
  recFile_();
  DriveApp.getStorageUsed();   // 讓授權一次問完：舊公告的 PDF 要用（只能讀）
  Logger.log('設定好了，可以部署新版本');
}

function copyTrigger_() {
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'copyTick'; });
  if (!has) ScriptApp.newTrigger('copyTick').timeBased().everyMinutes(10).create();
}

function rpc_(fn, arg) {
  var res = UrlFetchApp.fetch(SB_URL + '/rest/v1/rpc/' + fn, { method: 'post', contentType: 'application/json', headers: { apikey: SB_KEY }, payload: JSON.stringify(arg), muteHttpExceptions: true });
  var text = res.getContentText(), j = null;
  try { j = JSON.parse(text); } catch (err) {}
  if (res.getResponseCode() !== 200) throw new Error((j && j.message) || 'rpc_' + res.getResponseCode());
  return j;
}

function sha_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

/** App 按「抄一份」：先由資料庫確認是老闆，還沒連過就產生金鑰並登記，再馬上抄一次 */
function copyNow_(token) {
  var P = PropertiesService.getScriptProperties(), st = rpc_('export_status', { p_token: token });
  if (!P.getProperty('COPY_KEY') || !st.linked) {
    var key = Utilities.getUuid() + Utilities.getUuid();
    rpc_('export_key_set', { p_token: token, p_hash: sha_(key) });
    P.setProperty('COPY_KEY', key);
  }
  if (!P.getProperty('REC_KEY')) {
    var k2 = Utilities.getUuid() + Utilities.getUuid();
    rpc_('record_key_set', { p_token: token, p_hash: sha_(k2) });
    P.setProperty('REC_KEY', k2);
  }
  copyTrigger_();
  var ok = copyTick();
  try { annFiles_(token); } catch (err) { Logger.log('公告檔案：' + err); }
  return { ok: ok };
}

/** 舊公告：資料庫列出還缺檔案的，把原本的 PDF 送進去。送過的不會再送。檔案代號在資料庫，不寫在這裡 */
function annFiles_(token) {
  (rpc_('ann_old_todo', { p_token: token }) || []).forEach(function (x) {
    var b = DriveApp.getFileById(x.file).getBlob();
    rpc_('ann_old_file', { p_token: token, p_id: x.id, p_mime: b.getContentType(), p_data: Utilities.base64Encode(b.getBytes()) });
  });
}

function copyFile_() {
  var P = PropertiesService.getScriptProperties(), id = P.getProperty('COPY_FILE');
  if (id) return SpreadsheetApp.openById(id);
  var ss = SpreadsheetApp.create(COPY_NAME), sh = ss.getSheets()[0].setName('說明');
  sh.getRange(1, 1, 4, 1).setValues([['這份是「我喜歡上班」新版資料庫的抄本，自動更新。'], ['在這裡改不會回到 App，要改請在 App 改。下次更新時，這裡改的會被蓋掉。'], ['有薪資和借支，請不要分享給別人。'], ['班表看原本的 Google 班表，這裡不抄。']]);
  sh.setColumnWidth(1, 640);
  P.setProperty('COPY_FILE', ss.getId());
  return ss;
}

/** 文字開頭是 = + - @ 的，前面加 '，避免被當成公式 */
function cell_(v) {
  if (v === null || v === undefined) return '';
  return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
}

function copyTick() {
  recTick();
  var P = PropertiesService.getScriptProperties(), key = P.getProperty('COPY_KEY'), lock = LockService.getScriptLock();
  if (!key || !lock.tryLock(20000)) return false;
  try {
    var tabs = rpc_('export_load', { p_key: key });
    if (!Array.isArray(tabs) || !tabs.length) throw new Error('沒有拿到資料');
    var ss = copyFile_();
    tabs.forEach(function (t) {
      var h = sha_(JSON.stringify([t.head, t.rows])), sh = ss.getSheetByName(t.name);
      if (sh && P.getProperty('H_' + t.name) === h) return;
      if (!sh) sh = ss.insertSheet(t.name, ss.getSheets().length);
      var w = t.head.length, all = [t.head].concat(t.rows.map(function (r) { return r.map(cell_); }));
      if (sh.getMaxRows() < all.length) sh.insertRowsAfter(sh.getMaxRows(), all.length - sh.getMaxRows());
      sh.getRange(1, 1, all.length, w).setValues(all);
      var rest = sh.getLastRow() - all.length;
      if (rest > 0) sh.getRange(all.length + 1, 1, rest, w).clearContent();
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, w).setFontWeight('bold');
      P.setProperty('H_' + t.name, h);
    });
    rpc_('export_mark', { p_key: key, p_url: 'https://docs.google.com/spreadsheets/d/' + ss.getId() + '/edit', p_error: null });
    return true;
  } catch (err) {
    try { rpc_('export_mark', { p_key: key, p_url: null, p_error: String(err.message || err) }); } catch (e2) {}
    return false;
  } finally { lock.releaseLock(); }
}

// ---------- 員工紀錄 ----------
// 檔案代號放在指令碼屬性 REC_FILE，不寫在公開的程式庫裡。沒設就不跑
function recFile_() {
  var id = PropertiesService.getScriptProperties().getProperty('REC_FILE');
  return id ? SpreadsheetApp.openById(id) : null;
}
var REC_TABS = ['熱河工作表現紀錄', '鳳山工作表現紀錄'];
var REC_MIN = '2026-12-21';

/** 從上一期的第一天開始（最早 2026/12/21）。t 是毫秒 */
function recFrom_(t) {
  var d = new Date(t + 8 * 3600000), y = d.getUTCFullYear(), m = d.getUTCMonth() - (d.getUTCDate() > 20 ? 1 : 2);
  var k = ymdKey_(Date.UTC(y, m, 21));
  return k < REC_MIN ? REC_MIN : k;
}

/** 欄位：日期、門市、姓名、崗位、項目、狀況、內容、回報人。沒寫日期的，排在範圍後面才算 */
function recRows_(values, from) {
  var out = [], on = false;
  values.slice(1).forEach(function (r) {
    var m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(String(r[0]).trim());
    var k = m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : '';
    if (k && k >= from) on = true;
    if (k ? k < from : !on) return;
    if (!String(r[2]).trim() || !String(r[6]).trim()) return;
    out.push([r[0], r[1], r[2], r[4], r[5], r[6], r[7]].map(function (x) { return String(x).trim(); }));
  });
  return out;
}

function recTick() {
  var P = PropertiesService.getScriptProperties(), key = P.getProperty('REC_KEY');
  if (!key) return false;
  try {
    var ss = recFile_();
    if (!ss) return false;
    var from = recFrom_(Date.now()), rows = [];
    REC_TABS.forEach(function (n) {
      var sh = ss.getSheetByName(n);
      if (!sh) throw new Error('找不到分頁 ' + n);
      rows = rows.concat(recRows_(sh.getRange(1, 1, sh.getLastRow(), 8).getDisplayValues(), from));
    });
    rpc_('record_sync', { p_key: key, p_from: from, p_rows: rows, p_error: null });
    return true;
  } catch (err) {
    try { rpc_('record_sync', { p_key: key, p_from: REC_MIN, p_rows: [], p_error: String(err.message || err) }); } catch (e2) {}
    return false;
  }
}
