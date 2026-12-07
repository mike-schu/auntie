// Android WebView offers Widevine only at SW_SECURE_CRYPTO robustness and rejects requests
// that ask for more. If a site's request is rejected, ask again with the robustness lowered to
// what WebView supports; the licence server still decides what it will serve.
(function () {
  if (!navigator.requestMediaKeySystemAccess || window.__auntieDrm) { return; }
  window.__auntieDrm = true;
  var original = navigator.requestMediaKeySystemAccess.bind(navigator);
  var lowered = { HW_SECURE_ALL: 1, HW_SECURE_DECODE: 1, HW_SECURE_CRYPTO: 1, SW_SECURE_DECODE: 1 };

  function lower(configs) {
    return configs.map(function (config) {
      var copy = Object.assign({}, config);
      ['videoCapabilities', 'audioCapabilities'].forEach(function (key) {
        if (copy[key]) {
          copy[key] = copy[key].map(function (cap) {
            var c = Object.assign({}, cap);
            if (lowered[c.robustness]) { c.robustness = 'SW_SECURE_CRYPTO'; }
            return c;
          });
        }
      });
      return copy;
    });
  }

  navigator.requestMediaKeySystemAccess = function (keySystem, configs) {
    return original(keySystem, configs).catch(function (err) {
      if (keySystem.indexOf('widevine') === -1) { throw err; }
      return original(keySystem, lower(configs));
    });
  };
})();
