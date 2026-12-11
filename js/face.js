/* Face engine – runs fully on the phone (face-api.js + TensorFlow.js in browser) */
'use strict';

const Face = {
  ready: false,
  stream: null,
  THRESHOLD: 0.5,          // lower = stricter match (euclidean distance)
  opts: null,

  async load() {
    if (this.ready) return;
    if (!window.faceapi) throw new Error('face-api not loaded');
    try { await faceapi.tf.setBackend('webgl'); } catch { /* falls back to cpu */ }
    await faceapi.tf.ready();
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri('models'),
      faceapi.nets.faceLandmark68TinyNet.loadFromUri('models'),
      faceapi.nets.faceRecognitionNet.loadFromUri('models')
    ]);
    this.opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 });
    this.ready = true;
  },

  async startCamera(video) {
    this.stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
      throw new Error('Camera needs HTTPS (or localhost)');
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
    });
    video.srcObject = this.stream;
    video.setAttribute('playsinline', ''); video.muted = true;
    await video.play();
  },

  stopCamera() {
    if (this.stream) { this.stream.getTracks().forEach(t => t.stop()); this.stream = null; }
  },

  /* One face from the video → { descriptor: Float32Array(128), box, score } or null */
  async detect(video) {
    if (!this.ready || !video.videoWidth) return null;
    const r = await faceapi.detectSingleFace(video, this.opts).withFaceLandmarks(true).withFaceDescriptor();
    if (!r) return null;
    return { descriptor: r.descriptor, box: r.detection.box, score: r.detection.score };
  },

  /* Compare to all registered employees (each has several samples) */
  match(descriptor, employees) {
    let best = null, bestDist = Infinity;
    for (const emp of employees) {
      for (const s of (emp.faces || [])) {
        const d = faceapi.euclideanDistance(descriptor, s);
        if (d < bestDist) { bestDist = d; best = emp; }
      }
    }
    return bestDist <= this.THRESHOLD ? { emp: best, dist: bestDist } : { emp: null, dist: bestDist };
  },

  /* Draw a box on the overlay canvas (video is mirrored with CSS) */
  draw(canvas, video, res, color) {
    const w = video.clientWidth, h = video.clientHeight;
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, w, h);
    if (!res) return;
    const sx = w / video.videoWidth, sy = h / video.videoHeight;
    const b = res.box;
    ctx.strokeStyle = color || '#1e9e4a'; ctx.lineWidth = 3;
    ctx.strokeRect(w - (b.x + b.width) * sx, b.y * sy, b.width * sx, b.height * sy);
  }
};

/* Reusable camera block: returns {video, canvas, status, el} */
function cameraBlock() {
  const el = document.createElement('div');
  el.className = 'cam';
  el.innerHTML = '<video autoplay muted playsinline></video><canvas></canvas><div class="cam-status"></div>';
  return { el, video: el.querySelector('video'), canvas: el.querySelector('canvas'), status: el.querySelector('.cam-status') };
}
