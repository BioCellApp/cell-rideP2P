var Section_handleClick = function (item) {
  if (window.WsClient.proto_root_ === undefined) {
    window.console.log("protobuf is not ready");
    return;
  }

  if (item.id && item.id.indexOf("set_active_btn_") === 0) {
    var uuid = item.id.substring("set_active_btn_".length);
    window.WsClient.PacketOut("Ride.Internal.SetActiveVehicle", { uuid: uuid });
    return;
  }

  if (item.id && item.id.indexOf("delete_vehicle_btn_") === 0) {
    var uuid = item.id.substring("delete_vehicle_btn_".length);
    window.WsClient.PacketOut("Ride.Internal.DeleteVehicle", { uuid: uuid });
    return;
  }

  switch (item.id) {
    default: {
      let _ui_event = { id: item.id };
      window.WsClient.PacketOut("Generic.Client.Clicked", _ui_event);
      break;
    }
  }
};

var Section_handleClick = Section_handleClick.bind(this);
Section_handleClick(item);
