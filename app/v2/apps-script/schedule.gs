/**
 * 我喜歡上班：班表＋檔案抄本＋員工紀錄（Apps Script，獨立專案「班表發布」）
 * 不用部署成網頁，網址維持只有自己能用。全部靠定時觸發去讀、去送，App 只跟資料庫講話。
 * 裝法：貼上整份，執行一次 setup（按授權），再把執行記錄裡的兩串雜湊登記進資料庫（export_link、record_link）。金鑰本身只在這個專案的指令碼屬性。
 * 班表：老闆在 App 按發布後 5 分鐘內讀最新的發出去；發布過的日子改了，30 分鐘沒再動就由資料庫自動更新（sql/shift_auto.sql）。
 * 檔案抄本：每 10 分鐘看一次資料庫，有變的分頁才重寫。這把金鑰只能讀抄本要的資料。
 * 員工紀錄：有人寫新的才去讀「員工表現追蹤」兩店的工作表現紀錄（每日回報、週報寫員工的部分），送進資料庫給打考核時看。只讀，不改那個檔案。
 * 店裡的檔案：拜訪紀錄和排程、外送每天幾單、茶葉用量跟平常比。只讀，不改那些檔案。檔案代號放在指令碼屬性，沒設就不跑。
 * 舊檔案的分頁：資料庫說要搬哪幾張（old_want）才讀，只讀 OLD_TABS 寫的這幾張，送一次就停。
 * 權限（appsscript.json 的 oauthScopes）：試算表、連外部網址、定時觸發、雲端硬碟只能讀。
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

/** 讀一間店現在的班表：這個月 1 號的前兩週（這一期可能跨月）到後面 70 天 */
function readDays_(store) {
  var now = new Date(Date.now() + 8 * 3600000), t0 = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 14 * 86400000, start = ymdKey_(t0), end = ymdKey_(now.getTime() + 70 * 86400000);
  var from = ymdKey_(t0).slice(2, 7).replace('-', ''), to = end.slice(2, 7).replace('-', ''), tabs = {};
  SpreadsheetApp.openById(SCHEDULE_SHEETS[store]).getSheets().forEach(function (sh) {
    var n = sh.getName(), m = /^(\d{4})(-\d)?$/.exec(n);
    if (!m || m[1] < from || m[1] > to || !sh.getLastRow()) return;
    tabs[n] = sh.getRange(1, 1, Math.min(sh.getLastRow(), 200), Math.min(sh.getLastColumn(), 40)).getDisplayValues();
  });
  return buildPublishDays_(tabs, start, end);
}

