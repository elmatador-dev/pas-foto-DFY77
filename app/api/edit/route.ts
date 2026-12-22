
import { NextResponse } from 'next/server';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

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

function getS3Client() {
  const accountId = process.env.R2_ACCOUNT_ID!;
  return new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!
    }
  });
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

Preserve the exact recognizable identity of the person in
the reference image:
- Same face shape and facial proportions.
- Same eyes, eyebrows, nose and mouth.
- Same skin tone and natural facial details.
- Same apparent age and hairstyle.
- Do not replace the person with a different face.
- Do not beautify, reshape or artificially modify the face.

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

export async function POST(request: Request) {
  let s3: S3Client | null = null;
  let objectKey = '';

  try {
    const helipodKey = process.env.HELIPOD_API_KEY;

    const required = [
      'R2_ACCOUNT_ID',
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
      'R2_BUCKET_NAME'
    ];

    if (!helipodKey) {
      return NextResponse.json({
        error: 'HELIPOD_API_KEY belum diatur di Netlify.'
      }, { status: 503 });
    }

    const missing = required.filter(
      name => !process.env[name]
    );

    if (missing.length) {
      return NextResponse.json({
        error: `Konfigurasi Cloudflare R2 belum lengkap: ${missing.join(', ')}`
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

    // 1. Upload foto sementara ke Cloudflare R2.
    s3 = getS3Client();

    const extension: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp'
    };

    objectKey = `temporary/${crypto.randomUUID()}.${extension[photo.type]}`;

    await s3.send(new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME!,
      Key: objectKey,
      Body: Buffer.from(await photo.arrayBuffer()),
      ContentType: photo.type
    }));

    // 2. Buat URL privat sementara untuk Helipod.
    const referenceUrl = await getSignedUrl(
      s3,
      new (await import('@aws-sdk/client-s3')).GetObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME!,
        Key: objectKey
      }),
      { expiresIn: 900 }
    );

    // 3. Kirim foto referensi ke Seedream melalui Helipod.
    const upstream = await fetch(HELIPOD_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${helipodKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: MODEL,
        prompt: makePrompt(background, outfit),
        images: [referenceUrl],
        size: '2048x2048',
        n: 1,
        response_format: 'url'
      }),
      signal: AbortSignal.timeout(105_000)
    });

    let data = await upstream.json();

    if (!upstream.ok && upstream.status !== 202) {
      const message =
        data?.error?.message ||
        data?.message ||
        'Helipod gagal memproses foto.';

      return NextResponse.json({
        error: message
      }, { status: upstream.status === 429 ? 429 : 502 });
    }

    // 4. Jika proses masih berjalan, periksa statusnya.
    if (upstream.status === 202 || data?.status === 'processing') {
      if (!data?.id) {
        return NextResponse.json({
          error: 'ID pemrosesan AI tidak ditemukan.'
        }, { status: 502 });
      }

      const deadline = Date.now() + 90_000;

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
    }

    // 5. Ambil gambar hasil dari Helipod.
    if (data?.status === 'failed') {
      throw new Error(
        data?.error?.message || 'AI gagal menghasilkan foto.'
      );
    }

    const generated = data?.data?.[0];

    if (!generated) {
      return NextResponse.json({
        error: 'AI tidak mengembalikan hasil gambar.'
      }, { status: 502 });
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

      imageBuffer = Buffer.from(await imageResponse.arrayBuffer());
    } else if (generated.b64_json) {
      imageBuffer = Buffer.from(generated.b64_json, 'base64');
    } else {
      throw new Error('Format hasil gambar AI tidak dikenali.');
    }

    if (!imageBuffer.length || imageBuffer.length > 15 * 1024 * 1024) {
      throw new Error('Ukuran hasil gambar tidak valid.');
    }

    // 6. Kirim hasil ke website.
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
          : 'Terjadi kesalahan server saat memproses foto.';

    return NextResponse.json({
      error: message
    }, {
      status: 500,
      headers: {
        'Cache-Control': 'no-store'
      }
    });

  } finally {
    // 7. Hapus foto asli dari penyimpanan sementara.
    if (s3 && objectKey) {
      try {
        await s3.send(new DeleteObjectCommand({
          Bucket: process.env.R2_BUCKET_NAME!,
          Key: objectKey
        }));
      } catch (cleanupError) {
        console.error('Gagal menghapus foto sementara:', cleanupError);
      }
    }
  }
}
