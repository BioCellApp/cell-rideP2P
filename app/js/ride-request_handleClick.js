var Section_handleClick = function (item) {
  if (window.WsClient.proto_root_ === undefined) {
    window.console.log("protobuf is not ready");
    return;
  }

  var getDirectRefValue = function (refName) {
    var refItem = this.$refs[refName];
    if (!refItem) return "";
    var comp = Array.isArray(refItem) ? refItem[0] : refItem;
    if (!comp) return "";
    if (comp.$attrs && comp.$attrs.elem) return comp.$attrs.elem.value || "";
    if (comp.elem) return comp.elem.value || "";
    return comp.value || comp.modelValue || "";
  };

  var dumpRef = function (refName) {
    var refItem = this.$refs[refName];
    if (!refItem) return "[REF " + refName + "] MISSING";
    var comp = Array.isArray(refItem) ? refItem[0] : refItem;
    if (!comp) return "[REF " + refName + "] empty-list";
    var el = (comp.$attrs && comp.$attrs.elem) || comp.elem || null;
    return "[REF " + refName + "] el=" + (el ? el.tagName : "NONE") + " el.value=" + JSON.stringify(el && el.value) +
      " comp.value=" + JSON.stringify(comp.value) + " modelValue=" + JSON.stringify(comp.modelValue);
  };

  var parseCoordString = function (address) {
    if (typeof address !== "string") return null;
    var parts = address.split(",");
    if (parts.length !== 2) return null;
    var lat = parseFloat(parts[0]);
    var lng = parseFloat(parts[1]);
    if (isNaN(lat) || isNaN(lng)) return null;
    return { latitude: lat, longitude: lng };
  };

  var isRemoteGeocode = function (address) {
    var trimmed = (address || "").trim();
    if (!trimmed) return false;
    if (parseCoordString(trimmed)) return false;
    window._geocodeCache = window._geocodeCache || {};
    return !window._geocodeCache[trimmed];
  };

  var geocode = function (address) {
    var trimmed = (address || "").trim();
    if (!trimmed) return Promise.resolve(null);
    var direct = parseCoordString(trimmed);
    if (direct) return Promise.resolve(direct);
    window._geocodeCache = window._geocodeCache || {};
    if (window._geocodeCache[trimmed]) {
      return Promise.resolve(window._geocodeCache[trimmed]);
    }
    return Promise.race([
      fetch("https://nominatim.openstreetmap.org/search?format=json&q=" + encodeURIComponent(trimmed))
        .then(function (r) { return r.json(); })
        .then(function (results) {
          if (results && results.length > 0) {
            var pt = { latitude: parseFloat(results[0].lat), longitude: parseFloat(results[0].lon) };
            if (isFinite(pt.latitude) && isFinite(pt.longitude)) {
              window._geocodeCache[trimmed] = pt;
              return pt;
            }
          }
          return null;
        }),
      new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 4000); })
    ]);
  };

  var resolvePair = function (pickupAddr, dropoffAddr) {
    // Run sequentially when both require remote Nominatim lookups to respect 1 req/s limit.
    if (isRemoteGeocode(pickupAddr) && isRemoteGeocode(dropoffAddr)) {
      return geocode(pickupAddr).then(function (fromPt) {
        return geocode(dropoffAddr).then(function (toPt) {
          return [fromPt, toPt];
        });
      });
    }
    return Promise.all([geocode(pickupAddr), geocode(dropoffAddr)]);
  };

  var isCurrentGpsLabel = function (address) {
    var normalized = (address || "").trim().replace(/\s+/g, "").toLowerCase();
    return normalized === "\u7576\u524dgps\u4f4d\u7f6e" ||
      normalized === "\u5f53\u524dgps\u4f4d\u7f6e" ||
      normalized === "currentgpslocation";
  };

  var emitInvalidAddress = function (reason, pickupAddr, dropoffAddr, remarkStr) {
    window.console.log("[DBG_RIDE_REQ] calculate_price_btn blocked: reason=" + reason);
    window.WsClient.PacketOut("Generic.Client.Clicked", {
      id: "calculate_price_invalid_address",
      content: JSON.stringify({
        reason: reason,
        pickup: pickupAddr || "",
        dropoff: dropoffAddr || "",
        remark: remarkStr || ""
      })
    });
  };

  var sendPacket = function (protoType, msg) {
    window.WsClient.PacketOut(protoType, msg);
  };

  switch (item.id) {
    case "calculate_price_btn": {
      var pickupAddr = getDirectRefValue.call(this, "pickup_input");
      var dropoffAddr = getDirectRefValue.call(this, "dropoff_input");
      var remarkStr = getDirectRefValue.call(this, "ride_remark_input");
      window.console.log("-> CLICK CALC: pickup=" + JSON.stringify(pickupAddr) + ", drop=" + JSON.stringify(dropoffAddr) + ", remark=" + JSON.stringify(remarkStr));
      window.console.log(dumpRef.call(this, "pickup_input"));
      window.console.log(dumpRef.call(this, "dropoff_input"));
      window.console.log(dumpRef.call(this, "ride_remark_input"));
      window.WsClient._lastPickup = pickupAddr;
      window.WsClient._lastDropoff = dropoffAddr;
      window.WsClient._lastRemark = remarkStr;
      var pickupTrimmed = (pickupAddr || "").trim();
      var dropoffTrimmed = (dropoffAddr || "").trim();
      if (!pickupTrimmed) {
        emitInvalidAddress("pickup_required", pickupAddr, dropoffAddr, remarkStr);
        break;
      }
      if (!dropoffTrimmed) {
        emitInvalidAddress("dropoff_required", pickupAddr, dropoffAddr, remarkStr);
        break;
      }
      var useCurrentGps = isCurrentGpsLabel(pickupTrimmed);
      if (useCurrentGps) {
        geocode(dropoffAddr).then(function (toCoords) {
          window.console.log("[DBG_RIDE_REQ] calculate_price_btn current_gps dropoff resolved=" + JSON.stringify(toCoords));
          if (!toCoords) {
            emitInvalidAddress("geocode_failed", pickupAddr, dropoffAddr, remarkStr);
            return;
          }
          window.WsClient.PacketOut("Generic.Client.Clicked", {
            id: "calculate_price_with_gps",
            content: JSON.stringify({
              pickup: pickupAddr,
              dropoff: dropoffAddr,
              remark: remarkStr,
              to_lat: toCoords.latitude,
              to_lng: toCoords.longitude
            })
          });
        }).catch(function (err) {
          window.console.log("[DBG_RIDE_REQ] calculate_price_btn geocode failed: " + err);
          emitInvalidAddress("geocode_failed", pickupAddr, dropoffAddr, remarkStr);
        });
      } else {
        resolvePair(pickupAddr, dropoffAddr).then(function (coords) {
          var fromCoords = coords[0];
          var toCoords = coords[1];
          window.console.log("[DBG_RIDE_REQ] calculate_price_btn resolved: fromCoords=" + JSON.stringify(fromCoords) +
            " toCoords=" + JSON.stringify(toCoords));
          if (!fromCoords || !toCoords) {
            emitInvalidAddress("geocode_failed", pickupAddr, dropoffAddr, remarkStr);
            return;
          }
          // distance is computed by SCXML from coords; frontend only resolves addresses.
          var msg = {
            from_address: pickupAddr,
            from_coords: fromCoords,
            to_coords: toCoords
          };
          window.console.log("[DBG_RIDE_REQ] sendPacket Ride.Internal.RideQuery msg=" + JSON.stringify(msg));
          sendPacket("Ride.Internal.RideQuery", msg);
        }).catch(function (err) {
          window.console.log("[DBG_RIDE_REQ] calculate_price_btn geocode failed: " + err);
          emitInvalidAddress("geocode_failed", pickupAddr, dropoffAddr, remarkStr);
        });
      }
      break;
    }
    case "publish_request_btn": {
      var pickupAddr = window.WsClient._lastPickup || getDirectRefValue.call(this, "pickup_input");
      var dropoffAddr = window.WsClient._lastDropoff || getDirectRefValue.call(this, "dropoff_input");
      var remarkStr = window.WsClient._lastRemark || getDirectRefValue.call(this, "ride_remark_input");
      window.console.log("-> CLICK PUBLISH: cachedRemark=" + JSON.stringify(window.WsClient._lastRemark) + ", resolvedRemark=" + JSON.stringify(remarkStr));
      window.console.log(dumpRef.call(this, "ride_remark_input"));
      var pickupTrimmed = (pickupAddr || "").trim();
      var dropoffTrimmed = (dropoffAddr || "").trim();
      if (!pickupTrimmed || !dropoffTrimmed) {
        window.console.log("[DBG_RIDE_REQ] publish_request_btn blocked: empty pickup or dropoff");
        break;
      }
      var useCurrentGps = isCurrentGpsLabel(pickupTrimmed);
      if (useCurrentGps) {
        geocode(dropoffAddr).then(function (toCoords) {
          window.console.log("[DBG_RIDE_REQ] publish_request_btn current_gps dropoff resolved=" + JSON.stringify(toCoords));
          if (!toCoords) {
            window.console.log("[DBG_RIDE_REQ] publish_request_btn blocked: dropoff geocode failed");
            return;
          }
          window.WsClient.PacketOut("Generic.Client.Clicked", {
            id: "publish_request_with_gps",
            content: JSON.stringify({
              request_id: "REQ_" + Date.now().toString(),
              pickup: pickupAddr,
              dropoff: dropoffAddr,
              remark: remarkStr,
              to_lat: toCoords.latitude,
              to_lng: toCoords.longitude
            })
          });
        }).catch(function (err) {
          window.console.log("[DBG_RIDE_REQ] publish_request_btn geocode failed: " + err);
        });
      } else {
        resolvePair(pickupAddr, dropoffAddr).then(function (coords) {
          var fromCoords = coords[0];
          var toCoords = coords[1];
          window.console.log("[DBG_RIDE_REQ] publish_request_btn resolved: fromCoords=" + JSON.stringify(fromCoords) +
            " toCoords=" + JSON.stringify(toCoords));
          if (!fromCoords || !toCoords) {
            window.console.log("[DBG_RIDE_REQ] publish_request_btn blocked: missing from_coords or to_coords");
            return;
          }
          var msg = {
            request_id: "REQ_" + Date.now().toString(),
            from_address: pickupAddr,
            to_address: dropoffAddr,
            remark: remarkStr,
            from_coords: fromCoords,
            to_coords: toCoords
          };
          window.console.log("[DBG_RIDE_REQ] sendPacket Ride.Internal.RideRequest msg=" + JSON.stringify(msg));
          sendPacket("Ride.Internal.RideRequest", msg);
        }).catch(function (err) {
          window.console.log("[DBG_RIDE_REQ] publish_request_btn geocode failed: " + err);
        });
      }
      break;
    }
    default: {
      var _ui_event = { id: item.id };
      window.WsClient.PacketOut("Generic.Client.Clicked", _ui_event);
      break;
    }
  }
};
Section_handleClick = Section_handleClick.bind(this);
Section_handleClick(item);
