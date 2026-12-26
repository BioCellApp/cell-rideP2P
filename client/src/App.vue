<template>
  <v-app :style="background" style="min-height: 100%; width: 100%; background-color: #151716;">
    <!-- Feed the JSON layout from the server directly to cell-ui -->
    <CellRenderer ref="cellRendererRef" v-if="layoutData" :layout="layoutData" :methodList="methodList"
      :userData="userData" />

    <!-- Boot splash screen: display brand image, connecting status, and version before first layout arrives -->
    <div v-else class="boot-splash">
      <img class="boot-splash__img" src="/splash.png" alt="RideP2P" />
      <div id="boot_splash_status" class="boot-splash__status">
        <span>{{ connectingText }}</span>
        <span class="boot-splash__dots" aria-hidden="true">
          <span></span><span></span><span></span>
        </span>
      </div>
      <div class="boot-splash__version">v{{ appVersion }}</div>
    </div>
  </v-app>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { createCellClient } from '@biocellframework/cell-client';
import { CellRenderer, collectAllValues, checkBoundary } from '@biocellframework/cell-ui';

// Expose to window so dynamic JS strings (eval/Function) can use them without import
(window as any).CellUI = { collectAllValues, checkBoundary };

// Import package version for splash screen display (display 3-digit semantic version)
import pkg from '../package.json';
const appVersion = (pkg.version || '').split('.').slice(0, 3).join('.');

// Resolve localized connecting label before server i18n layout arrives
const browserLang = (navigator.language || '').toLowerCase();
const connectingText =
  browserLang.includes('tw') || browserLang.includes('hk') || browserLang.includes('mo') || browserLang.includes('hant')
    ? '連線中'
    : browserLang.startsWith('zh')
      ? '连接中'
      : 'Connecting';

// Capacitor imports
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { P2PBackground } from './plugins/P2PBackground';
import GpsPlugin from './plugins/GpsPlugin';
import { initAdMob, handleAdControl } from './services/admobService';

const layoutData = ref<any[] | null>(null);
const methodList = ref<any[]>([]);
const userData = ref<any>(null);
const background = ref<string>('');
const cellRendererRef = ref<any>(null);

const findElement = (targetList: any[], element: any): any[] | null => {
  const UUID_RULE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  let target: any[] | null = null;

  for (const child of targetList) {
    if (child.id === element.id) {
      target = targetList;
      break;
    } else if (child.id && child.id.match(UUID_RULE) && child.items) {
      target = findElement(child.items, element);
      if (target) break;
    }
  }
  return target;
};

const replaceElement = (targetList: any[], element: any): void => {
  if (element.id) {
    if (element.component) {
      for (let i = 0; i < targetList.length; i++) {
        if (targetList[i].id === element.id) {
          targetList[i] = element;
          break;
        }
      }
    } else if (element.items !== undefined) {
      const target = findElement(targetList, element);
      if (target) {
        const found = target.find(x => x.id === element.id);
        if (found && found.items) {
          element.items.forEach((child: any) => {
            replaceElement(found.items, child);
          });
        }
      }
    }
  }
};

