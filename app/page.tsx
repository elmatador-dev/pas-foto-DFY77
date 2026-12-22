
'use client';
import { useEffect, useState } from 'react';

type Result = { image: string; mimeType: string };

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [background, setBackground] = useState('merah');
  const [outfit, setOutfit] = useState('kemeja putih formal');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [preview, setPreview] = useState('');

  useEffect(() => {
    if (!file) {
      setPreview('');
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function createPhoto() {
    if (!file) {
      setError('Pilih foto terlebih dahulu.');
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);

    try {
      const form = new FormData();
      form.append('photo', file);
      form.append('background', background);
      form.append('outfit', outfit);

      const response = await fetch('/api/edit', {
        method: 'POST',
        body: form
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Pemrosesan gagal.');
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Terjadi kesalahan.');
    } finally {
      setBusy(false);
    }
  }

  function download() {
    if (!result) return;
    const a = document.createElement('a');
    a.href = `data:${result.mimeType};base64,${result.image}`;
    a.download = 'pas-foto-digitalforyou77.png';
    a.click();
  }

  return (
    <main className="shell">
      <header className="top">
        <div className="brandmark">DF<span>77</span></div>
        <div>
          <strong>PAS FOTO</strong>
          <small>DIGITALFORYOU77</small>
        </div>
      </header>

      <section className="hero">
        <div className="eyebrow">PAS FOTO DIGITAL, LEBIH PRAKTIS</div>
        <h1>Selfie biasa.<br /><em>Pas foto formal.</em></h1>
        <p>Unggah foto, pilih gaya, dan biarkan AI membantu menyiapkan tampilan pas foto Anda.</p>
      </section>

      <section className="workspace">
        <div className="panel upload-panel">
          <div className="step">01 <span>UNGGAH FOTO</span></div>
          <h2>Mulai dari selfie terbaikmu</h2>
          <p className="muted">Gunakan foto wajah yang jelas, menghadap kamera, dengan pencahayaan cukup.</p>

          <label className="dropzone">
            {preview ? (
              <img src={preview} alt="Pratinjau foto asli" />
            ) : (
              <>
                <div className="uploadicon">↑</div>
                <b>Pilih foto dari perangkat</b>
                <span>JPG, PNG atau WEBP · Maksimal 8 MB</span>
              </>
            )}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={e => {
                setFile(e.target.files?.[0] || null);
                setResult(null);
                setError('');
              }}
              hidden
            />
          </label>

          {file && (
            <div className="fileline">
              ✓ {file.name}
              <button onClick={() => {
                setFile(null);
                setResult(null);
              }}>Hapus</button>
            </div>
          )}
        </div>

        <div className="panel options-panel">
          <div className="step">02 <span>ATUR TAMPILAN</span></div>
          <h2>Pilih pas foto</h2>

          <label className="fieldlabel">WARNA LATAR</label>
          <div className="swatches">
            {[['merah', '#d92d3b'], ['biru', '#2867c7'], ['putih', '#fff']].map(([v, c]) => (
              <button
                key={v}
                className={`swatch ${background === v ? 'selected' : ''}`}
                onClick={() => setBackground(v)}
              >
                <i style={{ background: c }} />
                {v[0].toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>

          <label className="fieldlabel">PAKAIAN</label>
          <select value={outfit} onChange={e => setOutfit(e.target.value)}>
            <option>kemeja putih formal</option>
            <option>jas hitam dan kemeja putih</option>
            <option>blazer formal gelap</option>
          </select>

          <div className="notice">
            AI akan berusaha mempertahankan identitas wajah. Hasil tetap perlu diperiksa sebelum digunakan untuk dokumen resmi.
          </div>

          <button
            className="primary"
            disabled={!file || busy}
            onClick={createPhoto}
          >
            {busy ? 'Sedang memproses…' : 'Buat pas foto dengan AI →'}
          </button>

          {error && <p className="error">{error}</p>}
          <p className="tiny">Demo MVP: pembayaran dan unduhan berbayar belum diaktifkan.</p>
        </div>
      </section>

      {result && (
        <section className="panel result">
          <div className="step">03 <span>HASIL AI</span></div>
          <h2>Periksa hasil pas fotomu</h2>
          <img
            className="resultimg"
            src={`data:${result.mimeType};base64,${result.image}`}
            alt="Hasil pas foto AI"
          />
          <div className="actions">
            <button className="primary" onClick={download}>Unduh hasil PNG ↓</button>
            <button className="secondary" onClick={() => setResult(null)}>Buat variasi lain</button>
          </div>
        </section>
      )}

      <footer>
        © 2026 PAS FOTO DIGITALFORYOU77 · Foto diproses untuk permintaan Anda. Jangan unggah foto orang lain tanpa izin.
      </footer>
    </main>
  );
}
