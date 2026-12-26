var Container_handleClick = function (item) {
  if (window.WsClient.proto_root_ === undefined) {
    window.console.log("protobuf is not ready");
    return;
  }

  var _ui_event = { id: item.id };
  window.WsClient.PacketOut("Generic.Client.Clicked", _ui_event);
};
var Container_handleClick = Container_handleClick.bind(this);
Container_handleClick(item);
