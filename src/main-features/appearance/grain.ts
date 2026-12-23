const TILE_SIZE = 155;
const WHITE_STRENGTH = 0.075;
const BLACK_STRENGTH = 0.1;

let layer: HTMLDivElement | null = null;
let tileRatio = 0;
let resolutionQuery: MediaQueryList | null = null;

function drawTile(ratio: number): string | null {
  const size = Math.round(TILE_SIZE * ratio);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const image = context.createImageData(size, size);
  const data = image.data;
  for (let i = 0; i < size * size; i++) {
    const n = (Math.random() + Math.random() + Math.random() - 1.5) * 2;
    const alpha = Math.min(1, n > 0 ? n * WHITE_STRENGTH : -n * BLACK_STRENGTH);
    const value = n > 0 ? 255 : 0;
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = value;
    data[i * 4 + 3] = Math.round(alpha * 255);
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

function paintTile() {
  const ratio = window.devicePixelRatio || 1;
  watchResolution(ratio);
  if (!layer || ratio === tileRatio) return;
  const url = drawTile(ratio);
  if (!url) return;
  tileRatio = ratio;
  const target = layer;
  const image = new Image();
  image.src = url;
  image
    .decode()
    .catch(() => {})
    .then(() => {
      if (layer === target && tileRatio === ratio)
        target.style.backgroundImage = `url("${url}")`;
    });
}

function watchResolution(ratio: number) {
  resolutionQuery?.removeEventListener("change", paintTile);
  resolutionQuery = window.matchMedia(`(resolution: ${ratio}dppx)`);
  resolutionQuery.addEventListener("change", paintTile);
}

function stop() {
  resolutionQuery?.removeEventListener("change", paintTile);
  resolutionQuery = null;
  layer?.remove();
  layer = null;
  tileRatio = 0;
}

export function applyGrain(grain: number) {
  if (window !== window.top) return;
  if (!(grain > 0)) {
    stop();
    return;
  }
  if (!layer) {
    layer = document.createElement("div");
    layer.className = "smpp-grain";
    layer.setAttribute("aria-hidden", "true");
    document.documentElement.appendChild(layer);
    paintTile();
  }
  layer.style.setProperty(
    "--smpp-grain-opacity",
    String(Math.min(grain, 100) / 100)
  );
}
