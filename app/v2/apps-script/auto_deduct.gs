// 不用裝這份（2027-01-03）：自動扣改由資料庫自己做，見 sql/loan_auto.sql。留著只是紀錄
// 需要「指令碼屬性」已設定 SUPA_URL、SUPA_SERVICE_KEY（與 loanNotifyTick 相同）
// 專案時區請設為 Asia/Taipei

function loanAutoDeductRun() {
  var P = PropertiesService.getScriptProperties();
  var url = P.getProperty('SUPA_URL');
  var key = P.getProperty('SUPA_SERVICE_KEY');
  var period = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM');
  var res = UrlFetchApp.fetch(url + '/rest/v1/rpc/loan_auto_deduct', {
    method: 'post',
    contentType: 'application/json',
    headers: { apikey: key },
    payload: JSON.stringify({ p_period: period }),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) {
    pushToGroup('【自動扣款失敗】' + period + '\n' + res.getContentText());
    return;
  }
  var d = JSON.parse(res.getContentText());
  var items = d.items || [];
  if (!items.length) {
    pushToGroup('【自動扣款】' + period + '\n本月沒有需要扣的借支');
    return;
  }
  var msg = '【自動扣款】' + period + '\n共 ' + items.length + ' 筆，合計 ' + d.total + ' 元';
  items.forEach(function (x) {
    msg += '\n' + x.name + '（' + x.store + '）' + x.amount + ' 元，剩 ' + x.balance + ' 元';
  });
  pushToGroup(msg);
}

function setupAutoDeductTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'loanAutoDeductRun') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('loanAutoDeductRun').timeBased().onMonthDay(10).atHour(8).create();
}
