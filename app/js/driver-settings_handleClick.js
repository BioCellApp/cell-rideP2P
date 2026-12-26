var Card_handleClick = function (item) {
  if (window.WsClient.proto_root_ === undefined) {
    window.console.log("protobuf is not ready");
    return;
  }

  switch (item.id) {
    case "save_settings_button": {
      var allValues = {};
      CellUI.collectAllValues(this, allValues, {
        radar_range_input: "maxPickupRange",
        price_per_km_input: "pricePerKm",
        base_fare_input: "baseFare",
        trust_discount_input: "trustDiscount",
        history_limit_input: "orderHistoryLimit"
      });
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
var Card_handleClick = Card_handleClick.bind(this);
Card_handleClick(item);
