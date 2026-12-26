var Card_handleClick = function (item) {
  if (window.WsClient.proto_root_ === undefined) {
    window.console.log("protobuf is not ready");
    return;
  }

  // Stop the camera whenever the scan times out or the user leaves via any button.
  function stopScanWatch() {
    if (window.QrScanner) window.QrScanner.stop();
    if (Card_handleClick._scanWatchdog) {
      clearTimeout(Card_handleClick._scanWatchdog);
      Card_handleClick._scanWatchdog = null;
    }
  }

  function watchScanView() {
    if (Card_handleClick._scanWatchdog) {
      clearTimeout(Card_handleClick._scanWatchdog);
      Card_handleClick._scanWatchdog = null;
    }
    // Safety watchdog: stop camera after 30s if decode never completes
    Card_handleClick._scanWatchdog = setTimeout(stopScanWatch, 30000);
  }

  switch (item.id) {
    case "btn_start_scan": {
      // Real camera scan: open rear camera, stream 1fps JPEG frames to
      // Ride.Internal.BarcodeDecodeRequest until the view hides or 30s.
      if (window.QrScanner) {
        window.QrScanner.start('qr_scanner_view')
          .then(function () {
            watchScanView();
            window.WsClient.PacketOut("Generic.Client.Clicked", { id: item.id });
          })
          .catch(function (err) {
            window.console.error("[QrScanner] Camera failed:", err);
            window.WsClient.PacketOut("Generic.Client.Clicked", { id: "btn_scan_failed" });
          });
      } else {
        window.WsClient.PacketOut("Generic.Client.Clicked", { id: item.id });
      }
      break;
    }
    case "btn_start_voice": {
      // Let the state machine show recording feedback before native capture starts.
      if (window.WsClient && window.WsClient.PacketOut) {
        window.WsClient.PacketOut("Generic.Client.Clicked", { id: item.id });
      }
      // Record the plate reading and hand it to the kernel for VAD + voiceprint
      // match against the locally stored identity template.
      if (window.VoiceprintEngine) {
        window.VoiceprintEngine.captureForBoarding().catch(function (err) {
          window.console.error("[VoiceprintEngine] Boarding capture failed:", err);
          window.WsClient.PacketOut("Generic.Client.Clicked", { id: "btn_voice_capture_failed" });
        });
      } else {
        window.WsClient.PacketOut("Generic.Client.Clicked", { id: "btn_voice_capture_failed" });
      }
      break;
    }
    default: {
      stopScanWatch();
      var _ui_event = { id: item.id };
      window.WsClient.PacketOut("Generic.Client.Clicked", _ui_event);
      break;
    }
  }
};
Card_handleClick = Card_handleClick.bind(this);
Card_handleClick(item);
