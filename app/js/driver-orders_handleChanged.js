(function installDriverFormSync() {
  if (window.__driverFormSyncReady) return;
  window.__driverFormSyncReady = true;
  window.__driverFormValues = window.__driverFormValues || {};

  var inputOf = function (wrapper) {
    if (!wrapper) return null;
    if (wrapper.tagName === 'INPUT' || wrapper.tagName === 'TEXTAREA') return wrapper;
    return wrapper.querySelector('input,textarea');
  };

  var cardOf = function (el) {
    return el && el.closest ? el.closest('[id^="order_"]') : null;
  };

  var readRequestId = function (card) {
    if (!card) return '';
    var holder = card.querySelector('[id="quote_request_id_input"]');
    var input = inputOf(holder);
    return input ? (input.value || '') : (holder ? (holder.textContent || '') : '');
  };

  var valuesFor = function (requestId) {
    if (!window.__driverFormValues[requestId]) window.__driverFormValues[requestId] = {};
    return window.__driverFormValues[requestId];
  };

  window.__captureDriverValue = function (el, field) {
    if (!el) return;
    var requestId = readRequestId(cardOf(el));
    var input = inputOf(el);
    if (!requestId || !input) return;
    valuesFor(requestId)[field] = input.value;
  };

  var restoring = false;
  window.__restoreDriverValues = function () {
    if (restoring) return;
    restoring = true;
    window.__driverFormRestoring = true;
    try {
      var fields = [
        { id: 'negotiated_price_input', key: 'negotiatedPrice' },
        { id: 'quote_remark_input', key: 'remark' }
      ];
      for (var f = 0; f < fields.length; f++) {
        var field = fields[f];
        var wrappers = document.querySelectorAll('[id="' + field.id + '"]');
        for (var i = 0; i < wrappers.length; i++) {
          var wrapper = wrappers[i];
          var requestId = readRequestId(cardOf(wrapper));
          var saved = requestId && window.__driverFormValues[requestId];
          if (!saved || !Object.prototype.hasOwnProperty.call(saved, field.key)) continue;
          var input = inputOf(wrapper);
          if (!input || input.value === saved[field.key]) continue;
          var proto = input.tagName === 'TEXTAREA'
            ? window.HTMLTextAreaElement.prototype
            : window.HTMLInputElement.prototype;
          var setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
          setter.call(input, saved[field.key]);
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
    } finally {
      restoring = false;
      window.__driverFormRestoring = false;
    }
  };

  var observer = new MutationObserver(function () {
    window.__restoreDriverValues();
  });
  observer.observe(document.body || document.documentElement, { childList: true, subtree: true });
})();

var Section_handleChanged = function (arr) {
  if (window.__driverFormRestoring) return;
  var item = arr && arr[0];
  if (!item || (item.id !== 'negotiated_price_input' && item.id !== 'quote_remark_input')) return;

  var nativeEvent = arr && arr[1];
  var el = (nativeEvent && nativeEvent.target) || document.getElementById(item.id);
  var field = item.id === 'negotiated_price_input' ? 'negotiatedPrice' : 'remark';
  window.__captureDriverValue(el, field);
  window.__restoreDriverValues();

  if (field !== 'negotiatedPrice') return;

  var allValues = {};
  if (window.CellUI && typeof CellUI.collectAllValues === 'function') {
    CellUI.collectAllValues(this, allValues, {
      negotiated_price_input: 'negotiatedPrice',
      quote_request_id_input: 'request_id'
    });
  }
  if (!allValues.negotiatedPrice || !allValues.request_id) return;
  if (!window.WsClient || typeof window.WsClient.PacketOut !== 'function') return;

  window.WsClient.PacketOut('Generic.Client.Clicked', {
    id: 'sync_negotiated_price',
    content: JSON.stringify(allValues)
  });
};

var Section_handleChanged = Section_handleChanged.bind(this);
Section_handleChanged(item);
