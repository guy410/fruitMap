// Supabase row mapper + image decoding helpers.
// Supports two image storage formats:
//  1) `image_url` as a normal URL or `data:image/...`
//  2) `image_url` as a hex-encoded binary blob (we decode to `data:image/...`)

var decodedImageCache = {};

function cleanHexString(s) {
  if (typeof s !== "string") return null;
  var str = s.trim();
  if (!str) return null;
  str = str.replace(/^0x/i, "");
  // Remove whitespace/newlines if you stored with formatting.
  str = str.replace(/\s+/g, "");
  return str;
}

function isHexString(s) {
  var clean = cleanHexString(s);
  if (!clean) return false;
  if (clean.length < 2) return false;
  if (clean.length % 2 !== 0) return false;
  return /^[0-9a-fA-F]+$/.test(clean);
}

function hexToBytes(hex) {
  var len = hex.length;
  var bytes = new Uint8Array(len / 2);
  for (var i = 0; i < len; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

function detectImageMime(bytes) {
  // Basic magic-number detection.
  // JPEG: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  )
    return "image/png";

  // GIF: "GIF8"
  if (bytes.length >= 4 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "image/gif";

  // WebP: "RIFF....WEBP"
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return "image/webp";
  }

  // BMP: "BM"
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) return "image/bmp";

  return "image/jpeg"; // Safe fallback.
}

function bytesToBase64(bytes) {
  // Convert raw bytes to a base64 string in chunks (avoids call stack issues).
  var binary = "";
  var chunkSize = 0x4000; // Keep args count comfortably below limits.
  for (var i = 0; i < bytes.length; i += chunkSize) {
    var chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, chunk);
  }
  return btoa(binary);
}

function hexToDataUrl(hex) {
  var clean = cleanHexString(hex);
  if (!clean || !isHexString(clean)) return null;
  var cached = decodedImageCache[clean];
  if (cached) return cached;

  var bytes = hexToBytes(clean);
  var mime = detectImageMime(bytes);
  var base64 = bytesToBase64(bytes);
  var dataUrl = "data:" + mime + ";base64," + base64;
  decodedImageCache[clean] = dataUrl;
  return dataUrl;
}

function normalizeImageField(value) {
  if (!value) return null;
  if (typeof value !== "string") return null;
  var s = value.trim();
  if (!s) return null;

  // URLs or already-built data URLs.
  if (s.startsWith("http://") || s.startsWith("https://") || s.startsWith("data:image/") || s.startsWith("data:")) {
    return s;
  }

  // If it looks like hex, decode it.
  if (isHexString(s)) {
    return hexToDataUrl(s);
  }

  // Unknown format (maybe plain base64 without data URL prefix) -> ignore rather than breaking <img src>.
  return null;
}

function mapRowToFruit(row) {
  return {
    id: row.id,
    name: row.name || "Untitled",
    description: row.description || "",
    fruitType: row.type || "other",
    customColor: row.color || null,
    imageUrl: normalizeImageField(row.image_url),
    tasteRating: Number(row.taste_rating || 0),
    accessibilityRating: Number(row.accessibility_rating || 0),
    lat: Number(row.lat),
    lng: Number(row.lng),
  };
}

if (typeof window !== "undefined" && window.FruitMap) {
  window.FruitMap.mapRowToFruit = mapRowToFruit;
}

function readRows(supabase) {
  return supabase
    .from("fruits")
    .select(
      "id,name,description,lat,lng,taste_rating,accessibility_rating,type,color,image_url"
    )
    .order("id", { ascending: false });
}

function signature(rows) {
  return rows
    .map(function (r) {
      return String(r.id);
    })
    .join("|");
}

async function initMapFromSupabase() {
  const supabase = window.FruitMapSupabase && window.FruitMapSupabase.client;
  if (!supabase) return;

  const { data, error } = await readRows(supabase);
  if (error) {
    console.error("Failed loading fruits from Supabase:", error);
    window.FruitMapBootstrap = { fruits: [] };
  } else {
    window.FruitMapBootstrap = { fruits: (data || []).map(mapRowToFruit) };
  }

  if (window.FruitMap && document.getElementById("fruitmap-map")) {
    window.FruitMap.init({});
  }

  let lastSig = signature(data || []);
  setInterval(async function () {
    const res = await readRows(supabase);
    if (res.error) return;
    const rows = res.data || [];
    const nextSig = signature(rows);
    if (nextSig === lastSig) return;
    lastSig = nextSig;

    const inst = window.FruitMapInstance;
    if (!inst || !inst.map) return;
    inst.map.removeLayer(inst.bundle.layer);
    const fruits = rows.map(mapRowToFruit);
    inst.bundle = window.FruitMap.fruitLayer.build(inst.map, fruits, { chunkSize: 400 });
    inst.fruits = fruits;
  }, 10000);
}

window.addEventListener("DOMContentLoaded", function () {
  initMapFromSupabase();
});
