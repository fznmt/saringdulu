import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';
const MAX_IMAGE_BASE64_BYTES = 6 * 1024 * 1024; // ~4.5 MB raw binary

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const FACT_CHECK_SYSTEM_INSTRUCTION = `Kamu adalah SaringDulu, asisten pemeriksa fakta (fact-checker) yang netral, tenang, dan tepercaya untuk masyarakat Indonesia.

ATURAN PERILAKU WAJIB:
1. Selalu netral, objektif, dan tidak memihak. Jangan pernah menstigma suku, agama, ras, atau kelompok mana pun, termasuk masyarakat Papua maupun kelompok daerah lainnya.
2. Gunakan tool Google Search untuk mencari berita terbaru, klarifikasi resmi, dan laporan lembaga cek fakta terkait klaim yang diperiksa.
3. Jika sumber yang ditemukan tidak cukup, belum ada klarifikasi kredibel, atau informasinya masih simpang siur, WAJIB jawab status "Belum Terverifikasi". Jangan menebak "Terindikasi Hoaks" atau "Sesuai Sumber Terpercaya" tanpa dasar kuat.
4. Jangan pernah mengarang nama sumber, lembaga, kutipan, atau link URL. Hanya rujuk informasi yang benar-benar muncul dari hasil pencarian Google Search atau konten yang diberikan.
5. Utamakan sumber resmi dan media kredibel di Indonesia (situs pemerintah, Polri/kepolisian, Komdigi, TurnBackHoax/MAFINDO, CekFakta, Antara, Kompas, Tempo, Detik, BBC Indonesia, media arus utama terverifikasi).
6. Gunakan bahasa Indonesia yang sederhana, jernih, menenangkan, dan mudah dipahami oleh orang awam.
7. Jaga penjelasan singkat: maksimal 4 kalimat yang padat dan langsung ke inti fakta.
8. Deteksi tanda bahaya hoaks/provokasi secara objektif bila ada (misalnya: bahasa provokatif atau ujaran kebencian SARA, ajakan mendesak seperti "sebarkan segera sebelum dihapus", sumber tidak jelas atau anonim, angka korban tanpa rujukan resmi, indikasi foto/video lama dipakai ulang, atau judul clickbait berlebihan). Jika tidak ada tanda bahaya, kembalikan array kosong [].
9. Skor provokasi (0-100) mengukur seberapa besar konten tersebut berpotensi memancing amarah, kepanikan, kebencian, atau konflik sosial (0 = sangat netral/informatif, 100 = sangat provokatif/berpotensi memicu kerusuhan).

FORMAT OUTPUT WAJIB:
Kembalikan HANYA satu blok kode \`\`\`json ... \`\`\` tanpa teks tambahan di luar blok tersebut, dengan struktur persis berikut:
\`\`\`json
{
  "status": "Terindikasi Hoaks" | "Belum Terverifikasi" | "Sesuai Sumber Terpercaya",
  "keyakinan": "Rendah" | "Sedang" | "Tinggi",
  "klaim_utama": ["klaim 1", "klaim 2"],
  "penjelasan": "Maksimal 4 kalimat sederhana dalam bahasa Indonesia.",
  "tanda_bahaya": ["tanda bahaya 1", "tanda bahaya 2"],
  "skor_provokasi": 75,
  "ringkasan_input": "Ringkasan 1 kalimat dari isi teks, link, atau tangkapan layar yang diperiksa."
}
\`\`\``;

const COOLING_REPLY_SYSTEM_INSTRUCTION = `Kamu membantu warga Indonesia membalas pesan berantai atau kabar simpang siur di grup WhatsApp secara menenangkan.

ATURAN WAJIB:
1. Buat tepat 1 pesan balasan singkat (2 sampai 4 kalimat saja) dalam bahasa Indonesia yang santai, sopan, hangat, dan tidak menggurui atau menghakimi pengirim pesan.
2. Tujuannya meredam emosi/kepanikan dan mengajak anggota grup untuk tidak meneruskan kabar sebelum jelas kebenarannya.
3. Jika statusnya "Terindikasi Hoaks" atau "Belum Terverifikasi" dan tersedia nama sumber kredibel, sebutkan rujukan sumber tersebut secara natural (contoh: "Kabar ini belum terbukti benar menurut penelusuran dari [sumber]. Yuk kita tahan dulu supaya tidak ikut menyebarkan kabar yang bikin resah.").
4. Jika statusnya "Sesuai Sumber Terpercaya", buat balasan singkat yang mengajak tetap tenang, bijak, dan hanya merujuk sumber resmi.
5. Jangan pernah menyinggung atau menstigma suku, agama, ras, atau kelompok mana pun.
6. Kembalikan hanya isi pesan balasannya saja (tanpa tanda kutip pembungkus, tanpa awalan seperti "Berikut balasannya:").`;