onMounted(() => {
  const client = createCellClient();

  // Serialize native permission requests so the Android 13+ notification
  // dialog and the location dialog cannot be presented at the same time.
  let nativePermQueue: Promise<void> = Promise.resolve();
  const enqueueNativePermission = (task: () => Promise<void>): Promise<void> => {
    nativePermQueue = nativePermQueue.then(() => task()).catch((e) => {
      console.warn('Native permission task failed', e);
    });
    return nativePermQueue;
  };

  // AdMob: ATT / consent / SDK init runs through the same serialized native
  // permission queue so dialogs never collide with GPS/notification prompts.
  initAdMob(enqueueNativePermission);

  // Browser has no native GPS provider (GpsPlugin is no-op on web).
  // Try navigator.geolocation first; if it fails/unauthorized/unsupported, do not send
  // UpdateSleepProfile, keep status bar GPS gray until real fix (or test-simulated
  // UpdateSleepProfile) drives the color (implementation_plan 5.2).
  const stopWebGps = () => {
    const w = window as any;
    if (w.webGpsWatcher !== undefined) {
      navigator.geolocation.clearWatch(w.webGpsWatcher);
      w.webGpsWatcher = undefined;
    }
    if (w.webGpsFallbackTimer !== undefined) {
      clearInterval(w.webGpsFallbackTimer);
      w.webGpsFallbackTimer = undefined;
    }
  };
  const startWebGps = () => {
    const sendPosition = (latitude: number, longitude: number, accuracy: number) => {
      client.PacketOut('Ride.Internal.UpdateSleepProfile', {
        latitude,
        longitude,
        accuracy,
        mode: 'foreground'
      });
    };
    stopWebGps();
    if ('geolocation' in navigator) {
      const w = window as any;
      w.webGpsWatcher = navigator.geolocation.watchPosition(
        (pos) => {
          sendPosition(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
          if (w.webGpsFallbackTimer !== undefined) {
            clearInterval(w.webGpsFallbackTimer);
            w.webGpsFallbackTimer = undefined;
          }
        },
        () => {
          // No permission/fix: keep the status-bar GPS indicator gray until a
          // real fix (or the test's simulated UpdateSleepProfile) arrives
          // (implementation_plan §5.2).
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
      );
    } else {
      // navigator.geolocation unsupported: stay gray until a real/native fix.
    }
  };

  const refreshGpsOnForeground = () => {
    if (document.visibilityState !== 'visible') return;
    if (Capacitor.isNativePlatform()) {
      try {
        GpsPlugin.start();
      } catch (e) {
        console.warn('GpsPlugin.start on foreground failed', e);
      }
      return;
    }
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          client.PacketOut('Ride.Internal.UpdateSleepProfile', {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            mode: 'foreground'
          });
        },
        (err) => {
          console.warn('Foreground GPS refresh failed', err);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    }
  };
  document.addEventListener('visibilitychange', refreshGpsOnForeground);

  // Do not overwrite window.WsClient; keep the original object (created by Protocol.js)
  const legacyWsClient = (window as any).WsClient;

  window.console.log('onMounted');

  const params = new URLSearchParams(window.location.search);
  const wsUrl = params.get('ws') || "localhost:8888";

  // ---- APNs push (iOS driver order notification) ----
  // Token upload: cached locally (kernel may not be up yet at registration
  // time) and forwarded to SCXML, which stashes it in RideP2P.Device.
  const sendPushToken = (token: string) => {
    if (!token) return;
    // Phase 1: Android must not upload any push token.
    if (Capacitor.getPlatform() !== 'ios') return;
    try { localStorage.setItem('apns_token', token); } catch { /* noop */ }
    try { client.PacketOut('Ride.Internal.PushToken', { token }); } catch { /* noop */ }
  };
  // Central tap path for push notifications.
  // Foreground return + reconnect + back-to-orders are covered by existing logic.
  const handlePushTap = (title?: string, body?: string) => {
    console.log('push tap:', title, body);
    // Foreground tap: actively return to the orders page.
    // Background taps rely on the OS bringing the app forward + reconnect.
    try { client.PacketOut('Ride.Internal.PushTapGotoOrders', {}); } catch { /* noop */ }
  };
  const setupPush = async () => {
    if (!Capacitor.isNativePlatform()) return;
    // Phase 1: iOS only. Android drivers use high-performance
    // foreground mode (P2PService) and must not receive pushes.
    if (Capacitor.getPlatform() !== 'ios') return;
    try {
      const perm = await PushNotifications.checkPermissions();
      if (perm.receive !== 'granted') {
        const req = await PushNotifications.requestPermissions();
        if (req.receive !== 'granted') {
          console.log('push permission denied, order notification unavailable');
          return;
        }
      }
      await PushNotifications.register();
    } catch (e) {
      console.warn('push setup failed', e);
    }
  };
  try {
    if (Capacitor.isNativePlatform()) {
      PushNotifications.addListener('registration', (t) => {
        if (t && (t as any).value) sendPushToken((t as any).value);
      });
      PushNotifications.addListener('registrationError', (e) => {
        console.warn('push registration error', e);
      });
      PushNotifications.addListener('pushNotificationActionPerformed', (n: any) => {
        handlePushTap(n?.notification?.title, n?.notification?.body);
      });
    }
  } catch (e) {
    console.warn('push listeners failed', e);
  }
  client.addPacketInHandler(async (name: string, data: any) => {
    switch (name) {
      case "VuetifyKits.Layout": {
        layoutData.value = data.layout;
        methodList.value = data.methodList || [];
        userData.value = data.userData ? JSON.parse(data.userData) : null;
        if (data.background) {
          background.value = data.background.style || '';
        }

        // Cache the latest Layout snapshot so the UI can be restored when the kernel
        // instance is reused on a hot restart (process survives, WebView does not).
        try {
          localStorage.setItem('layout_cache', JSON.stringify({
            layout: data.layout,
            userData: data.userData,
            background: data.background ? data.background.style : '',
            methodList: data.methodList || [],
          }));
        } catch (e) {
          console.warn('Failed to cache layout snapshot', e);
        }

        // Force map components (e.g. Leaflet) to recalculate size after DOM update
        setTimeout(() => {
          window.dispatchEvent(new Event('resize'));
        }, 300);
        break;
      }
      case "VuetifyKits.PartialLayout": {
        if (layoutData.value && data.layout) {
          data.layout.forEach((element: any) => {
            replaceElement(layoutData.value!, element);
          });
        }
        break;
      }
      case "Generic.Client.ConfigComplete": {
        // Resolve the persistent device id before login so the Relay session
        // handshake can bind this device. It is provided by the native plugin on
        // mobile, and injected as window.deviceId by the E2E test harness on web.
        try {
          const deviceIdResult = await P2PBackground.getDeviceId();
          if (deviceIdResult && deviceIdResult.value) {
            (window as any).deviceId = deviceIdResult.value;
          }
        } catch (e) {
          console.warn('getDeviceId failed, keeping existing window.deviceId', e);
        }
        let _ui_event = {
          account: localStorage.getItem("account"),
          deviceId: window.deviceId,
          host: window.location.protocol + "//" + window.location.host,
          timeOffset: - new Date().getTimezoneOffset() * 60,
          loginType: params.get('admin') ? 'admin' : '',
          autoLogin: true,
          language: navigator.language,
        };
        client.PacketOut("Generic.Client.Login", _ui_event);
        // Kernel is up now: flush any cached APNs token from an earlier
        // registration that fired before connect.
        try {
          const cached = localStorage.getItem('apns_token');
          if (cached && Capacitor.getPlatform() === 'ios') client.PacketOut('Ride.Internal.PushToken', { token: cached });
        } catch { /* noop */ }
        break;
      }
      case "Generic.Client.Login.Result":
        window.console.log(
          "login result message: " + data.message
        );
        {
          const existingAccount = localStorage.getItem("account");
          if (data.account && typeof data.account === "string" && data.account.trim() !== "" && data.account !== "undefined" && data.account !== "null") {
            const newAccount = data.account.trim();
            if (newAccount !== existingAccount) {
              localStorage.setItem("account", newAccount);
              window.console.log("[App] Updated localStorage account:", newAccount);
            }
          }
        }
        break;
      case "Generic.Client.ShowMessage":
        if (data.formId !== undefined && data.formId !== "") {
          const targetRef = cellRendererRef.value?.$refs[data.formId];
          if (targetRef && targetRef.length > 0 && targetRef[0].elem) {
            targetRef[0].elem.content = data.content;
            targetRef[0].dialog = true;
            targetRef[0].isFormValid = true;
          }
        }
        break;
      case "Generic.Client.ExitApp":
        if (Capacitor.isNativePlatform()) {
          P2PBackground.exitApp().catch(() => { /* noop */ });
        }
        break;
      case "Generic.Client.Clicked":
        if (Capacitor.isNativePlatform() && data.id === "driver_background_mode") {
          // ROADMAP Phase 1 section 1.3: one wakeup mode only. The SCXML layer
          // reports the resolved role; the native side persists it and drives
          // P2PService (passengers are never made resident).
          const enabled = data.content === "driver";
          console.log("driver background mode: " + data.content + " -> " + enabled);
          enqueueNativePermission(() => P2PBackground.setDriverMode({ enabled }));
        }
        break;

      case "Generic.Client.Logout": {
        if (Capacitor.isNativePlatform()) {
          // Clears the persisted flag as well, so a later reboot cannot
          // resurrect the service for a logged-out passenger.
          P2PBackground.setDriverMode({ enabled: false });
          GpsPlugin.stop();
        }
        stopWebGps();
        // Do NOT remove account: account is bound to app install lifecycle and can only be updated by uninstalling the app.
        window.location.reload();
        break;
      }
      case "Ride.Internal.PushPermission": {
        setupPush();
        break;
      }
      case "Ride.Internal.GpsControl": {
        if (Capacitor.isNativePlatform()) {
          enqueueNativePermission(() => GpsPlugin.start());
        } else {
          startWebGps();
        }
        break;
      }
      case "Ride.Internal.AdControl": {
        handleAdControl(data);
        break;
      }
      default:
        break;
    }
  });

  if (Capacitor.isNativePlatform()) {
    console.log("Connecting to local cell kernel.");

    // Intercept legacy system PacketOut and route to JNI NativeAdapter
    if (legacyWsClient) {
      legacyWsClient.PacketOut = client.PacketOut.bind(client);
    }

    // Ensure Protocol.js proto async load completes before starting C++ Kernel
    // Avoid Kernel sending packetIn too early causing WsClient decode failure
    let pollCount = 0;
    const checkAndConnect = () => {
      const w = window as any;
      if (w.WsClient && w.WsClient.WebEventProto && w.WsClient.proto_root_) {
        // iOS runs its own service (iOSPathway); Android keeps its own.
        const servicePath = Capacitor.getPlatform() === 'ios'
          ? 'app/cell_rideP2P_ios_service.scxml'
          : 'app/cell_rideP2P_android_service.scxml';
        client.connect(servicePath);
      } else {
        pollCount++;
        if (pollCount % 20 === 0) {
          console.log("App.vue: Still waiting for WsClient. WebEventProto:", !!(w.WsClient && w.WsClient.WebEventProto), "proto_root_:", !!(w.WsClient && w.WsClient.proto_root_));
        }
        setTimeout(checkAndConnect, 50);
      }
    };
    checkAndConnect();
  } else {
    console.log("Connecting to cell server at:", wsUrl);
    // Web environment keeps the legacy WebSocket connection
    if (legacyWsClient) {
      legacyWsClient.connectSocket(wsUrl);
    } else {
      client.connect(wsUrl);
    }
  }


// For backward compat with GridSection_handleClick.js calling window.CellClient
  if (legacyWsClient) {
    (window as any).CellClient = legacyWsClient;
  } else {
    (window as any).CellClient = client;
  }
});

// Hot restart (process survives, kernel instance reused): kernel won't re-push Web.AddProto or Layout;
// rebuild protobuf root from cache and restore last UI snapshot.
window.addEventListener('cell:reused', () => {
  // 1. Rebuild the full protobuf root (reused kernel does not re-push Web.AddProto)
  try {
    const protoCache = localStorage.getItem('proto_cache');
    const wsClient = (window as any).WsClient;
    const protobufLib = (window as any).protobuf;
    if (protoCache && wsClient && protobufLib && protobufLib.Root) {
      const root = protobufLib.Root.fromJSON(JSON.parse(protoCache));
      wsClient.proto_root_ = root;
      wsClient.WebEventProto = root.lookupType('Web.WebEvent');
      console.log("App.vue: Restored protobuf root from cache (kernel reused).");
    }
  } catch (e) {
    console.error('App.vue: Failed to restore proto root', e);
  }
  // 2. Restore the last UI snapshot
  try {
    const cached = localStorage.getItem('layout_cache');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed.layout) layoutData.value = parsed.layout;
      if (parsed.methodList) methodList.value = parsed.methodList;
      if (parsed.userData) userData.value = JSON.parse(parsed.userData);
      if (parsed.background) background.value = parsed.background;
      console.log("App.vue: Restored UI from cached layout snapshot (kernel reused).");
    }
  } catch (e) {
    console.error('App.vue: Failed to restore cached layout', e);
  }
  // 3. Report that the WebView reattached; UIDispatcher.scxml owns the full UI sync
  // (it rebuilds DriverOrders from the live OrderQueue or re-pushes the current page).
  try {
    const wsClient = (window as any).WsClient || (window as any).CellClient;
    if (wsClient && typeof wsClient.PacketOut === 'function' && wsClient.proto_root_) {
      wsClient.PacketOut('Generic.Client.Clicked', { id: 'webview_reattached' });
    }
  } catch (e) {
    console.error('App.vue: Failed to report WebView reattach on kernel reuse', e);
  }
});

