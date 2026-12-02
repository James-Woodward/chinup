/** Webcam access plus the helpers needed to keep reading frames in a background tab. */

interface ImageCaptureLike {
  grabFrame(): Promise<ImageBitmap>;
}
declare global {
  interface Window {
    ImageCapture?: new (track: MediaStreamTrack) => ImageCaptureLike;
  }
}

export interface Camera {
  video: HTMLVideoElement;
  label: string;
  /**
   * The current frame. Some browsers stop updating a <video> in a hidden tab; when that
   * happens we grab frames straight from the camera track instead (Chromium's ImageCapture).
   */
  frame(): Promise<{
    source: TexImageSource & CanvasImageSource;
    width: number;
    height: number;
    release(): void;
  }>;
  stop(): void;
}

/**
 * `onEnded`: the camera stopped by itself, not through `stop()`. On laptops this happens when
 * the lid closes or the machine sleeps; it also happens when a USB camera is unplugged or the
 * user revokes camera access.
 */
export async function openCamera(
  video: HTMLVideoElement,
  onEnded: () => void = () => {},
): Promise<Camera> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15 } },
    audio: false,
  });
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await video.play();

  const track = stream.getVideoTracks()[0];
  const capture = track && window.ImageCapture ? new window.ImageCapture(track) : null;
  track?.addEventListener('ended', onEnded);
  let lastTime = -1;
  let frozenFor = 0;

  return {
    video,
    label: track?.label ?? 'Camera',
    async frame() {
      frozenFor = document.hidden && video.currentTime === lastTime ? frozenFor + 1 : 0;
      lastTime = video.currentTime;
      if (frozenFor >= 2 && capture) {
        const bitmap = await capture.grabFrame();
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          release: () => bitmap.close(),
        };
      }
      return {
        source: video,
        width: video.videoWidth,
        height: video.videoHeight,
        release: () => {},
      };
    },
    stop() {
      track?.removeEventListener('ended', onEnded);
      for (const t of stream.getTracks()) t.stop();
      video.srcObject = null;
    },
  };
}

const canvas = document.createElement('canvas');
canvas.width = 32;
canvas.height = 24;
const ctx = canvas.getContext('2d', { willReadFrequently: true });

/** Average brightness (0–255) of a frame, from a tiny downscaled copy. */
export function measureBrightness(source: CanvasImageSource): number {
  if (!ctx) return 128;
  ctx.drawImage(source, 0, 0, 32, 24);
  const { data } = ctx.getImageData(0, 0, 32, 24);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4)
    sum += 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
  return sum / (data.length / 4);
}