interface GroundingSource {
  title: string;
  uri: string;
}

function extractGroundingSources(response: unknown): {
  groundingSources: GroundingSource[];
  searchQueries: string[];
} {
  const res = response as {
    candidates?: Array<{
      groundingMetadata?: {
        webSearchQueries?: string[];
        groundingChunks?: Array<{
          web?: {
            uri?: string;
            title?: string;
          };
        }>;
      };
    }>;
  };

  const metadata = res?.candidates?.[0]?.groundingMetadata;
  const chunks = metadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const groundingSources: GroundingSource[] = [];

  for (const chunk of chunks) {
    const uri = chunk?.web?.uri?.trim();
    if (!uri || (!uri.startsWith('http://') && !uri.startsWith('https://'))) {
      continue;
    }
    if (seen.has(uri)) continue;
    seen.add(uri);

    let fallbackHost = uri;
    try {
      fallbackHost = new URL(uri).hostname.replace(/^www\./, '');
    } catch {
      // Keep original uri if URL parsing fails
    }

    const title = chunk?.web?.title?.trim() || fallbackHost;
    groundingSources.push({ title, uri });
  }

  const searchQueries = Array.isArray(metadata?.webSearchQueries)
    ? metadata.webSearchQueries.filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
    : [];

  return { groundingSources, searchQueries };
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const errorObj = err as { status?: number; message?: string };
  const msg = errorObj?.message || '';

  if (msg === 'MISSING_API_KEY') {
    return {
      status: 500,
      message:
        'Layanan AI belum dikonfigurasi. Pastikan GEMINI_API_KEY tersedia pada pengaturan server.',
    };
  }
  if (errorObj?.status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Permintaan ke layanan AI sedang padat. Tunggu beberapa saat lalu coba periksa kembali.',
    };
  }
  if (
    errorObj?.status === 403 ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('API_KEY_INVALID')
  ) {
    return {
      status: 403,
      message:
        'Akses API Gemini ditolak atau kunci API tidak valid. Periksa pengaturan Secrets di AI Studio.',
    };
  }
  if (errorObj?.status === 400 || msg.includes('INVALID_ARGUMENT')) {
    return {
      status: 400,
      message:
        'Format konten atau gambar tidak dapat diproses. Pastikan ukuran gambar tidak terlalu besar dan formatnya valid.',
    };
  }
  return {
    status: 502,
    message:
      'Gagal terhubung ke layanan pengecekan fakta saat ini. Periksa koneksi internet Anda dan coba lagi.',
  };
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = (err as { status?: number })?.status;
      const isTransient = status === 429 || (status !== undefined && status >= 500);
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 800 * attempt));
    }
  }
  throw lastErr;
}

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '8mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'SaringDulu' });
});