defineExpose({
  methodList,
  userData
});
</script>

<style scoped>
.boot-splash {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #100f21;
}

.boot-splash__img {
  max-width: 92%;
  max-height: 88%;
  object-fit: contain;
}

.boot-splash__status {
  position: absolute;
  bottom: 60px;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 0.9rem;
  font-weight: 500;
  letter-spacing: 0.5px;
  color: rgba(255, 255, 255, 0.78);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  user-select: none;
  pointer-events: none;
}

.boot-splash__dots {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.boot-splash__dots span {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.85);
  animation: boot-splash-pulse 3.6s ease-in-out infinite;
}

.boot-splash__dots span:nth-child(2) {
  animation-delay: 0.6s;
}

.boot-splash__dots span:nth-child(3) {
  animation-delay: 1.2s;
}

@keyframes boot-splash-pulse {
  0%, 100% {
    opacity: 0.35;
  }
  50% {
    opacity: 0.78;
  }
}

.boot-splash__version {
  position: absolute;
  bottom: 28px;
  left: 0;
  right: 0;
  text-align: center;
  font-size: 0.85rem;
  font-weight: 500;
  letter-spacing: 1.2px;
  color: rgba(255, 255, 255, 0.45);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  user-select: none;
  pointer-events: none;
}
</style>
