
import { NextResponse } from 'next/server';
import { createHash } from 'crypto';

export const runtime = 'nodejs';
export const maxDuration = 120;

const MAX_BYTES = 8 * 1024 * 1024;
const allowed = new Set([
  'image/jpeg',
  'image/png',
  'image/webp'
]);

const MODEL = 'seedream-image-v5.0-flash';
const HELIPOD_URL = 'https://ai.helipod.io/v1/images/generations';

const outfits = [
  'kemeja putih formal',
  'jas hitam dan kemeja putih',
  'blazer formal gelap'
];

function sha1(value: string) {
  return createHash('sha1').update(value).digest('hex');
}

function makePrompt(background: string, outfit: string) {
  const colors: Record<string, string> = {
    merah: 'solid pure red',
    biru: 'solid pure blue',
    putih: 'solid pure white'
  };

  return `
Edit the provided reference photograph into a realistic,
professional Indonesian identity passport photograph.

IDENTITY PRESERVATION IS THE HIGHEST PRIORITY.

Preserve the exact recognizable identity of the person:
- Same face shape and facial proportions.
- Same eyes, eyebrows, nose and mouth.
- Same skin tone and natural facial details.
- Same apparent age and hairstyle.
- Do not replace the person with a different face.
- Do not beautify or reshape the face.

CLOTHING:
Change the clothing to: ${outfit}.
Make the clothing realistic, neat and professional.

BACKGROUND:
Replace the background with a perfectly uniform
${colors[background]} background.
No patterns, gradients, shadows or objects.

COMPOSITION:
- Front-facing head and shoulders.
- Person centered in the frame.
- Natural upright posture.
- Both shoulders visible.
- Professional studio lighting.
- Neutral natural expression.
- Photorealistic result.
- Sharp facial details.

Do not add text, logos, watermarks, borders or accessories.
The final result must look like a genuine studio passport photograph.
  `.trim();
}

async function uploadToCloudinary(
  photo: File,
  cloudName: string,
  apiKey: string,
  apiSecret: string
) {
  const timestamp = Math.floor(Date.now() / 1000);

  const signature = sha1(
  `folder=pas-foto-temporary&timestamp=${timestamp}${apiSecret}`
);

  const form = new FormData();

  form.append(
    'file',
    new Blob([await photo.arrayBuffer()], {
      type: photo.type
    }),
    photo.name || 'passport-photo'
  );

  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('signature', signature);
  form.append('folder', 'pas-foto-temporary');

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(30000)
    }
  );

  const data = await response.json();

  if (!response.ok || !data.secure_url || !data.public_id) {
    throw new Error(
      data?.error?.message || 'Gagal mengunggah foto ke Cloudinary.'
    );
  }

  return {
    url: data.secure_url as string,
    publicId: data.public_id as string
  };
}

