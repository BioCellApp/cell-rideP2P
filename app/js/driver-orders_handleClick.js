var Section_handleClick = function (item) {
  if (window.WsClient.proto_root_ === undefined) {
    window.console.log("protobuf is not ready");
    return;
  }

  // Per-card quote buttons carry the request id as suffix: send_quote_btn_<request_id>
  var quotePrefix = "send_quote_btn_";
  if (item.id && item.id.indexOf(quotePrefix) === 0) {
    var reqId = item.id.substring(quotePrefix.length);
    var allValues = { request_id: reqId };
    CellUI.collectAllValues(this, allValues, {
      negotiated_price_input: "negotiatedPrice",
      quote_remark_input: "remark"
    });
    window.WsClient.PacketOut("Generic.Client.Clicked", { id: item.id, content: JSON.stringify(allValues) });
    return;
  }

  switch (item.id) {
    case "send_quote_btn": {
      var allValues = {};
      CellUI.collectAllValues(this, allValues, {
        negotiated_price_input: "negotiatedPrice",
        quote_remark_input: "remark"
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
var Section_handleClick = Section_handleClick.bind(this);
Section_handleClick(item);