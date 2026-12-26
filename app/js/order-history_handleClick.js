var Section_handleClick = function (item) {
  if (window.WsClient.proto_root_ === undefined) {
    window.console.log("protobuf is not ready");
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
