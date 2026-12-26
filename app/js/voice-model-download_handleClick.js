var Container_handleClick = function (item) {
  switch (item.id) {
    case "start_download_btn": {
      let _ui_event = { id: item.id };
      window.WsClient.PacketOut("Generic.Client.Clicked", _ui_event);
      break;
    }
  }
};
var Container_handleClick = Container_handleClick.bind(this);
Container_handleClick(item);
