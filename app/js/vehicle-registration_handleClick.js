var Section_handleClick = function (item) {
  switch (item.id) {
    case "front_upload_area":
    case "front_preview": {
      this.$refs.front_input_field[0].click();
      break;
    }
    case "rear_upload_area":
    case "rear_preview": {
      this.$refs.rear_input_field[0].click();
      break;
    }
    case "submit_vehicle_registration_button": {
      var frontPreview = document.getElementById("front_preview");
      var rearPreview = document.getElementById("rear_preview");
      var hasFront = frontPreview && frontPreview.src && frontPreview.src.indexOf("data:image") === 0;
      var hasRear = rearPreview && rearPreview.src && rearPreview.src.indexOf("data:image") === 0;
      var reqMsg = document.getElementById("photo_required_msg");

      // First line of defense: check if both photos are present on the preview elements
      if (!hasFront || !hasRear) {
        if (reqMsg) {
          reqMsg.style.display = "block";
          reqMsg.removeAttribute("hidden");
        }
        return;
      }

      if (reqMsg) {
        reqMsg.style.display = "none";
      }

      var allValues = {};
      let owner = this;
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
      CellUI.collectAllValues(owner, allValues, { license_plate: "license_plate" });

      // Normalize license plate letters to uppercase (product convention)
      if (allValues.license_plate) {
        allValues.license_plate = String(allValues.license_plate).toUpperCase();
      }

      // Send the rendered lightweight preview images (~3-5KB each) to C++
      allValues.front_photo = frontPreview.src;
      allValues.rear_photo = rearPreview.src;

      window.WsClient.PacketOut("Generic.Client.Clicked", { id: item.id, content: JSON.stringify(allValues) });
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
