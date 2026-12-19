// Relé HTTP mínimo (Opción B de respaldo) en Google Apps Script sin Google Sheets.
// Configurar RELAY_SECRET en: Configuración del proyecto -> Propiedades de la secuencia de comandos.

var BINANCE_P2P_URL = 'https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search';

function timingSafeEquals(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  var diff = 0;
  for (var i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse({ ok: true, service: 'wcambios-binance-relay-apps-script' });
}

function doPost(e) {
  try {
    var expectedSecret = PropertiesService.getScriptProperties().getProperty('RELAY_SECRET') || '';
    if (!expectedSecret) {
      return jsonResponse({ status: 500, body: JSON.stringify({ error: 'Relay secret not configured' }) });
    }

    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var req = JSON.parse(raw);
    if (!req || !timingSafeEquals(String(req.secret || ''), expectedSecret)) {
      return jsonResponse({ status: 401, body: JSON.stringify({ error: 'Unauthorized' }) });
    }

    if (!req.payload || typeof req.payload !== 'object') {
      return jsonResponse({ status: 400, body: JSON.stringify({ error: 'Missing payload object' }) });
    }

    var res = UrlFetchApp.fetch(BINANCE_P2P_URL, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(req.payload),
      muteHttpExceptions: true,
    });

    return jsonResponse({
      status: res.getResponseCode(),
      body: res.getContentText(),
    });
  } catch (err) {
    return jsonResponse({
      status: 500,
      body: JSON.stringify({ error: err && err.message ? err.message : String(err) }),
    });
  }
}
