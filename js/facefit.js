// Face landmark detection (MediaPipe Face Landmarker, runs fully on-device)
import { FaceLandmarker, FilesetResolver } from '../vendor/mediapipe/vision_bundle.mjs';

let detectorPromise = null;
function loadDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      const base = new URL('../vendor/mediapipe', import.meta.url).href;
      const files = await FilesetResolver.forVisionTasks(base);
      return FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: base + '/face_landmarker.task', delegate: 'CPU' },
        runningMode: 'IMAGE', numFaces: 1,
      });
    })();
    detectorPromise.catch(() => { detectorPromise = null; });
  }
  return detectorPromise;
}

// Returns 478 landmarks {x, y, z} normalised to the image (x,y in 0..1), or null.
export async function detectFace(imageOrCanvas) {
  const det = await loadDetector();
  const res = det.detect(imageOrCanvas);
  return res.faceLandmarks && res.faceLandmarks[0] ? res.faceLandmarks[0] : null;
}
export function preloadDetector() { return loadDetector(); }
