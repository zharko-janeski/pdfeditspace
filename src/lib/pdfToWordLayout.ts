/**
 * Decide whether the top band looks like a visual logo/header worth capturing as an image.
 */
export function shouldCaptureLogoFromPixels(
  imageData: ImageData,
  topTextItemCount: number,
): boolean {
  const { data, width, height } = imageData;
  if (width === 0 || height === 0) return false;

  const step = Math.max(1, Math.floor((width * height) / 8000));
  let nonWhite = 0;
  let samples = 0;
  for (let i = 0; i < data.length; i += 4 * step) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    samples++;
    if (r < 245 || g < 245 || b < 245) nonWhite++;
  }

  const visualRatio = samples > 0 ? nonWhite / samples : 0;

  if (topTextItemCount >= 10 && visualRatio < 0.12) return false;
  if (visualRatio >= 0.04) return true;
  if (topTextItemCount > 0 && topTextItemCount <= 4 && visualRatio >= 0.02) return true;

  return false;
}