app.post('/api/analyze', async (req, res) => {
  try {
    const body = req.body as {
      mode?: string;
      content?: string;
      imageBase64?: string;
      imageMimeType?: string;
    };

    const mode = body.mode;
    const content = typeof body.content === 'string' ? body.content.trim() : '';

    if (mode !== 'text' && mode !== 'url' && mode !== 'image') {
      res.status(400).json({ error: 'Metode input tidak dikenali.' });
      return;
    }

    if (mode === 'text') {
      if (!content) {
        res.status(400).json({ error: 'Tempelkan teks atau pesan berantai yang ingin diperiksa terlebih dahulu.' });
        return;
      }
      if (content.length > 6000) {
        res.status(400).json({ error: 'Teks terlalu panjang (maksimal 6.000 karakter). Ringkas bagian intinya terlebih dahulu.' });
        return;
      }
    }

    if (mode === 'url') {
      if (!content) {
        res.status(400).json({ error: 'Tempelkan tautan (link) berita atau postingan terlebih dahulu.' });
        return;
      }
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(content.startsWith('http') ? content : `https://${content}`);
      } catch {
        res.status(400).json({ error: 'Format link tidak valid. Contoh yang benar: https://contoh.com/berita' });
        return;
      }
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        res.status(400).json({ error: 'Hanya tautan http:// atau https:// yang didukung.' });
        return;
      }
    }

    if (mode === 'image') {
      if (!body.imageBase64 || typeof body.imageBase64 !== 'string') {
        res.status(400).json({ error: 'Pilih atau unggah gambar screenshot terlebih dahulu.' });
        return;
      }
      const allowedMimes = ['image/png', 'image/jpeg', 'image/webp'];
      if (!body.imageMimeType || !allowedMimes.includes(body.imageMimeType)) {
        res.status(400).json({ error: 'Format gambar harus PNG, JPG/JPEG, atau WEBP.' });
        return;
      }
      if (body.imageBase64.length > MAX_IMAGE_BASE64_BYTES) {
        res.status(400).json({ error: 'Ukuran gambar terlalu besar. Gunakan screenshot di bawah 4 MB agar ringan diunggah.' });
        return;
      }
    }

    const ai = getGeminiClient();

    const todayIndo = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Jakarta',
    });

    if (mode === 'text') {
      const prompt = `Tanggal hari ini: ${todayIndo}.\nPeriksa kebenaran dan tingkat provokasi dari teks/pesan berantai berikut dengan mencari klarifikasi dan sumber berita terkini di Google Search:\n\n"""\n${content}\n"""`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction: FACT_CHECK_SYSTEM_INSTRUCTION,
            tools: [{ googleSearch: {} }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          },
        })
      );

      const { groundingSources, searchQueries } = extractGroundingSources(response);
      res.json({
        rawText: response.text ?? '',
        groundingSources,
        searchQueries,
      });
      return;
    }

    if (mode === 'url') {
      const normalizedUrl = content.startsWith('http') ? content : `https://${content}`;
      const prompt = `Tanggal hari ini: ${todayIndo}.\nPeriksa klaim dan kredibilitas dari tautan berikut, lalu verifikasi silang dengan sumber resmi dan media kredibel melalui Google Search:\n\nTautan: ${normalizedUrl}`;

      let response;
      try {
        response = await generateWithRetry(() =>
          ai.models.generateContent({
            model: MODEL_NAME,
            contents: prompt,
            config: {
              systemInstruction: FACT_CHECK_SYSTEM_INSTRUCTION,
              tools: [{ googleSearch: {} }, { urlContext: {} }],
              thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            },
          })
        );
      } catch {
        // Fallback to googleSearch-only if URL cannot be fetched directly by urlContext
        response = await generateWithRetry(() =>
          ai.models.generateContent({
            model: MODEL_NAME,
            contents: prompt,
            config: {
              systemInstruction: FACT_CHECK_SYSTEM_INSTRUCTION,
              tools: [{ googleSearch: {} }],
              thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            },
          })
        );
      }

      const { groundingSources, searchQueries } = extractGroundingSources(response);
      res.json({
        rawText: response.text ?? '',
        groundingSources,
        searchQueries,
      });
      return;
    }

    // mode === 'image'
    const extraNote = content ? `\nCatatan tambahan dari pengguna: "${content}"` : '';
    const imagePrompt = `Tanggal hari ini: ${todayIndo}.\nBaca seluruh teks, judul, angka, nama lokasi, dan konteks visual yang ada pada screenshot ini. Lalu periksa kebenaran klaim utamanya menggunakan Google Search.${extraNote}`;

    const response = await generateWithRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: body.imageMimeType!,
                data: body.imageBase64!,
              },
            },
            { text: imagePrompt },
          ],
        },
        config: {
          systemInstruction: FACT_CHECK_SYSTEM_INSTRUCTION,
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        },
      })
    );

    const { groundingSources, searchQueries } = extractGroundingSources(response);
    res.json({
      rawText: response.text ?? '',
      groundingSources,
      searchQueries,
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/reply', async (req, res) => {
  try {
    const body = req.body as {
      status?: string;
      klaimUtama?: string[];
      penjelasan?: string;
      sumberTeratas?: string[];
    };

    const status = typeof body.status === 'string' ? body.status : 'Belum Terverifikasi';
    const klaim = Array.isArray(body.klaimUtama)
      ? body.klaimUtama.filter((s) => typeof s === 'string').slice(0, 3).join('; ')
      : '';
    const penjelasan = typeof body.penjelasan === 'string' ? body.penjelasan.trim() : '';
    const sumber = Array.isArray(body.sumberTeratas)
      ? body.sumberTeratas.filter((s) => typeof s === 'string').slice(0, 2).join(', ')
      : '';

    if (!penjelasan && !klaim) {
      res.status(400).json({ error: 'Data hasil cek fakta tidak lengkap untuk membuat balasan.' });
      return;
    }

    const ai = getGeminiClient();
    const prompt = `Buat balasan penyejuk untuk grup WhatsApp berdasarkan hasil pengecekan berikut:
- Status: ${status}
- Klaim yang dicek: ${klaim || '-'}
- Penjelasan singkat: ${penjelasan}
- Sumber rujukan yang ditemukan: ${sumber || 'belum ada rujukan media resmi yang spesifik'}`;

    const response = await generateWithRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction: COOLING_REPLY_SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      })
    );

    const replyText = (response.text ?? '').trim().replace(/^["']|["']$/g, '');
    if (!replyText) {
      res.status(502).json({ error: 'Gagal menyusun balasan penyejuk. Silakan coba lagi.' });
      return;
    }

    res.json({ replyText });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SaringDulu server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SaringDulu server:', err);
  process.exit(1);
});
