// Server EcoRate. Tanpa paket tambahan, hanya modul bawaan Node.
// Alamat (endpoint):
//   GET  /api/health                  cek server hidup
//   GET  /api/places                  semua tempat beserta rating
//   POST /api/places                  tambah tempat
//   GET  /api/places/:id              satu tempat beserta rating
//   POST /api/places/:id/ratings      tambah rating

import http from "node:http";
import {
  listPlaces,
  getPlace,
  placeNameExists,
  createPlace,
  createRating,
} from "./db.js";

const PORT = Number(process.env.PORT) || 3001;
// 127.0.0.1 = hanya bisa dibuka dari laptop ini.
const HOST = process.env.HOST || "127.0.0.1";
const MAX_BODY = 20_000; // byte

// ---------- alat bantu ----------

function send(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "X-Content-Type-Options": "nosniff",
    // Setelah menolak kiriman yang terlalu besar, tutup koneksi.
    ...(status === 413 ? { Connection: "close" } : {}),
  });
  res.end(body);
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooBig = false;
    const chunks = [];
    req.on("data", (chunk) => {
      if (tooBig) return; // sisa kiriman dibuang
      size += chunk.length;
      if (size > MAX_BODY) {
        tooBig = true;
        chunks.length = 0;
        reject(new HttpError(413, "Data terlalu besar."));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooBig) return;
      try {
        const data = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        if (data === null || typeof data !== "object" || Array.isArray(data)) {
          throw new Error();
        }
        resolve(data);
      } catch {
        reject(new HttpError(400, "Data yang dikirim bukan JSON yang valid."));
      }
    });
    req.on("error", reject);
  });
}

// Teks dari pengguna: dipangkas spasinya, harus berupa teks.
function text(value, max, label, { required = false, fallback = "" } = {}) {
  const s = typeof value === "string" ? value.trim() : "";
  if (!s) {
    if (required) throw new HttpError(400, `${label} wajib diisi.`);
    return fallback;
  }
  if (s.length > max) {
    throw new HttpError(400, `${label} terlalu panjang (maksimal ${max} karakter).`);
  }
  return s;
}

function stars(value, label) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 5) {
    throw new HttpError(400, `Bintang ${label} harus 1 sampai 5.`);
  }
  return n;
}

function parseId(raw) {
  return /^\d{1,12}$/.test(raw) ? Number(raw) : null;
}

// ---------- penanganan tiap alamat ----------

async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  const parts = url.pathname.split("/").filter(Boolean); // ["api","places","3"]
  const method = req.method;

  if (parts[0] !== "api") throw new HttpError(404, "Alamat tidak ditemukan.");

  // GET /api/health
  if (parts.length === 2 && parts[1] === "health" && method === "GET") {
    return send(res, 200, { ok: true });
  }

  if (parts[1] !== "places") throw new HttpError(404, "Alamat tidak ditemukan.");

  // GET /api/places
  if (parts.length === 2 && method === "GET") {
    return send(res, 200, listPlaces());
  }

  // POST /api/places
  if (parts.length === 2 && method === "POST") {
    const body = await readJson(req);
    const place = {
      name: text(body.name, 60, "Nama tempat", { required: true }),
      icon: text(body.icon, 8, "Emoji", { fallback: "📍" }),
      category: text(body.category, 30, "Kategori", { fallback: "Lainnya" }),
      description: text(body.description, 200, "Deskripsi"),
    };
    if (placeNameExists(place.name)) {
      throw new HttpError(409, "Tempat dengan nama itu sudah ada.");
    }
    return send(res, 201, createPlace(place));
  }

  const id = parts[2] ? parseId(parts[2]) : null;
  if (id === null) throw new HttpError(404, "Tempat tidak ditemukan.");

  // GET /api/places/:id
  if (parts.length === 3 && method === "GET") {
    const place = getPlace(id);
    if (!place) throw new HttpError(404, "Tempat tidak ditemukan.");
    return send(res, 200, place);
  }

  // POST /api/places/:id/ratings
  if (parts.length === 4 && parts[3] === "ratings" && method === "POST") {
    const body = await readJson(req);
    if (!getPlace(id)) throw new HttpError(404, "Tempat tidak ditemukan.");

    const rating = {
      name: text(body.name, 50, "Nama", { required: true }),
      polusi: stars(body.polusi, "polusi"),
      sampah: stars(body.sampah, "kebersihan"),
      kenyamanan: stars(body.kenyamanan, "kenyamanan"),
      comment: text(body.comment, 500, "Komentar"),
    };
    // Bintang keseluruhan = rata-rata tiga kriteria, dibulatkan.
    rating.stars = Math.round((rating.polusi + rating.sampah + rating.kenyamanan) / 3);
    return send(res, 201, createRating(id, rating));
  }

  throw new HttpError(404, "Alamat tidak ditemukan.");
}

const server = http.createServer(async (req, res) => {
  try {
    await handle(req, res);
  } catch (err) {
    if (err instanceof HttpError) {
      if (!res.headersSent) send(res, err.status, { error: err.message });
    } else {
      console.error("Galat tak terduga:", err);
      if (!res.headersSent) send(res, 500, { error: "Terjadi kesalahan di server." });
    }
  }
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `Port ${PORT} sudah dipakai. Matikan program lain yang memakai port itu ` +
        `(mungkin EcoRate yang masih menyala di terminal lain), lalu coba lagi.`
    );
  } else {
    console.error(err);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`Backend EcoRate menyala di http://${HOST}:${PORT}`);
});