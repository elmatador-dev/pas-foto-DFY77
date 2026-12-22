import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 120;
const MAX_BYTES = 8 * 1024 * 1024;
const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function POST(request: Request) {
  try {
    const key = process.env.OPENAI_API_KEY;
    if (!key) return NextResponse.json({ error: 'OPENAI_API_KEY belum diatur di file .env.local.' }, { status: 503 });
    const form = await request.formData();
    const photo = form.get('photo');
    const background = String(form.get('background') || 'merah');
    const outfit = String(form.get('outfit') || 'kemeja putih formal');
    if (!(photo instanceof File)) return NextResponse.json({ error: 'File foto tidak ditemukan.' }, { status: 400 });
    if (!allowed.has(photo.type)) return NextResponse.json({ error: 'Format foto harus JPG, PNG, atau WEBP.' }, { status: 400 });
    if (photo.size > MAX_BYTES) return NextResponse.json({ error: 'Ukuran foto maksimal 8 MB.' }, { status: 400 });
    if (!['merah', 'biru', 'putih'].includes(background)) return NextResponse.json({ error: 'Pilihan background tidak valid.' }, { status: 400 });
    if (!['kemeja putih formal', 'jas hitam dan kemeja putih', 'blazer formal gelap'].includes(outfit)) return NextResponse.json({ error: 'Pilihan pakaian tidak valid.' }, { status: 400 });

    const bytes = await photo.arrayBuffer();
    const blob = new Blob([bytes], { type: photo.type });
    const payload = new FormData();
    payload.append('model', process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.6-sunburst');
    payload.append('image', blob, photo.name || 'portrait.jpg');
    payload.append('quality', 'high');
    payload.append('size', '1024x1024');
    payload.append('prompt', `Edit the uploaded portrait into a realistic, professional Indonesian-style identity/passport photo. Preserve the person's exact identity and recognizable facial features: face shape, eyes, nose, mouth, skin tone, age appearance, and natural expression. Do not beautify, reshape, slim, age, de-age, or invent facial details. Keep the head facing forward, centered, with shoulders visible and natural proportions. Change only clothing to ${outfit}. Replace the background with a perfectly uniform solid ${background} background. Use soft, even studio lighting, realistic fabric texture, sharp focus, neutral expression, no accessories added, no text, no watermark, no border. The result must look like a genuine studio photograph, not an illustration.`);

    const upstream = await fetch('https://api.openai.com/v1/images/edits', {
      method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: payload, signal: AbortSignal.timeout(110_000)
    });
    const data = await upstream.json();
    if (!upstream.ok) {
      const message = data?.error?.message || 'Penyedia AI gagal memproses foto.';
      return NextResponse.json({ error: message }, { status: upstream.status === 429 ? 429 : 502 });
    }
    const image = data?.data?.[0]?.b64_json;
    if (!image) return NextResponse.json({ error: 'AI tidak mengembalikan gambar. Coba foto lain.' }, { status: 502 });
    return NextResponse.json({ image, mimeType: 'image/png' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error && error.name === 'TimeoutError' ? 'Pemrosesan terlalu lama. Silakan coba lagi.' : 'Terjadi kesalahan server saat memproses foto.';
    return NextResponse.json({ error: message }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