async function deleteFromCloudinary(
  publicId: string,
  cloudName: string,
  apiKey: string,
  apiSecret: string
) {
  const timestamp = Math.floor(Date.now() / 1000);

  const signature = sha1(
    `public_id=${publicId}&timestamp=${timestamp}${apiSecret}`
  );

  const form = new FormData();

  form.append('public_id', publicId);
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('signature', signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`,
    {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(15000)
    }
  );

  const data = await response.json();

  if (!response.ok || data.result !== 'ok') {
    throw new Error('Cloudinary belum berhasil menghapus foto sementara.');
  }
}

export async function POST(request: Request) {
  let uploadedPublicId = '';

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const helipodKey = process.env.HELIPOD_API_KEY;

  try {
    if (!cloudName || !apiKey || !apiSecret) {
      return NextResponse.json({
        error: 'Konfigurasi Cloudinary belum lengkap di Netlify.'
      }, { status: 503 });
    }

    if (!helipodKey) {
      return NextResponse.json({
        error: 'HELIPOD_API_KEY belum diatur di Netlify.'
      }, { status: 503 });
    }

    const form = await request.formData();

    const photo = form.get('photo');
    const background = String(form.get('background') || 'merah');
    const outfit = String(form.get('outfit') || 'kemeja putih formal');

    if (!(photo instanceof File)) {
      return NextResponse.json({
        error: 'File foto tidak ditemukan.'
      }, { status: 400 });
    }

    if (!allowed.has(photo.type)) {
      return NextResponse.json({
        error: 'Format foto harus JPG, PNG, atau WEBP.'
      }, { status: 400 });
    }

    if (photo.size === 0 || photo.size > MAX_BYTES) {
      return NextResponse.json({
        error: 'Ukuran foto harus antara 1 byte sampai 8 MB.'
      }, { status: 400 });
    }

    if (!['merah', 'biru', 'putih'].includes(background)) {
      return NextResponse.json({
        error: 'Pilihan background tidak valid.'
      }, { status: 400 });
    }

    if (!outfits.includes(outfit)) {
      return NextResponse.json({
        error: 'Pilihan pakaian tidak valid.'
      }, { status: 400 });
    }

    // 1. Upload foto sementara ke Cloudinary.
    const uploaded = await uploadToCloudinary(
      photo,
      cloudName,
      apiKey,
      apiSecret
    );

    uploadedPublicId = uploaded.publicId;

    // 2. Kirim URL foto ke Helipod Seedream.
    const upstream = await fetch(HELIPOD_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${helipodKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: MODEL,
        prompt: makePrompt(background, outfit),
        images: [uploaded.url],
        size: '2048x2048',
        n: 1,
        response_format: 'url'
      }),
      signal: AbortSignal.timeout(105000)
    });

    let data = await upstream.json();

    if (!upstream.ok && upstream.status !== 202) {
      throw new Error(
        data?.error?.message ||
        data?.message ||
        'Helipod gagal memproses foto.'
      );
    }

    // 3. Periksa status jika proses masih berjalan.
    if (upstream.status === 202 || data?.status === 'processing') {
      if (!data?.id) {
        throw new Error('ID pemrosesan AI tidak ditemukan.');
      }

      const deadline = Date.now() + 85000;

      while (Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 3000));

        const statusResponse = await fetch(
          `${HELIPOD_URL}/${encodeURIComponent(data.id)}`,
          {
            headers: {
              Authorization: `Bearer ${helipodKey}`
            },
            signal: AbortSignal.timeout(15000)
          }
        );

        data = await statusResponse.json();

        if (!statusResponse.ok) {
          throw new Error('Gagal memeriksa status pemrosesan AI.');
        }

        if (data.status === 'succeeded') break;

        if (data.status === 'failed') {
          throw new Error(
            data?.error?.message || 'AI gagal menghasilkan foto.'
          );
        }
      }

      if (data.status !== 'succeeded') {
        throw new Error('Waktu pemrosesan AI habis. Silakan coba lagi.');
      }
    }

    if (data?.status === 'failed') {
      throw new Error(
        data?.error?.message || 'AI gagal menghasilkan foto.'
      );
    }

    // 4. Ambil gambar hasil AI.
    const generated = data?.data?.[0];

    if (!generated) {
      throw new Error('AI tidak mengembalikan hasil gambar.');
    }

    let imageBuffer: Buffer;
    let mimeType = 'image/png';

    if (generated.url) {
      const imageResponse = await fetch(generated.url, {
        signal: AbortSignal.timeout(20000)
      });

      if (!imageResponse.ok) {
        throw new Error('Gagal mengunduh hasil foto AI.');
      }

      mimeType =
        imageResponse.headers.get('content-type')?.split(';')[0] ||
        'image/png';

      imageBuffer = Buffer.from(
        await imageResponse.arrayBuffer()
      );
    } else if (generated.b64_json) {
      imageBuffer = Buffer.from(
        generated.b64_json,
        'base64'
      );
    } else {
      throw new Error('Format hasil gambar AI tidak dikenali.');
    }

    if (
      !imageBuffer.length ||
      imageBuffer.length > 15 * 1024 * 1024
    ) {
      throw new Error('Ukuran hasil gambar tidak valid.');
    }

    // 5. Kembalikan hasil foto ke website.
    return NextResponse.json({
      image: imageBuffer.toString('base64'),
      mimeType
    }, {
      headers: {
        'Cache-Control': 'no-store'
      }
    });

  } catch (error) {
    console.error('PAS FOTO AI ERROR:', error);

    const message =
      error instanceof Error && error.name === 'TimeoutError'
        ? 'Pemrosesan terlalu lama. Silakan coba lagi.'
        : error instanceof Error
          ? error.message
          : 'Terjadi kesalahan server.';

    return NextResponse.json({
      error: message
    }, {
      status: 500,
      headers: {
        'Cache-Control': 'no-store'
      }
    });

  } finally {
    // 6. Hapus foto asli dari Cloudinary.
    if (
      uploadedPublicId &&
      cloudName &&
      apiKey &&
      apiSecret
    ) {
      try {
        await deleteFromCloudinary(
          uploadedPublicId,
          cloudName,
          apiKey,
          apiSecret
        );
      } catch (cleanupError) {
        console.error(
          'Gagal menghapus foto sementara:',
          cleanupError
        );
      }
    }
  }
}
