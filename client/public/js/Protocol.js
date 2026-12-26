/* Websocket Configuration */
function Protocol() {
  /*Initializing the connection with the server via websockets */
  // Capture 'this' so that init_web_proto() can set properties on the instance
  // before 'var WsClient = new Protocol()' has finished assigning.
  var self = this;
  function handleError(error) {
    alert(error);
  }

  function GenericMessageHandler(name, object) {
    switch (name) {
      case 'Web.AddProto': {
        var _parse_result = protobuf.parse(new TextDecoder("utf-8").decode(object.content), WsClient.proto_root_);
        
        // Workaround for iOS WKWebView: If protobuf.js failed the 'instanceof Root' check
        // (e.g. due to multiple library instances across JS contexts), it returns a new Root.
        // We manually merge the newly parsed objects into our existing WsClient.proto_root_.
        if (_parse_result.root && _parse_result.root !== WsClient.proto_root_) {
            try {
                var json = _parse_result.root.toJSON();
                if (json && json.nested) {
                    WsClient.proto_root_.addJSON(json.nested);
                }
            } catch(err) {
                console.error("Failed to merge proto object: " + (err.message || err));
            }
        }
        
        console.log('add proto of Package: ' + _parse_result.package);
        break;
      }
      case 'Web.AddJS':
        //$('#script_section').append(object.content);
        //$('#view').append('<script type="text/javascript">' + object.content + '</script>');
        break;
      case 'Web.RunJS':
        eval(new TextDecoder("utf-8").decode(object.content));
        break;
      default:
        break;
    }
  }

  function init_web_proto() {
    // Inline Web.proto content to avoid async XHR dependency.
    // Using string concatenation (not template literal) for maximum compatibility
    // with iOS WKWebView JS engine.
    var WEB_PROTO_CONTENT =
      'syntax = "proto3";\n' +
      'package Web;\n' +
      'message WebEvent {\n' +
      '  string name = 1;\n' +
      '  bytes payload = 2;\n' +
      '}\n' +
      'message AddProto { bytes content = 1; }\n' +
      'message AddJS { bytes content = 1; }\n' +
      'message RunJS { bytes content = 1; }\n';
    try {
      // Use explicit Root to avoid API version differences in protobufjs.
      // Use 'self' (captured 'this') instead of 'WsClient', because at the time
      // this synchronous call executes, 'WsClient' has not yet been assigned.
      var root = new protobuf.Root();
      protobuf.parse(WEB_PROTO_CONTENT, root);
      self.proto_root_ = root;
      self.WebEventProto = root.lookupType('Web.WebEvent');
      console.log('Web.proto initialized (inline, sync)');
    } catch (err) {
      console.error('Failed to parse inline Web.proto:', JSON.stringify(err), err ? err.message : '', err ? err.toString() : '');
    }
  }

  if (typeof protobuf !== 'undefined' && protobuf !== null) {
    init_web_proto();
  }
  else {
    console.log("Protocol.js: Waiting for protobuf...");
    var _interval_id = setInterval(() => {
      console.log("Protocol.js: Polling for protobuf...", typeof protobuf);
      if (typeof protobuf !== 'undefined' && protobuf !== null) {
        clearInterval(_interval_id);
        init_web_proto();
      }
    }, 1000); // Change to 1000ms to avoid spamming
  }
  this.addPacketInHandler(GenericMessageHandler);
}

Protocol.prototype.socket = null;
Protocol.prototype.WebEventProto = null;
Protocol.prototype.proto_root_ = null
Protocol.prototype.url = null
Protocol.prototype.onPacketIn = [];
Protocol.prototype.customized_proto = [];

Protocol.prototype.addPacketInHandler = function (Handler) {
  this.onPacketIn.push(Handler);
}

