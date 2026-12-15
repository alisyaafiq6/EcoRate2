// Database EcoRate: SQLite, satu file (ecorate.db) di folder backend.
// File dibuat otomatis saat pertama kali dipakai.

import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const file = process.env.DB_FILE || path.join(here, "ecorate.db");

export const db = new DatabaseSync(file);

db.exec(`
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS places (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE COLLATE NOCASE,
    icon        TEXT NOT NULL,
    category    TEXT NOT NULL,
    description TEXT NOT NULL,
    created_at  TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ratings (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    place_id   INTEGER NOT NULL REFERENCES places(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    polusi     INTEGER NOT NULL CHECK (polusi     BETWEEN 1 AND 5),
    sampah     INTEGER NOT NULL CHECK (sampah     BETWEEN 1 AND 5),
    kenyamanan INTEGER NOT NULL CHECK (kenyamanan BETWEEN 1 AND 5),
    stars      INTEGER NOT NULL CHECK (stars      BETWEEN 1 AND 5),
    comment    TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_ratings_place ON ratings(place_id);
`);

// Tanda "?" = prepared statement: isi dari pengguna tidak pernah
// disusun langsung menjadi perintah SQL, jadi aman dari SQL injection.
const selectPlaces = db.prepare(
  `SELECT id, name, icon, category, description, created_at AS createdAt
   FROM places ORDER BY id DESC`
);
const selectPlace = db.prepare(
  `SELECT id, name, icon, category, description, created_at AS createdAt
   FROM places WHERE id = ?`
);
const selectPlaceByName = db.prepare(`SELECT id FROM places WHERE name = ?`);
const selectRatings = db.prepare(
  `SELECT id, place_id AS placeId, name, polusi, sampah, kenyamanan, stars,
          comment, created_at AS createdAt
   FROM ratings ORDER BY id DESC`
);
const selectRatingsOfPlace = db.prepare(
  `SELECT id, place_id AS placeId, name, polusi, sampah, kenyamanan, stars,
          comment, created_at AS createdAt
   FROM ratings WHERE place_id = ? ORDER BY id DESC`
);
const insertPlace = db.prepare(
  `INSERT INTO places (name, icon, category, description, created_at)
   VALUES (?, ?, ?, ?, ?)`
);
const insertRating = db.prepare(
  `INSERT INTO ratings
     (place_id, name, polusi, sampah, kenyamanan, stars, comment, created_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
);

// Semua tempat, masing-masing membawa daftar rating (terbaru di atas).
export function listPlaces() {
  const byPlace = new Map();
  for (const r of selectRatings.all()) {
    if (!byPlace.has(r.placeId)) byPlace.set(r.placeId, []);
    byPlace.get(r.placeId).push(r);
  }
  return selectPlaces.all().map((p) => ({ ...p, ratings: byPlace.get(p.id) || [] }));
}

export function getPlace(id) {
  const place = selectPlace.get(id);
  if (!place) return null;
  return { ...place, ratings: selectRatingsOfPlace.all(id) };
}

export function placeNameExists(name) {
  return Boolean(selectPlaceByName.get(name));
}

export function createPlace({ name, icon, category, description }) {
  const result = insertPlace.run(name, icon, category, description, new Date().toISOString());
  return getPlace(Number(result.lastInsertRowid));
}

export function createRating(placeId, r) {
  insertRating.run(
    placeId,
    r.name,
    r.polusi,
    r.sampah,
    r.kenyamanan,
    r.stars,
    r.comment,
    new Date().toISOString()
  );
  return getPlace(placeId);
}