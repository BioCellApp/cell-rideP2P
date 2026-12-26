import { createApp } from 'vue'
import './style.css'
import App from './App.vue'

import * as protobuf from 'protobufjs'
(window as any).protobuf = protobuf;

// Bundle Leaflet locally so LeafletMap never depends on the unpkg CDN,
// and expose it as window.L for the dynamically rendered map component.
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import markerIconUrl from 'leaflet/dist/images/marker-icon.png'
import markerIconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png'
import markerShadowUrl from 'leaflet/dist/images/marker-shadow.png'
L.Icon.Default.mergeOptions({
  iconUrl: markerIconUrl,
  iconRetinaUrl: markerIconRetinaUrl,
  shadowUrl: markerShadowUrl,
});
(window as any).L = L;

// Vuetify
import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import './assets/materialdesignicons.min.css'



const vuetify = createVuetify({
  components,
  directives,
  theme: {
    defaultTheme: 'dark',
    themes: {
      dark: {
        colors: {
          primary: '#8fa89b', /* Soft, calm sage green */
          secondary: '#73827d', /* Muted olive/slate */
          background: '#151716', /* Very dark, slightly warm slate */
          surface: '#1c1f1e', /* Slightly lighter surface */
        }
      }
    }
  }
})

const app = createApp(App)

import 'capacitor-plugin-cell';
import './services/voiceprintEngine';
import './services/qrScanner';

app.use(vuetify).mount('#app')
