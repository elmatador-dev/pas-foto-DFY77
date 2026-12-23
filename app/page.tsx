'use client';
import { useEffect, useState } from 'react';

type Result = { image: string; mimeType: string };

const PRINT_SIZES: Record<string, { width: number; height: number }> = {
  '2x3': { width: 236, height: 354 },
  '3x4': { width: 354, height: 472 },
  '4x6': { width: 472, height: 709 },
};

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [background, setBackground] = useState('merah');
  const [outfit, setOutfit] = useState('kemeja putih formal');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [preview, setPreview] = useState('');
  const [printSize, setPrintSize] = useState('3x4');
  const [downloadFormat, setDownloadFormat] = useState<'png' | 'jpg'>('png');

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
        body: form,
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

  async function download() {
    if (!result) return;

    const size = PRINT_SIZES[printSize];
    if (!size) {
      setError('Pilih ukuran cetak terlebih dahulu.');
      return;
    }

    setError('');
    try {
      const img = new Image();
      img.src = `data:${result.mimeType};base64,${result.image}`;

      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Gagal membaca foto hasil AI.'));
      });

      const canvas = document.createElement('canvas');
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Browser tidak dapat menyiapkan gambar.');

      // Crop dari tengah agar rasio sesuai ukuran cetak yang dipilih.
      const targetRatio = size.width / size.height;
      const sourceRatio = img.width / img.height;
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;

      if (sourceRatio > targetRatio) {
        sw = img.height * targetRatio;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width / targetRatio;
        sy = (img.height - sh) / 2;
      }

      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size.width, size.height);

      const mimeType = downloadFormat === 'jpg' ? 'image/jpeg' : 'image/png';
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (value) => {
            if (value) resolve(value);
            else reject(new Error('Gagal membuat file gambar.'));
          },
          mimeType,
          downloadFormat === 'jpg' ? 0.92 : undefined
        );
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `pas-foto-${printSize}-digitalforyou77.${downloadFormat}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal mengunduh foto.');
    }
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
                setError('');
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
                type="button"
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

          <button className="primary" disabled={!file || busy} onClick={createPhoto} type="button">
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

          <div className="print-options">
            <label className="fieldlabel" htmlFor="print-size">PILIH UKURAN CETAK</label>
            <select id="print-size" value={printSize} onChange={e => setPrintSize(e.target.value)}>
              <option value="2x3">2 × 3 cm</option>
              <option value="3x4">3 × 4 cm</option>
              <option value="4x6">4 × 6 cm</option>
            </select>

            <label className="fieldlabel" htmlFor="download-format">FORMAT FILE</label>
            <select
              id="download-format"
              value={downloadFormat}
              onChange={e => setDownloadFormat(e.target.value as 'png' | 'jpg')}
            >
              <option value="png">PNG — kualitas maksimal</option>
              <option value="jpg">JPG — ukuran file lebih ringan</option>
            </select>

            <p className="tiny">
              File dibuat dengan rasio ukuran pilihan dan target sekitar 300 DPI. Periksa crop sebelum dicetak.
            </p>
          </div>

          <div className="actions">
            <button className="primary" onClick={download} type="button">
              Unduh {downloadFormat.toUpperCase()} sesuai ukuran ↓
            </button>
            <button className="secondary" onClick={() => {
              setResult(null);
              setError('');
            }}>Buat variasi lain</button>
          </div>
          {error && <p className="error">{error}</p>}
        </section>
      )}

      <footer>
        © 2026 PAS FOTO DIGITALFORYOU77 · Foto diproses untuk permintaan Anda. Jangan unggah foto orang lain tanpa izin.
      </footer>
    </main>
  );
}
