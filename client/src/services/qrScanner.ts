// Production QR frame capturer: WebView camera -> JPEG frames -> kernel Barcode.Decode.
// Shared by Android and iOS (both use WebView getUserMedia, no native plugin needed).
export class QrScanner {
  private static stream: MediaStream | null = null;
  private static timer: number | null = null;
  private static videoEl: HTMLVideoElement | null = null;
  private static canvasEl: HTMLCanvasElement | null = null;
  private static containerId: string = 'qr_scanner_view';
  private static inFlight: boolean = false;
  private static imageCapture: any = null;
  private static usePhotoFallback: boolean = false;
  private static missingContainerCount: number = 0;

  public static isActive(): boolean {
    return this.stream !== null;
  }

  /**
   * Start rear camera, attach preview inside container, and capture one JPEG frame per second.
   */
  public static async start(containerId: string): Promise<void> {
    this.stop();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera input stream unavailable on this terminal.');
    }
    this.containerId = containerId;
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 640 }, height: { ideal: 640 } },
      audio: false,
    });

    const tracks = this.stream.getVideoTracks();
    const ImageCaptureCtor = (window as any).ImageCapture;
    if (ImageCaptureCtor && tracks.length > 0) {
      try {
        this.imageCapture = new ImageCaptureCtor(tracks[0]);
      } catch (err) {
        console.warn('[QrScanner] ImageCapture init failed:', err);
        this.imageCapture = null;
      }
    }

    const container = document.getElementById(containerId);
    if (container) {
      this.videoEl = document.createElement('video');
      this.videoEl.setAttribute('playsinline', 'true');
      this.videoEl.setAttribute('muted', 'true');
      this.videoEl.muted = true;
      // Cover container absolutely so flex siblings (e.g. placeholder text) never squeeze the video.
      this.videoEl.style.cssText =
        'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:18px;z-index:1;';
      this.videoEl.srcObject = this.stream;
      container.prepend(this.videoEl);
      await this.videoEl.play().catch(() => {});
    }

    this.canvasEl = document.createElement('canvas');
    this.timer = window.setInterval(() => {
      void this.captureFrame();
    }, 1000);
  }

  /**
   * Reuse a single software-backed canvas and only resize when dimensions actually change
   * to avoid recreating Chromium Skia SharedImage mailboxes every frame.
   */
  private static getCanvasContext(
    targetW: number,
    targetH: number
  ): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
    if (!this.canvasEl) {
      this.canvasEl = document.createElement('canvas');
    }
    const canvas = this.canvasEl;
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    return { canvas, ctx };
  }

  /**
   * Compute mean and variance of frame luminance to detect flat/mailbox-failed draws.
   */
  private static computeLuminanceStats(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number
  ): { mean: number; variance: number } {
    const imgData = ctx.getImageData(0, 0, width, height).data;
    let sum = 0;
    let sumSq = 0;
    for (let i = 0; i < imgData.length; i += 4) {
      const lum = 0.2126 * imgData[i] + 0.7152 * imgData[i + 1] + 0.0722 * imgData[i + 2];
      sum += lum;
      sumSq += lum * lum;
    }
    const count = imgData.length / 4;
    const mean = count > 0 ? sum / count : 0;
    const variance = count > 0 ? sumSq / count - mean * mean : 0;
    return { mean, variance };
  }

  /**
   * Capture a still photo via ImageCapture.takePhoto() and center-crop into a 480x480 canvas,
   * bypassing Android WebView GPU video texture readback failures.
   */
  private static async captureViaImageCapture(): Promise<{
    canvas: HTMLCanvasElement;
    mean: number;
    variance: number;
  } | null> {
    if (!this.imageCapture) return null;
    const targetSize = 480;
    console.log('[QrScanner] >>> takePhoto() calling...');
    const blob: Blob = await Promise.race([
      this.imageCapture.takePhoto(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('takePhoto timeout 1500ms')), 1500)),
    ]);
    console.log('[QrScanner] <<< takePhoto() returned successfully');
    const bmp = await createImageBitmap(blob);
    try {
      if (!this.stream) return null;
      const ctxBundle = this.getCanvasContext(targetSize, targetSize);
      if (!ctxBundle) return null;
      const { canvas, ctx } = ctxBundle;
      const sEdge = Math.min(bmp.width, bmp.height);
      const sx = Math.floor((bmp.width - sEdge) / 2);
      const sy = Math.floor((bmp.height - sEdge) / 2);
      ctx.drawImage(bmp, sx, sy, sEdge, sEdge, 0, 0, targetSize, targetSize);
      const { mean, variance } = this.computeLuminanceStats(ctx, targetSize, targetSize);
      return { canvas, mean, variance };
    } finally {
      bmp.close();
    }
  }

  private static async captureFrame(): Promise<void> {
    if (this.inFlight || !this.stream) return;
    const video = this.videoEl;
    const w = window as any;
    if (!video || !w.WsClient || !w.WsClient.PacketOut) return;

    this.inFlight = true;
    try {
      // Detect if scanner container has been permanently unmounted after navigation/advance.
      const container = document.getElementById(this.containerId);
      if (!container) {
        this.missingContainerCount++;
        if (this.missingContainerCount >= 3) {
          console.log('[QrScanner] Container missing for 3 consecutive frames. Stopping scanner.');
          this.stop();
          return;
        }
      } else {
        this.missingContainerCount = 0;
        // Re-attach video element if layout re-render detached it from the scanner container.
        if (!video.isConnected) {
          container.prepend(video);
          await video.play().catch(() => {});
        }
      }

      if (!this.stream) return;
      if (!this.usePhotoFallback && video.videoWidth === 0) return;

      let mode = 'drawImage';
      let result: { canvas: HTMLCanvasElement; mean: number; variance: number } | null = null;

      if (!this.usePhotoFallback) {
        const maxEdge = 480;
        const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight));
        const targetW = Math.round(video.videoWidth * scale);
        const targetH = Math.round(video.videoHeight * scale);
        const ctxBundle = this.getCanvasContext(targetW, targetH);
        if (!ctxBundle) return;
        const { canvas, ctx } = ctxBundle;
        ctx.drawImage(video, 0, 0, targetW, targetH);
        const stats = this.computeLuminanceStats(ctx, targetW, targetH);
        // Do not switch to takePhoto fallback automatically to prevent Camera2 driver hang
        result = { canvas, mean: stats.mean, variance: stats.variance };
      }

      if (this.usePhotoFallback && this.imageCapture) {
        mode = 'imageCapture';
        result = await this.captureViaImageCapture();
      }

      if (!result || !this.stream) return;
      const { canvas, mean, variance } = result;
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const b64 = dataUrl.indexOf(',') >= 0 ? dataUrl.split(',')[1] : dataUrl;
      console.log(
        `[QrScanner] mode=${mode} video=${video.videoWidth}x${video.videoHeight} canvas=${canvas.width}x${canvas.height} lum_mean=${mean.toFixed(1)} lum_var=${variance.toFixed(1)} jpeg_b64_length=${b64.length}`
      );
      w.WsClient.PacketOut('Ride.Internal.BarcodeDecodeRequest', { image_b64: b64 });
    } catch (e) {
      console.error('[QrScanner] capture failed:', e);
    } finally {
      this.inFlight = false;
    }
  }

  public static stop(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.srcObject = null;
      this.videoEl.remove();
      this.videoEl = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    this.canvasEl = null;
    this.imageCapture = null;
    this.inFlight = false;
    this.usePhotoFallback = false;
    this.missingContainerCount = 0;
  }
}

(window as any).QrScanner = QrScanner;