/** 每 5 分鐘：老闆按了發布就讀最新的；沒有的話看班表檔案有沒有動過，有動才讀。（每分鐘跑會超過 Google 一天 90 分鐘的額度） */
function shiftTick(force) {
  var P = PropertiesService.getScriptProperties(), key = P.getProperty('REC_KEY');
  if (!key) return false;
  var want;
  try { want = rpc_('shift_want', { p_key: key }) || []; } catch (err) { return false; }   // 網路不穩就等下一次，不要讓 Google 一直寄失敗信
  Object.keys(SCHEDULE_SHEETS).forEach(function (store) {
    var w = want.indexOf(store) >= 0;
    try {
      var at = String(DriveApp.getFileById(SCHEDULE_SHEETS[store]).getLastUpdated().getTime()), k = 'SH_' + store, old = (P.getProperty(k) || '0|0').split('|');
      // 檔案的修改時間偶爾會慢幾分鐘，所以每半小時不管有沒有動都整份讀一次
      var read = w || force === true || old[0] !== at || Date.now() - Number(old[1]) > 30 * 60000;
      rpc_('shift_put', { p_key: key, p_store: store, p_days: read ? readDays_(store) : null, p_error: null });
      if (read) P.setProperty(k, at + '|' + Date.now());
    } catch (err) {
      try { rpc_('shift_put', { p_key: key, p_store: store, p_days: null, p_error: String(err.message || err) }); } catch (e2) {}
    }
  });
  return true;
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

/** 第一次用：執行這個，授權，再把記錄裡的雜湊登記進資料庫。可以重跑，金鑰不會換 */
function setup() {
  var P = PropertiesService.getScriptProperties();
  copyFile_();
  Object.keys(SCHEDULE_SHEETS).forEach(function (s) { Logger.log(s + ' 讀到 ' + readDays_(s).length + ' 天'); });
  recFile_();
  ['COPY_KEY', 'REC_KEY'].forEach(function (k) {
    if (!P.getProperty(k)) P.setProperty(k, Utilities.getUuid() + Utilities.getUuid());
    Logger.log(k + ' 雜湊 ' + sha_(P.getProperty(k)));
  });
  trigger_('copyTick', 10);
  trigger_('shiftTick', 5);
  Logger.log('設定好了');
}

/** 雜湊登記好之後執行一次：馬上全部跑一遍 */
function firstRun() {
  Logger.log('班表 ' + shiftTick(true) + '、抄本 ' + copyTick());
  annFiles_();
}

/** 換版前搬舊資料用：把整理好的檔案（代號放在指令碼屬性 OLD_FILE）送進資料庫。可以重跑，新版自己填的不會被蓋掉 */
function oldLoad() {
  var P = PropertiesService.getScriptProperties(), j = JSON.parse(DriveApp.getFileById(P.getProperty('OLD_FILE')).getBlob().getDataAsString('UTF-8'));
  ['rev', 'dep', 'waste'].forEach(function (k) { Logger.log(k + ' ' + JSON.stringify(rpc_('old_put', { p_key: P.getProperty('REC_KEY'), p_kind: k, p_rows: j[k] }))); });
}

/** 先拿掉這支自己裝過的同名觸發，再裝一個，重跑不會變兩個 */
function trigger_(fn, minutes) {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === fn) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger(fn).timeBased().everyMinutes(minutes).create();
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

/** 舊公告：資料庫列出還缺檔案的，把原本的 PDF 送進去。送過的不會再送。檔案代號在資料庫，不寫在這裡 */
function annFiles_() {
  var key = PropertiesService.getScriptProperties().getProperty('REC_KEY');
  (rpc_('copy_ann_todo', { p_key: key }) || []).forEach(function (x) {
    var b = DriveApp.getFileById(x.file).getBlob();
    rpc_('copy_ann_file', { p_key: key, p_id: x.id, p_mime: b.getContentType(), p_data: Utilities.base64Encode(b.getBytes()) });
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
  shopTick();
  oldTick();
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
    // 檔案沒動過就不讀，最多一小時還是會讀一次
    var id = P.getProperty('REC_FILE'), at = id ? String(DriveApp.getFileById(id).getLastUpdated().getTime()) : '', old = (P.getProperty('REC_AT') || '0|0').split('|');
    if (!id || (old[0] === at && Date.now() - Number(old[1]) < 3600000)) return false;
    var ss = recFile_();
    var from = recFrom_(Date.now()), rows = [];
    REC_TABS.forEach(function (n) {
      var sh = ss.getSheetByName(n);
      if (!sh) throw new Error('找不到分頁 ' + n);
      rows = rows.concat(recRows_(sh.getRange(1, 1, sh.getLastRow(), 8).getDisplayValues(), from));
    });
    rpc_('record_sync', { p_key: key, p_from: from, p_rows: rows, p_error: null });
    P.setProperty('REC_AT', at + '|' + Date.now());
    return true;
  } catch (err) {
    try { rpc_('record_sync', { p_key: key, p_from: REC_MIN, p_rows: [], p_error: String(err.message || err) }); } catch (e2) {}
    return false;
  }
}

// ---------- 店裡的檔案：拜訪、外送單數、茶葉用量 ----------
// 指令碼屬性：VISIT_FROM（從哪天的拜訪開始送，空白＝不送）、SHOP_熱河、SHOP_鳳山中山（外送檔）、STOCK_熱河、STOCK_鳳山中山（庫存表）
var TEA_INV = [/^和茶/, /307/, /308/, /上品紅茶/, /505/, /金萱紅茶/];   // 順序跟 sql/tea.sql 的 tea_trend_put 一樣
var TEA_REF = ['2026-09-14', '2026-11-10'];   // 基準量就是這段時間定的

function dayKey_(v) { return Object.prototype.toString.call(v) === '[object Date]' ? Utilities.formatDate(v, 'Asia/Taipei', 'yyyy-MM-dd') : ''; }
function addKey_(k, n) { return ymdKey_(Date.parse(k) + n * 86400000); }

/** 拜訪紀錄：日期、星期、姓名、地點、方式、單位、樓層、…回報人 10、時間 11、杯數 14、班別 16、確認 17、同行 18、確認人 19 */
function visitRows_(values, from) {
  return values.slice(1).map(function (r) {
    var d = dayKey_(r[0]), x = function (c) { return String(r[c - 1] === undefined || r[c - 1] === null ? '' : r[c - 1]).trim(); };
    if (!d || d < from) return null;
    var at = Object.prototype.toString.call(r[10]) === '[object Date]' ? Utilities.formatDate(r[10], 'Asia/Taipei', 'yyyyMMddHHmmss') : x(11);
    return { k: [d, at, x(3), x(6), x(8)].join('|'), d: d, w: x(3), loc: x(4), u: x(6), f: x(7).replace(/F$/i, ''), c: Math.max(0, Math.round(Number(r[13]) || 0)), sh: x(16), rep: x(10), ok: x(17), m: x(18), by: x(19) };
  }).filter(Boolean);
}
/** 拜訪排程：星期、班別、地點、路線 */
function visitPlan_(values) {
  return values.slice(1).map(function (r) {
    var wd = '日一二三四五六'.indexOf(String(r[0]).replace(/[星期週禮拜]/g, '').trim() || 'x');
    return wd < 0 || !String(r[2]).trim() ? null : { wd: wd, sh: String(r[1]).trim() || '晚班', loc: String(r[2]).trim(), route: String(r[3] || '').trim() };
  }).filter(Boolean);
}
/** 外送紀錄：日期在第 2 欄、杯數第 12 欄。沒有單的日子也送 0，刪掉的單才會跟著少 */
function delivDays_(values, from, to) {
  var D = {};
  for (var k = from; k <= to; k = addKey_(k, 1)) D[k] = { d: k, n: 0, c: 0 };
  values.slice(1).forEach(function (r) { var x = D[dayKey_(r[1])]; if (x) { x.n++; x.c += Math.max(0, Math.round(Number(r[11]) || 0)); } });
  return Object.keys(D).map(function (k) { return D[k]; });
}
/** 早班庫存表一個月的茶葉出庫：{ 'yyyy-MM-dd': [六種茶] } */
function stockTea_(values, ym) {
  var out = {}, lab = values[2] || [], g = [];
  for (var c = 2; c < lab.length; c++) if (String(lab[c]).trim() === '出庫') g.push(c);
  values.slice(3).forEach(function (r) {
    var name = String(r[0] || '').trim();
    if (!name || /簽名|空白/.test(name) || /杯|濾心|口罩|垃圾|愛惠普|吸管|袋|貼紙/.test(name)) return;
    TEA_INV.forEach(function (re, i) {
      if (!re.test(name)) return;
      g.forEach(function (c, n) { var x = r[c]; if (typeof x !== 'number' || !(x > 0)) return; var k = ym + '-' + ('0' + (n + 1)).slice(-2); (out[k] = out[k] || [0, 0, 0, 0, 0, 0])[i] += x; });
    });
  });
  return out;
}
/** 最近 28 天每天平均 ÷ 基準那段的平均，每種茶分開，限制在 ±30% */
function teaTrend_(days, today) {
  var avg = function (a, b) {
    var t = [0, 0, 0, 0, 0, 0], n = 0;
    Object.keys(days).forEach(function (k) { if (k >= a && k <= b) { n++; days[k].forEach(function (x, i) { t[i] += x; }); } });
    return t.map(function (x) { return n ? x / n : 0; });
  };
  var A = avg(TEA_REF[0], TEA_REF[1]), B = avg(addKey_(today, -28), addKey_(today, -1));
  return A.map(function (a, i) { return a && B[i] ? Math.max(0.7, Math.min(1.3, B[i] / a)) : 1; });
}

/** 拜訪、外送：檔案有動才讀，最多 6 小時讀一次。茶葉用量：一天一次 */
function shopTick(force) {
  var P = PropertiesService.getScriptProperties(), key = P.getProperty('REC_KEY'), from = P.getProperty('VISIT_FROM');
  if (!key) return false;
  var today = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd');
  Object.keys(SCHEDULE_SHEETS).forEach(function (store) {
    try {
      var id = P.getProperty('SHOP_' + store), k = 'SHOPAT_' + store, old = (P.getProperty(k) || '0|0').split('|');
      var at = id && from ? String(DriveApp.getFileById(id).getLastUpdated().getTime()) : '';
      if (at && (force === true || old[0] !== at && Date.now() - Number(old[1]) > 1500000 || Date.now() - Number(old[1]) > 21600000)) {
        var ss = SpreadsheetApp.openById(id), all = function (n) { var sh = ss.getSheetByName(n); if (!sh) throw new Error('找不到分頁 ' + n); return sh.getDataRange().getValues(); };
        var f0 = [from, addKey_(today, -62)].sort()[1];   // 兩個月前的不再重讀
        rpc_('visit_put', { p_key: key, p_store: store, p_from: f0, p_rows: visitRows_(all('拜訪紀錄'), f0), p_plan: visitPlan_(all('拜訪排程')) });
        rpc_('deliv_put', { p_key: key, p_store: store, p_rows: delivDays_(all('外送紀錄'), addKey_(today, -35), today) });
        P.setProperty(k, at + '|' + Date.now());
      }
      var sid = P.getProperty('STOCK_' + store);
      if (sid && (force === true || P.getProperty('TEAAT_' + store) !== today)) {
        var book = SpreadsheetApp.openById(sid), days = {}, yms = {};
        [TEA_REF, [addKey_(today, -28), addKey_(today, -1)]].forEach(function (r) { for (var d = r[0]; d <= r[1]; d = addKey_(d, 1)) yms[d.slice(0, 7)] = 1; });
        Object.keys(yms).forEach(function (ym) {
          var t = ym.slice(2, 4) + ym.slice(5), sh = book.getSheetByName(t + '早班') || book.getSheetByName(t + '月早班');
          var S = sh ? stockTea_(sh.getDataRange().getValues(), ym) : {};
          Object.keys(S).forEach(function (d) { days[d] = S[d]; });
        });
        rpc_('tea_trend_put', { p_key: key, p_store: store, p_f: teaTrend_(days, today) });
        P.setProperty('TEAAT_' + store, today);
      }
    } catch (err) { Logger.log(store + ' ' + (err.message || err)); }   // 下一次再試，資料庫留著上一次的
  });
  return true;
}

// ---------- 舊檔案的分頁 ----------
// 指令碼屬性：BOSS_FILE（老闆管理中心）、OPS_FILE（營運回報）、EMP_FILE（員工人事）；新人訓練在 REC_FILE
var OLD_TABS = {
  adj: ['BOSS_FILE', '48_留茶湯調整'], fridge: ['BOSS_FILE', '49_冰箱茶桶'], punch: ['BOSS_FILE', '35_打卡申覆'], weekly: ['OPS_FILE', '幹部週報'],
  att: ['BOSS_FILE', '34_考勤異常'], spot: ['BOSS_FILE', '44_清潔抽查'], place: ['BOSS_FILE', '51_拜訪地點'], stall: ['BOSS_FILE', '52_拜訪攤位'],
  red: ['OPS_FILE', '紅榜'], redstd: ['OPS_FILE', '紅榜標準'], black: ['OPS_FILE', '黑榜'], train: ['REC_FILE', '新人訓練紀錄'], trainstd: ['REC_FILE', '新人訓練主檔'],
  meet: ['EMP_FILE', '開會內容'], say: ['EMP_FILE', '對可樂說']
};
function oldTick() {
  var P = PropertiesService.getScriptProperties(), key = P.getProperty('REC_KEY'), want = [];
  if (!key || !P.getProperty('BOSS_FILE')) return false;
  try { want = rpc_('old_want', { p_key: key }) || []; } catch (err) { return false; }
  want.forEach(function (k) {
    var t = OLD_TABS[k], rows = [], e = null;
    try {
      if (!t) throw new Error('沒有這一張');
      var sh = SpreadsheetApp.openById(P.getProperty(t[0])).getSheetByName(t[1]);
      if (!sh) throw new Error('找不到分頁 ' + t[1]);
      rows = sh.getDataRange().getDisplayValues();
    } catch (err) { e = String(err.message || err); }
    try { Logger.log(k + ' ' + JSON.stringify(rpc_('old_tab_put', { p_key: key, p_kind: k, p_rows: rows, p_error: e }))); } catch (err) { Logger.log(k + ' ' + (err.message || err)); }
  });
  return want.length;
}
