// Compression des photos dans le navigateur, avant l'envoi (connexion lente en RDC).
// Deux versions : l'image de l'article (1280 px max) et une miniature (480 px), en WebP (ou JPEG si WebP indisponible).
let _webp;
export function webpDisponible() {
  if (_webp === undefined) {
    try { _webp = document.createElement("canvas").toDataURL("image/webp").startsWith("data:image/webp"); } catch { _webp = false; }
  }
  return _webp;
}

async function ouvrir(fichier) {
  if (window.createImageBitmap) {
    try { return await createImageBitmap(fichier, { imageOrientation: "from-image" }); } catch { /* repli ci-dessous */ }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fichier), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Image illisible")); };
    img.src = url;
  });
}

const enBlob = (canvas, type, q) => new Promise((r) => canvas.toBlob(r, type, q));

async function redimensionner(source, tailleMax, type, qualite) {
  const l = source.width, h = source.height;
  const ratio = Math.min(1, tailleMax / Math.max(l, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(l * ratio));
  c.height = Math.max(1, Math.round(h * ratio));
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#fff"; // fond blanc pour les PNG transparents
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(source, 0, 0, c.width, c.height);
  const blob = await enBlob(c, type, qualite);
  c.width = c.height = 0;
  return blob;
}

// Retourne { photo, thumb, format: "webp"|"jpg", type, avant, apres }
export async function compresser(fichier) {
  const webp = webpDisponible();
  const type = webp ? "image/webp" : "image/jpeg";
  const src = await ouvrir(fichier);
  const photo = await redimensionner(src, 1280, type, webp ? 0.8 : 0.78);
  const thumb = await redimensionner(src, 480, type, webp ? 0.72 : 0.7);
  if (src.close) src.close();
  if (!photo || !thumb) throw new Error("Compression impossible");
  return { photo, thumb, format: webp ? "webp" : "jpg", type, avant: fichier.size, apres: photo.size + thumb.size };
}
