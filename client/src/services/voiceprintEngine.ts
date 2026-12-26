// Zero-Mock Production Voiceprint Extractor (Bio.Cell WebSocket Native Proxy)
import { Capacitor } from '@capacitor/core';

export class VoiceprintEngine {
  private static audioContext: AudioContext | null = null;
  private static stream: MediaStream | null = null;

  public static async startMic(): Promise<void> {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Microphone input stream unavailable on this terminal.");
    }
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.audioContext = new AudioContext({ sampleRate: 16000 });
  }

  // Request mic permission early, before the 3s countdown.
  // Shows the system dialog now so it never covers the digits.
  public static async ensureMicPermission(): Promise<{ ok: boolean }> {
    if (Capacitor.isNativePlatform()) {
      const CellPlugin = (window as any).Capacitor?.Plugins?.CapacitorPlugin;
      if (!CellPlugin) throw new Error('CapacitorPlugin not available');
      // Dedicated permission call: resolves after the user answers the
      // system dialog, so one tap flows into countdown-then-record.
      if (CellPlugin.requestMicPermission) {
        const rs = await CellPlugin.requestMicPermission();
        if (rs?.granted === true) return { ok: true };
        throw new Error('Microphone permission denied.');
      }
      // Legacy plugin without the permission API: fall back to late prompt.
      return { ok: true };
    }
    // Web path: pre-warm getUserMedia, then release immediately.
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Microphone input stream unavailable on this terminal.');
    }
    try {
      const perm: any = (navigator as any).permissions;
      if (perm?.query) {
        const qs = await perm.query({ name: 'microphone' as PermissionName });
        if (qs?.state === 'denied') throw new Error('Microphone permission denied.');
      }
    } catch (e: any) {
      if (String(e?.message || e).toLowerCase().includes('denied')) throw e;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach(track => track.stop());
    return { ok: true };
  }

  // Start voiceprint extraction: platform-split for native mic handling.
  // Native: AudioRecord (Android) / AVAudioEngine (iOS).
  // Web: getUserMedia + ScriptProcessor.
  public static async extractVoiceprintFeature(): Promise<{ ok: boolean }> {
    return this.recordAndSend('Ride.Internal.VoiceExtractRequest');
  }

  // Boarding verification (product_spec §7.2): the passenger reads the plate
  // number aloud; the kernel VAD-checks the clip and matches it against the
  // locally stored identity template.
  public static async captureForBoarding(): Promise<{ ok: boolean }> {
    return this.recordAndSend('Ride.Internal.VoiceBoardRequest');
  }

  private static async recordAndSend(eventName: string): Promise<{ ok: boolean }> {
    if (Capacitor.isNativePlatform()) {
      return this.recordAndSendNative(eventName);
    }
    return this.recordAndSendWeb(eventName);
  }

  // ── Native path: AudioRecord. ──
  private static async recordAndSendNative(eventName: string): Promise<{ ok: boolean }> {
    const CellPlugin = (window as any).Capacitor?.Plugins?.CapacitorPlugin;
    if (!CellPlugin) throw new Error("CapacitorPlugin not available");

    console.log('[VoiceprintEngine] Native: startRecording, platform:', Capacitor.getPlatform());
    await CellPlugin.startRecording();

    // Record for 4 seconds (64000 samples @ 16kHz).
    await new Promise<void>(resolve => setTimeout(resolve, 4200));

    const recordingResult = await CellPlugin.stopRecording();
    const audioData: number[] = recordingResult?.audioData || [];
    console.log('[VoiceprintEngine] Recording samples:', audioData.length);

    // VAD: check if audio contains sound.
    let maxVol = 0;
    for (let i = 0; i < audioData.length; i++) {
      const absVol = Math.abs(audioData[i]);
      if (absVol > maxVol) maxVol = absVol;
    }
    console.log('[VoiceprintEngine] Max Vol:', maxVol);
    if (maxVol < 0.005) {
      throw new Error("No voice detected. Please speak louder.");
    }

    // Send audio to C++ kernel for voiceprint extraction.
    const w = window as any;
    if (w.WsClient && w.WsClient.PacketOut) {
      console.log('[VoiceprintEngine] Sending', eventName, 'size=', audioData.length);
      w.WsClient.PacketOut(eventName, { 
        audio_data: audioData,
      });
      return { ok: true };
    }
    throw new Error('WsClient not initialized');
  }

  // ── Web path: getUserMedia + ScriptProcessor. ──
  private static async recordAndSendWeb(eventName: string): Promise<{ ok: boolean }> {
    this.stopMic();
    await this.startMic();

    return new Promise((resolve, reject) => {
      const sampleSize = 64000;

      if (!this.audioContext) return reject(new Error('AudioContext missing'));
      if (this.audioContext.state === 'suspended') this.audioContext.resume();

      const source = this.audioContext.createMediaStreamSource(this.stream!);
      const processor = this.audioContext.createScriptProcessor(4096, 1, 1);

      const audioData: number[] = [];
      let hasSound = false;
      const SILENCE_THRESHOLD = 0.005;
      let maxVol = 0;

      processor.onaudioprocess = (e) => {
        const channelData = e.inputBuffer.getChannelData(0);
        for (let i = 0; i < channelData.length; i++) {
          if (audioData.length < sampleSize) {
            audioData.push(channelData[i]);
            const absVol = Math.abs(channelData[i]);
            if (absVol > maxVol) maxVol = absVol;
            if (absVol > SILENCE_THRESHOLD) hasSound = true;
          }
        }

        if (audioData.length >= sampleSize) {
          processor.disconnect();
          source.disconnect();
          this.stopMic();
          console.log('[VoiceprintEngine] Web recording finished. Max Vol:', maxVol);

          if (!hasSound) {
            return reject(new Error('No voice detected. Please speak louder.'));
          }

          const w = window as any;
          if (w.WsClient && w.WsClient.PacketOut) {
            console.log('[VoiceprintEngine] Sending', eventName, 'size=', audioData.length);
            w.WsClient.PacketOut(eventName, { audio_data: audioData });
            resolve({ ok: true });
          } else {
            reject(new Error('WsClient not initialized'));
          }
        }
      };

      source.connect(processor);
      processor.connect(this.audioContext.destination);
    });
  }

  public static stopMic(): void {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
  }
}

(window as any).VoiceprintEngine = VoiceprintEngine;
