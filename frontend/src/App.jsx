import { useEffect, useState } from "react";

export default function App() {
  const [tempat, setTempat] = useState(null); // null = masih memuat
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/places")
      .then((res) => res.json())
      .then(setTempat)
      .catch(() => setError("Tidak bisa terhubung ke backend. Sudah dinyalakan?"));
  }, []);

  return (
    <div style={{ fontFamily: "sans-serif", padding: 24 }}>
      <h1>🌿 EcoRate</h1>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      {!error && tempat === null && <p>Memuat...</p>}
      {tempat && <p>Terhubung ke backend. Jumlah tempat: {tempat.length}</p>}
      <ul>
        {tempat?.map((t) => (
          <li key={t.id}>
            {t.icon} {t.name} ({t.category})
          </li>
        ))}
      </ul>
    </div>
  );
}