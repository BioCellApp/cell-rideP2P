var Section_handleChanged = function (arr) {
  var item = arr ? arr[0] : null;
  if (!item) return;

  var SIM_IDS = ["about_sim_rides", "about_sim_scans", "about_sim_voices", "about_sim_guardians"];
  if (SIM_IDS.indexOf(item.id) < 0) return;
  var ID_TO_KEY = { about_sim_rides: "rides", about_sim_scans: "scans", about_sim_voices: "voices", about_sim_guardians: "guardians" };

  var BASE_SCORE = 60;
  var MAX_SCORE = 100;
  var MIN_SCORE = 0;

  var getMultiplier = function (score) {
    if (score >= 90) return 0.1;
    if (score >= 80) return 0.2;
    if (score >= 70) return 0.5;
    return 1.0;
  };

  var applyDelta = function (score, rawDelta) {
    var delta = rawDelta;
    if (rawDelta > 0) delta = rawDelta * getMultiplier(score);
    var next = score + delta;
    next = Math.min(MAX_SCORE, Math.max(MIN_SCORE, next));
    return Math.round(next * 100) / 100;
  };

  var self = this;
  var findNode = function (nodes, id) {
    if (!nodes || !nodes.length) return null;
    for (var n = 0; n < nodes.length; n++) {
      var node = nodes[n];
      if (!node) continue;
      if (node.id === id) return node;
      var found = findNode(node.items, id);
      if (found) return found;
    }
    return null;
  };
  var readSlider = function (id) {
    var node = findNode(self.elem && self.elem.items, id);
    var value = node ? Number(node.value) : NaN;
    return isNaN(value) ? 0 : value;
  };

  // Resolve localized tier labels via hidden probe nodes in the elem tree
  // (their content is the Language.json string expanded by the engine).
  var readProbe = function (key) {
    var node = findNode(self.elem && self.elem.items, "i18n_tier_" + key);
    return node && node.content ? node.content : key.toUpperCase();
  };
  var TIER_TEXT = {
    GOLD: readProbe("gold"),
    SILVER: readProbe("silver"),
    BRONZE: readProbe("bronze"),
    RISK: readProbe("risk"),
  };
  // Bonus constants come from Global_Const via hidden probe nodes (single source of truth)
  var readConst = function (id) {
    var node = findNode(self.elem && self.elem.items, id);
    var value = node ? parseFloat(node.content) : NaN;
    return isNaN(value) ? 0.5 : value;
  };
  var QR_SCAN_BONUS = readConst("const_qr_scan_bonus");
  var VOICE_VERIFY_BONUS = readConst("const_voice_verify_bonus");
  var getTier = function (score) {
    if (score >= 90) return TIER_TEXT.GOLD;
    if (score >= 80) return TIER_TEXT.SILVER;
    if (score >= 60) return TIER_TEXT.BRONZE;
    return TIER_TEXT.RISK;
  };

  var sim = {
    rides: readSlider("about_sim_rides"),
    scans: readSlider("about_sim_scans"),
    voices: readSlider("about_sim_voices"),
    guardians: readSlider("about_sim_guardians"),
  };
  // The framework invokes handleChanged BEFORE v-model writes item.value, so the
  // changed slider's new value must come from the event payload, not the elem tree.
  var liveValue = Number(arr[1]);
  if (!isNaN(liveValue) && ID_TO_KEY[item.id]) sim[ID_TO_KEY[item.id]] = liveValue;

  // Hard limit: scans and voices values may not exceed rides. Slider max stays
  // at 100 (visual bar unchanged); the value is clamped to rides on change.
  // Section.vue calls handleChanged before v-model writes item.value, so a direct
  // assignment is overwritten. Defer the value fix to the next tick.
  var ridesVal = sim.rides;
  var alignSlider = function (id) {
    var slider = findNode(self.elem && self.elem.items, id);
    if (!slider) return;
    // VSlider owns the thumb position via the max prop (kept at 100). Only the
    // stored value / readout / projection are clamped here.
    slider.max = 100;
    if (Number(slider.value) > ridesVal) slider.value = ridesVal;
  };
  alignSlider("about_sim_scans");
  alignSlider("about_sim_voices");

  if (sim.scans > ridesVal) sim.scans = ridesVal;
  if (sim.voices > ridesVal) sim.voices = ridesVal;

  // Keep the projection bounded as well in case a layout bypasses handleChanged.
  var effScans = Math.min(sim.scans, sim.rides);
  var effVoices = Math.min(sim.voices, sim.rides);

  var score = BASE_SCORE;
  for (var i = 0; i < sim.rides; i++) {
    score = applyDelta(score, 1.0);
    if (i < effScans) score = applyDelta(score, QR_SCAN_BONUS);
    if (i < effVoices) score = applyDelta(score, VOICE_VERIFY_BONUS);
    if ((i + 1) % 10 === 0) score = Math.min(MAX_SCORE, score + 5.0);
  }
  for (var g = 0; g < sim.guardians; g++) {
    score = applyDelta(score, 0.5);
  }
  score = Math.round(score * 100) / 100;

  // Live update with NO network roundtrip: mutate the result item objects in place.
  // They are deeply reactive (layoutData -> items), so translateContent re-evaluates
  // and Vue patches the two divs automatically.
  var writeToNode = function (id, text) {
    var node = findNode(self.elem && self.elem.items, id);
    if (node) node.content = String(text);
  };
  // At the rides limit, keep the number right-aligned and append (MAX) inline.
  var formatCount = function (value) {
    return value > 0 && value >= ridesVal ? value + " (MAX)" : String(value);
  };
  writeToNode("about_sim_rides_value", sim.rides);
  writeToNode("about_sim_scans_value", formatCount(sim.scans));
  writeToNode("about_sim_voices_value", formatCount(sim.voices));
  writeToNode("about_sim_guardians_value", sim.guardians);

  var scoreNode = findNode(self.elem && self.elem.items, "about_sim_result_score");
  var tierNode = findNode(self.elem && self.elem.items, "about_sim_result_tier");
  if (scoreNode) scoreNode.content = String(Math.round(score));
  if (tierNode) tierNode.content = getTier(score);

  // Commit once per pointer release (v-slider emits 'end' on mouseup/touchend only).
  // Keyboard has no end event; its live preview still works above.
  var isFinal = !!(arr && arr[2] === "end");
  if (isFinal && window.WsClient && typeof window.WsClient.PacketOut === "function") {
    var payload = {
      rides: sim.rides,
      scans: sim.scans,
      voices: sim.voices,
      guardians: sim.guardians,
      resultText: String(Math.round(score)),
      tierText: getTier(score),
    };
    window.WsClient.PacketOut("Generic.Client.Clicked", { id: "about_sim_sync", content: JSON.stringify(payload) });
  }
};

Section_handleChanged = Section_handleChanged.bind(this);
Section_handleChanged(item);
