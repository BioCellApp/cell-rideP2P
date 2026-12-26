var Card_handleClick = function (item) {
  if (window.WsClient.proto_root_ === undefined) {
    window.console.log("protobuf is not ready");
    return;
  }

  switch (item.id) {
    case "passenger_save_settings_btn": {
      var allValues = {};
      let owner = this;
      while (owner) {
        if (
          owner.elem &&
          Array.isArray(owner.elem.items) &&
          owner.elem.items.some(function (it) { return it && it.id === "history_limit_input"; })
        ) {
          break;
        }
        owner = owner.$parent;
      }
      if (!owner) owner = this;
      CellUI.collectAllValues(owner, allValues, {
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
