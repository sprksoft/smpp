let grain: HTMLCanvasElement | null = null;
export function grainTile(): HTMLCanvasElement {
  if (grain) return grain;
  const size = 96;
  grain = document.createElement("canvas");
  grain.width = grain.height = size;
  const context = grain.getContext("2d");
  if (!context) return grain;
  const image = context.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const roll = Math.random();
    const o = i * 4;
    if (roll < 0.24) {
      image.data[o] = 160;
      image.data[o + 1] = 178;
      image.data[o + 2] = 212;
      image.data[o + 3] = 18 + Math.random() * 42;
    } else if (roll < 0.4) {
      image.data[o] = image.data[o + 1] = image.data[o + 2] = 255;
      image.data[o + 3] = 90 + Math.random() * 140;
    }
  }
  context.putImageData(image, 0, 0);
  return grain;
}
