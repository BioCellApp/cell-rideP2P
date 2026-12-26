var Section_handleClick = function (item) {
  if (window.WsClient.proto_root_ === undefined) return;

  function getStep1Payload() {
    try {
      let p = this;
      while (p) {
        if (p.$refs && p.$refs.step_1_profile) break;
        p = p.$parent;
      }
      if (!p) return { name: "", phone: "" };
      let step1 = p.$refs.step_1_profile[0];
      if (!step1) return { name: "", phone: "" };
      let form = step1.$refs.profile_form ? step1.$refs.profile_form[0] : null;
      if (!form) return { name: "", phone: "" };
      let nameField = form.$refs.name_field ? form.$refs.name_field[0] : null;
      let phoneField = form.$refs.phone_field ? form.$refs.phone_field[0] : null;
      return {
        name: (nameField ? nameField.modelValue || "" : "").trim(),
        phone: (phoneField ? phoneField.modelValue || "" : "").trim()
      };
    } catch (e) {
      console.error("[getStep1Payload] failed:", String(e && e.message || e));
      return { name: "", phone: "" };
    }
  }

  switch (item.id) {
    case "submit_user_registration_button": {
      let d = getStep1Payload.call(this);
      window.WsClient.PacketOut("Generic.Client.Clicked", { id: item.id, content: JSON.stringify(d) });
      break;
    }
    case "voice_record_btn": {
      console.log("[voice_record_btn] clicked, engine=", window.VoiceprintEngine ? "exists" : "MISSING");
      // Advance to step 2 once 3 voice samples are completed
      let hintEl = document.getElementById('voice_samples_hint');
      if (hintEl && hintEl.style.display === 'none') {
        let d = getStep1Payload.call(this);
        window.WsClient.PacketOut("Generic.Client.Clicked", { id: "voice_record_done", content: JSON.stringify(d) });
        break;
      }
      if (window.VoiceprintEngine) {
        console.log("[voice_record_btn] permission, then countdown, then record");
        // Early permission: system dialog shows before the 3s countdown,
        // so it never covers the digits or eats the 4s recording window.
        // Digits stay hidden through the 3s countdown, and the mic only opens
        // afterwards, so a prerecorded sample cannot read them before the tap.
        window.VoiceprintEngine.ensureMicPermission()
          .then(function () {
            // Notify SCXML state machine without issuing full-screen ShowUI
            window.WsClient.PacketOut("Generic.Client.Clicked", { id: "voice_record_start" });
            setTimeout(function () {
              window.VoiceprintEngine.extractVoiceprintFeature()
                .catch(function (err) {
                  console.error("[VoiceprintEngine] Recording failed or silent:", err);
                  var msg = String((err && err.message) || err || "").toLowerCase();
                  var denied = msg.indexOf("permission") !== -1 || msg.indexOf("denied") !== -1 || msg.indexOf("not granted") !== -1;
                  window.WsClient.PacketOut("Generic.Client.Clicked", { id: "voice_record_result", content: denied ? "false_denied" : "false_silence" });
                });
            }, 3000);
          })
          .catch(function (err) {
            console.error("[VoiceprintEngine] Mic permission denied:", err);
            window.WsClient.PacketOut("Generic.Client.Clicked", { id: "voice_record_result", content: "false_denied" });
          });
      } else {
        window.WsClient.PacketOut("Generic.Client.Clicked", { id: "voice_record_result", content: "false_denied" });
      }
      break;
    }
    case "voice_cancel_btn":
    case "btn_back_step3": {
      let d = getStep1Payload.call(this);
      let content = JSON.stringify(d);
      window.WsClient.PacketOut("Generic.Client.Clicked", { id: item.id, content: content });
      break;
    }
    case "btn_next_step1": {
      let d = getStep1Payload.call(this);
      let content = JSON.stringify(d);
      let nameEmpty = d.name === "";
      let phoneEmpty = d.phone === "";
      let phoneInvalid = !phoneEmpty && !/^\+?[\d\s\-()]{7,20}$/.test(d.phone);
      if (nameEmpty && phoneEmpty) {
        window.WsClient.PacketOut("Generic.Client.Clicked", { id: "btn_next_step1_both_empty", content: content });
      } else if (nameEmpty) {
        window.WsClient.PacketOut("Generic.Client.Clicked", { id: "btn_next_step1_name_empty", content: content });
      } else if (phoneEmpty) {
        window.WsClient.PacketOut("Generic.Client.Clicked", { id: "btn_next_step1_phone_empty", content: content });
      } else if (phoneInvalid) {
        window.WsClient.PacketOut("Generic.Client.Clicked", { id: "btn_next_step1_phone_invalid", content: content });
      } else {
        window.WsClient.PacketOut("Generic.Client.Clicked", { id: "btn_next_step1", content: content });
      }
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