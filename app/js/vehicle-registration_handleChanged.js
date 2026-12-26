/**
 * Vehicle registration photo selection and upload handler
 * Provides local-first instant preview and compresses image to lightweight base64 before syncing to C++ SCXML.
 */
function processAndUploadImage(file, position, previewElementId, uploadAreaId) {
  if (!file) {
    console.warn("[VehiclePhoto] file is null or undefined, skipping pos:", position);
    return;
  }

  try {
    var reader = new FileReader();

    reader.onerror = function (err) {
      console.error("[VehiclePhoto] FileReader error:", err);
    };

    reader.onload = function (e) {
      try {
        var base64Raw = e.target.result;
        var img = new Image();

        img.onerror = function (imgErr) {
          console.error("[VehiclePhoto] Image decode error:", imgErr);
        };

        img.onload = function () {
          try {
            // Optimize size to match preview dimensions (max-height: 150px)
            // Keeps base64 payload ultra-lightweight (~3KB-5KB) and prevents buffer stall
            var MAX_SIZE = 360;
            var width = img.width;
            var height = img.height;

            if (width > MAX_SIZE || height > MAX_SIZE) {
              if (width > height) {
                height = Math.round(height * (MAX_SIZE / width));
                width = MAX_SIZE;
              } else {
                width = Math.round(width * (MAX_SIZE / height));
                height = MAX_SIZE;
              }
            }

            var canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            var ctx = canvas.getContext("2d");
            if (!ctx) {
              console.error("[VehiclePhoto] Failed to obtain 2D canvas context");
              return;
            }
            ctx.drawImage(img, 0, 0, width, height);

            var compressedDataUrl = canvas.toDataURL("image/jpeg", 0.55);

            // Immediate local DOM preview (Local-first UI Feedback)
            var previewEl = document.getElementById(previewElementId);
            var uploadAreaEl = document.getElementById(uploadAreaId);

            if (previewEl) {
              previewEl.src = compressedDataUrl;
              previewEl.style.display = "block";
              previewEl.style.height = "85px";
              previewEl.style.maxHeight = "85px";
              previewEl.style.width = "100%";
              previewEl.style.objectFit = "contain";
              previewEl.removeAttribute("hidden");
            }
            if (uploadAreaEl) {
              uploadAreaEl.style.display = "none";
            }

            // If both photos are now populated, hide the warning message
            var otherPreviewId = position === "front" ? "rear_preview" : "front_preview";
            var otherPreview = document.getElementById(otherPreviewId);
            if (otherPreview && otherPreview.src && otherPreview.src.indexOf("data:image") === 0) {
              var reqMsg = document.getElementById("photo_required_msg");
              if (reqMsg) {
                reqMsg.style.display = "none";
              }
            }
          } catch (innerErr) {
            console.error("[VehiclePhoto] Error inside img.onload:", innerErr);
          }
        };

        img.src = base64Raw;
      } catch (readerProcessErr) {
        console.error("[VehiclePhoto] Error processing FileReader result:", readerProcessErr);
      }
    };

    reader.readAsDataURL(file);
  } catch (outerErr) {
    console.error("[VehiclePhoto] Error reading file via FileReader:", outerErr);
  }
}

var Section_handleChanged = function (arr) {
  var item = arr ? arr[0] : null;
  var nativeEvent = arr ? arr[1] : null;

  if (!item) {
    console.warn("[VehiclePhoto] item is missing in handleChanged");
    return;
  }

  switch (item.id) {
    case "front_input_field": {
      var allvalues = {};
      var owner = this;
      while (owner) {
        if (
          owner.elem &&
          Array.isArray(owner.elem.items) &&
          owner.elem.items.some(function (it) { return it && it.id === "license_plate"; })
        ) {
          break;
        }
        owner = owner.$parent;
      }
      if (!owner) owner = this;
      if (owner && typeof CellUI !== "undefined" && CellUI.collectAllValues) {
        CellUI.collectAllValues(owner, allvalues, { license_plate: "license_plate" });
      }
      // Normalize license plate letters to uppercase (product convention)
      if (allvalues.license_plate) {
        allvalues.license_plate = String(allvalues.license_plate).toUpperCase();
      }

      if (window.WsClient && typeof window.WsClient.PacketOut === "function") {
        if (allvalues.license_plate) {
          window.WsClient.PacketOut("Generic.Client.Clicked", { id: "sync_license_plate", content: JSON.stringify(allvalues) });
        } else {
          window.WsClient.PacketOut("Generic.Client.Clicked", { id: "sync_license_plate", content: "" });
        }
      }

      var files = (nativeEvent && nativeEvent.target && nativeEvent.target.files) ? nativeEvent.target.files : null;
      if (!files || files.length === 0) {
        var inputEl = document.getElementById("front_input_field");
        if (inputEl && inputEl.files && inputEl.files.length > 0) {
          files = inputEl.files;
        }
      }

      var file = (files && files.length > 0) ? files[0] : null;
      processAndUploadImage(file, "front", "front_preview", "front_upload_area");
      break;
    }
    case "rear_input_field": {
      var allvalues = {};
      var owner = this;
      while (owner) {
        if (
          owner.elem &&
          Array.isArray(owner.elem.items) &&
          owner.elem.items.some(function (it) { return it && it.id === "license_plate"; })
        ) {
          break;
        }
        owner = owner.$parent;
      }
      if (!owner) owner = this;
      if (owner && typeof CellUI !== "undefined" && CellUI.collectAllValues) {
        CellUI.collectAllValues(owner, allvalues, { license_plate: "license_plate" });
      }
      // Normalize license plate letters to uppercase (product convention)
      if (allvalues.license_plate) {
        allvalues.license_plate = String(allvalues.license_plate).toUpperCase();
      }

      if (window.WsClient && typeof window.WsClient.PacketOut === "function") {
        if (allvalues.license_plate) {
          window.WsClient.PacketOut("Generic.Client.Clicked", { id: "sync_license_plate", content: JSON.stringify(allvalues) });
        } else {
          window.WsClient.PacketOut("Generic.Client.Clicked", { id: "sync_license_plate", content: "" });
        }
      }

      var files = (nativeEvent && nativeEvent.target && nativeEvent.target.files) ? nativeEvent.target.files : null;
      if (!files || files.length === 0) {
        var inputEl = document.getElementById("rear_input_field");
        if (inputEl && inputEl.files && inputEl.files.length > 0) {
          files = inputEl.files;
        }
      }

      var file = (files && files.length > 0) ? files[0] : null;
      processAndUploadImage(file, "rear", "rear_preview", "rear_upload_area");
      break;
    }
    default: {
      break;
    }
  }
};

var Section_handleChanged = Section_handleChanged.bind(this);
Section_handleChanged(item);