Protocol.prototype.ParseFromByteArray = function (uint8array) {
  var in_packet = WsClient.WebEventProto.decode(uint8array);
  console.log("* packet received : " + in_packet.name);
  var _packet_instance = WsClient.proto_root_.lookupType(in_packet.name).decode(in_packet.payload);
  
  // Helper to add snake_case aliases to camelCase properties for easier access
  function addSnakeCaseAliases(obj) {
    if (obj === null || typeof obj !== 'object') return;
    if (obj instanceof Uint8Array || obj instanceof ArrayBuffer || obj instanceof Date) return;
    if (Array.isArray(obj)) {
      obj.forEach(addSnakeCaseAliases);
      return;
    }
    var keys = Object.keys(obj);
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var snakeKey = key.replace(/[A-Z]/g, function (letter) { return "_" + letter.toLowerCase(); });
      if (snakeKey !== key && !(snakeKey in obj)) {
        obj[snakeKey] = obj[key];
      }
      addSnakeCaseAliases(obj[key]);
    }
  }
  addSnakeCaseAliases(_packet_instance);

  WsClient.onPacketIn.forEach(Handler => {
    Handler(in_packet.name, _packet_instance);
  });
}


Protocol.prototype.PacketOut = function (name, msg) {
  var CommandProto = WsClient.proto_root_.lookupType(name);
  
  // Helper to allow both camelCase and snake_case by injecting camelCase versions
  function ensureCamelCase(obj) {
    if (obj === null || typeof obj !== 'object') return obj;
    if (obj instanceof Uint8Array || obj instanceof ArrayBuffer || obj instanceof Date) return obj;
    if (Array.isArray(obj)) return obj.map(ensureCamelCase);
    var newObj = {};
    for (var key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        var camelKey = key.replace(/_([a-z])/g, function (g) { return g[1].toUpperCase(); });
        var val = ensureCamelCase(obj[key]);
        newObj[camelKey] = val;
        if (camelKey !== key) {
           newObj[key] = val; 
        }
      }
    }
    return newObj;
  }
  
  var adaptedMsg = ensureCamelCase(msg);
  
  var message = this.WebEventProto.create();
  message.name = name;
  message.payload = CommandProto.encode(CommandProto.fromObject(adaptedMsg)).finish();
  //var msg_str = JSON.stringify(msg);
  // var msg_str = JSON.stringify(msg, null, 4); // (Optional) beautiful indented output.
  // console.log('message: ' + name + ', data: '+ msg_str + ', payload: ' + message.payload);

  if (WsClient.socket !== undefined && WsClient.socket !== null && WsClient.socket.readyState === WebSocket.OPEN) {
    var buffer = this.WebEventProto.encode(message).finish();
    // console.log('encoded: ' + buffer);
    /*
    var messageDec = WebCommand.decode(buffer);
    var content = CommandProto.decode(messageDec.content);
    var object = CommandProto.toObject(content, {
        longs: String,
        enums: String,
        bytes: String,
        // see ConversionOptions
    });
    console.log(object);
    */
    WsClient.socket.send(buffer);
  }
  else if (CellJS !== null && CellJS.available === true) {
    CellJS.sendEvent(message.name, message.payload);
  }
};

Protocol.prototype.connectSocket = function (url) {
  if (!url)
    return;
  console.log('Initializing socket');
  if (window.hasOwnProperty("WebSocket")) { // webkit-browser
    WsClient.socket = new WebSocket("ws://" + url);
  } else if (window.hasOwnProperty("MozWebSocket")) { // firefox
    WsClient.socket = new MozWebSocket("ws://" + url);
  } else { // browser doesnt support websocket
    handleError("Your browser doesn't support WebSocket.");
  }
  WsClient.url = url;
  WsClient.socket.onopen = function () {
    console.log('Socket is ready.');
  };

  WsClient.socket.onmessage = function (message) {
    /*
        When server sends data to the client it will trigger "message" event on the client side , by
        using socket.on("message") , one cna listen for the ,message event and associate a callback to
        be executed . The Callback function gets the dat sent from the server
    */
    var uint8array;
    var fileReader = new FileReader();
    fileReader.onload = function (progressEvent) {
      uint8array = new Uint8Array(this.result);
      //console.log(uint8array);
      WsClient.ParseFromByteArray(uint8array);
    };
    fileReader.readAsArrayBuffer(message.data);
  }

  WsClient.socket.onclose = function (message) {
    let sleep= (time)=> new Promise((resolve)=>{
      setTimeout(resolve,time)
    })
    sleep(5000).then(() => {
      if (WsClient.socket.readyState !== WsClient.socket.OPEN) {
        if (WsClient.url)
          WsClient.connectSocket(WsClient.url);
      } else {
        console.log("Connect successfully");
      }
    });
  }
}

var WsClient = new Protocol();
var CellJS = null;
if (typeof deviceId === 'undefined')
  var deviceId = null;