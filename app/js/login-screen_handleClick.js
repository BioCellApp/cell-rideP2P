var Section_handleClick = function (item) {
  // Reads a hidden relay node's text; ignores empty or unevaluated "::" placeholders.
  var promoReadHidden = function (id) {
    var el = document.getElementById(id);
    if (!el) return "";
    var text = (el.textContent || "").trim();
    if (!text || text.indexOf("::") >= 0) return "";
    return text;
  };

  var promoIsUsableUrl = function (url) {
    return !!url && url.indexOf("::") < 0 && (url.indexOf("http://") === 0 || url.indexOf("https://") === 0);
  };

  var promoNormalizeLang = function (raw) {
    if (raw === "zh-TW" || raw === "zh-Hant") return "zh-TW";
    if (raw === "zh-CN" || raw === "zh-Hans") return "zh-CN";
    return "en-US";
  };

  var promoCloseOverlay = function () {
    var overlay = document.getElementById("promo_video_overlay");
    if (!overlay) return;
    var video = document.getElementById("promo_video_player");
    if (video) {
      try { video.pause(); } catch (e) { /* ignore */ }
      try { video.removeAttribute("src"); } catch (e) { /* ignore */ }
      try { video.load(); } catch (e) { /* ignore */ }
    }
    if (overlay._promoKeydownHandler) {
      document.removeEventListener("keydown", overlay._promoKeydownHandler);
      overlay._promoKeydownHandler = null;
    }
    overlay.remove();
  };

  var promoOpenVideo = function () {
    // Remove any previous instance before opening a new one.
    promoCloseOverlay();

    var lang = promoNormalizeLang(promoReadHidden("promo_video_lang"));
    var otaUrl = promoReadHidden("promo_video_ota_url");
    var fallbackUrl = promoReadHidden("promo_video_fallback_url");
    var titleText = promoReadHidden("promo_video_title_text");
    var loadingText = promoReadHidden("promo_video_loading_text");
    var errorText = promoReadHidden("promo_video_err_text");

    if (!promoIsUsableUrl(fallbackUrl)) fallbackUrl = "";
    var primaryUrl = "";
    if (promoIsUsableUrl(otaUrl)) {
      var cdnBase = otaUrl.replace(/\/[^/?#]+([?#].*)?$/, "");
      if (cdnBase && cdnBase !== otaUrl) {
        primaryUrl = cdnBase + "/promo/ridep2p_promo_" + lang + "_720p.mp4";
      }
    }
    if (!primaryUrl) primaryUrl = fallbackUrl;

    var overlay = document.createElement("div");
    overlay.id = "promo_video_overlay";
    overlay.style.cssText = "position: fixed; inset: 0; z-index: 12000; background: rgba(10, 10, 10, 0.88); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 16px; box-sizing: border-box;";

    var header = document.createElement("div");
    header.style.cssText = "width: 92vw; max-width: 720px; display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;";

    var title = document.createElement("div");
    title.style.cssText = "color: rgba(255,255,255,0.92); font-size: 1.05rem; font-weight: 600;";
    title.textContent = titleText;

    var closeBtn = document.createElement("button");
    closeBtn.id = "promo_video_close_btn";
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Close");
    closeBtn.textContent = "✕";
    closeBtn.style.cssText = "width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.35); background: rgba(255,255,255,0.08); color: #fff; font-size: 1.1rem; cursor: pointer; flex: 0 0 auto;";

    header.appendChild(title);
    header.appendChild(closeBtn);

    var loading = document.createElement("div");
    loading.id = "promo_video_loading";
    loading.style.cssText = "color: rgba(255,255,255,0.75); margin-bottom: 12px; text-align: center;";
    loading.textContent = loadingText;

    var errorBox = document.createElement("div");
    errorBox.id = "promo_video_error";
    errorBox.style.cssText = "display: none; color: #ff8a80; background: rgba(255,82,82,0.12); border: 1px solid rgba(255,82,82,0.45); border-radius: 12px; padding: 12px 16px; margin-bottom: 12px; text-align: center;";
    errorBox.textContent = errorText;

    var video = document.createElement("video");
    video.id = "promo_video_player";
    video.controls = true;
    video.autoplay = true;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "auto";
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    video.setAttribute("preload", "auto");
    video.style.cssText = "max-width: 92vw; max-height: 78vh; border-radius: 16px; background: #000;";

    var retriedWithFallback = false;
    video.addEventListener("error", function () {
      // Log media error details to aid device console debugging.
      var mediaErr = video.error
        ? ("code=" + video.error.code + (video.error.message ? " msg=" + video.error.message : ""))
        : "unknown";
      if (window.console && window.console.error) {
        window.console.error("[PromoVideo] load failed:", video.currentSrc || video.src, mediaErr);
      }
      if (!retriedWithFallback && fallbackUrl && fallbackUrl !== primaryUrl && promoIsUsableUrl(fallbackUrl)) {
        retriedWithFallback = true;
        video.src = fallbackUrl;
        try { video.load(); } catch (e) { /* ignore */ }
        var playPromise = video.play();
        if (playPromise && playPromise.catch) playPromise.catch(function () { /* ignore autoplay rejection */ });
        return;
      }
      loading.style.display = "none";
      errorBox.style.display = "block";
    });
    video.addEventListener("playing", function () { loading.style.display = "none"; });
    video.addEventListener("canplay", function () { loading.style.display = "none"; });

    overlay.appendChild(header);
    overlay.appendChild(loading);
    overlay.appendChild(errorBox);
    overlay.appendChild(video);
    document.body.appendChild(overlay);

    closeBtn.addEventListener("click", function () { promoCloseOverlay(); });
    overlay.addEventListener("click", function (event) {
      if (event.target === overlay) promoCloseOverlay();
    });
    var onKeydown = function (event) {
      if (event.key === "Escape") promoCloseOverlay();
    };
    overlay._promoKeydownHandler = onKeydown;
    document.addEventListener("keydown", onKeydown);

    if (primaryUrl) {
      video.src = primaryUrl;
      try { video.load(); } catch (e) { /* ignore */ }
      var autoplayPromise = video.play();
      if (autoplayPromise && autoplayPromise.catch) autoplayPromise.catch(function () { /* ignore autoplay rejection */ });
    } else {
      loading.style.display = "none";
      errorBox.style.display = "block";
    }
  };

  switch (item.id) {
    case "promo_video_button": {
      // Promo video is handled fully on the client; no SCXML event is sent.
      promoOpenVideo();
      break;
    }
    default: {
      let _ui_event = { id: item.id };
      window.WsClient.PacketOut("Generic.Client.Clicked", _ui_event);
      break;
    }
  }
};
var Section_handleClick = Section_handleClick.bind(this);
Section_handleClick(item);
