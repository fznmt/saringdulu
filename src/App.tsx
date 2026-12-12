import { useRef, useState } from 'react';
import {
  AlertCircle,
  FileText,
  ImagePlus,
  Link2,
  Loader2,
  SearchCheck,
  X,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { ResultCard } from './components/ResultCard.tsx';
import { SupportPanels } from './components/SupportPanels.tsx';
import { QUICK_EXAMPLES } from './data/examples.ts';
import type {
  AnalysisResult,
  AnalyzeApiResponse,
  HistoryItem,
  InputMode,
} from './types.ts';
import { parseAnalysisResponse } from './utils/parseAnalysis.ts';
import {
  clearHistoryStorage,
  loadHistory,
  saveHistoryItem,
} from './utils/storage.ts';

const MAX_IMAGE_FILE_BYTES = 4 * 1024 * 1024; // 4 MB
const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

function readFileAsBase64(file: File): Promise<{ base64: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== 'string') {
        reject(new Error('Gagal membaca berkas gambar.'));
        return;
      }
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Format gambar tidak valid.'));
        return;
      }
      resolve({
        base64: dataUrl.slice(commaIdx + 1),
        previewUrl: dataUrl,
      });
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const prefersReducedMotion = useReducedMotion();
  const resultSectionRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<InputMode>('text');
  const [textInput, setTextInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [imageCaption, setImageCaption] = useState('');
  const [imageData, setImageData] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
    fileName: string;
    fileSizeKb: number;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());

  function handleTabChange(nextMode: InputMode) {
    setMode(nextMode);
    setErrorMsg(null);
  }

  function handleSelectExample(text: string) {
    setMode('text');
    setTextInput(text);
    setErrorMsg(null);
  }

  async function handleFileSelect(file: File | undefined | null) {
    if (!file) return;
    setErrorMsg(null);

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setErrorMsg('Format gambar belum didukung. Gunakan screenshot PNG, JPG, atau WEBP.');
      return;
    }

    if (file.size > MAX_IMAGE_FILE_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      setErrorMsg(
        `Ukuran gambar (${sizeMb} MB) terlalu besar. Pilih atau potong screenshot di bawah 4 MB agar cepat diproses.`
      );
      return;
    }

    try {
      const { base64, previewUrl } = await readFileAsBase64(file);
      setImageData({
        base64,
        mimeType: file.type,
        previewUrl,
        fileName: file.name,
        fileSizeKb: Math.max(1, Math.round(file.size / 1024)),
      });
    } catch {
      setErrorMsg('Gagal membaca file gambar. Coba unggah screenshot lain.');
    }
  }

  function clearImage() {
    setImageData(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  async function handleAnalyze(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (mode === 'text') {
      if (!textInput.trim()) {
        setErrorMsg('Tempelkan teks atau pesan berantai yang ingin Anda cek terlebih dahulu.');
        return;
      }
      if (textInput.trim().length > 6000) {
        setErrorMsg('Teks melebihi batas 6.000 karakter. Ringkas bagian intinya terlebih dahulu.');
        return;
      }
    }

    if (mode === 'url') {
      const trimmedUrl = urlInput.trim();
      if (!trimmedUrl) {
        setErrorMsg('Tempelkan tautan (link) berita atau postingan terlebih dahulu.');
        return;
      }
      try {
        const parsed = new URL(
          trimmedUrl.startsWith('http://') || trimmedUrl.startsWith('https://')
            ? trimmedUrl
            : `https://${trimmedUrl}`
        );
        if (!parsed.hostname.includes('.')) {
          throw new Error('Invalid host');
        }
      } catch {
        setErrorMsg('Link tampak belum lengkap. Contoh format yang benar: https://kompas.com/...');
        return;
      }
    }

    if (mode === 'image' && !imageData) {
      setErrorMsg('Unggah screenshot pesan atau postingan yang ingin dicek terlebih dahulu.');
      return;
    }

    setIsLoading(true);
    setResult(null);

    try {
      const payload =
        mode === 'text'
          ? { mode: 'text', content: textInput.trim() }
          : mode === 'url'
          ? { mode: 'url', content: urlInput.trim() }
          : {
              mode: 'image',
              content: imageCaption.trim(),
              imageBase64: imageData!.base64,
              imageMimeType: imageData!.mimeType,
            };

      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as AnalyzeApiResponse & { error?: string };

      if (!response.ok) {
        throw new Error(
          data.error || 'Terjadi kendala saat memeriksa konten. Silakan coba lagi.'
        );
      }

      const fallbackSummary =
        mode === 'text'
          ? textInput.trim().slice(0, 140)
          : mode === 'url'
          ? urlInput.trim()
          : `Screenshot: ${imageData?.fileName || 'gambar'}`;

      const parsedResult = parseAnalysisResponse(
        data.rawText || '',
        Array.isArray(data.groundingSources) ? data.groundingSources : [],
        fallbackSummary
      );

      setResult(parsedResult);

      const previewText =
        mode === 'text'
          ? textInput.trim().slice(0, 120)
          : mode === 'url'
          ? urlInput.trim()
          : parsedResult.ringkasanInput || `Screenshot (${imageData?.fileName})`;

      const nextHistory = saveHistoryItem({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        mode,
        previewText,
        checkedAt: new Date().toISOString(),
        result: parsedResult,
      });
      setHistory(nextHistory);

      requestAnimationFrame(() => {
        resultSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.';
      setErrorMsg(message);
    } finally {
      setIsLoading(false);
    }
  }

  function handleSelectHistory(item: HistoryItem) {
    setResult(item.result);
    setErrorMsg(null);
    requestAnimationFrame(() => {
      resultSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function handleClearHistory() {
    clearHistoryStorage();
    setHistory([]);
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0 shadow-xs"
              aria-hidden="true"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="w-6 h-6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </div>
            <div className="min-w-0">
              <span className="block text-lg sm:text-xl font-bold tracking-tight text-slate-900 leading-tight">
                SaringDulu
              </span>
              <span className="block text-xs sm:text-sm text-blue-700 font-medium leading-tight">
                Saring sebelum sharing.
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Single-Page Content */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8">
        {/* Intro */}
        <section className="space-y-2 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
            Periksa pesan berantai sebelum diteruskan
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Tempelkan teks pesan WhatsApp, tautan berita, atau unggah screenshot. SaringDulu mencocokkan klaim dengan sumber tepercaya dan mendeteksi narasi provokatif.
          </p>
        </section>

        {/* Input Card */}
        <section
          aria-label="Formulir Pemeriksaan Konten"
          className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 sm:p-6 space-y-5"
        >
          {/* 3 Input Tabs */}
          <div
            role="tablist"
            aria-label="Pilih cara memasukkan konten"
            className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'text'}
              onClick={() => handleTabChange('text')}
              className={`min-h-[44px] px-2 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'text'
                  ? 'bg-white text-blue-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Teks / Pesan</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'url'}
              onClick={() => handleTabChange('url')}
              className={`min-h-[44px] px-2 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'url'
                  ? 'bg-white text-blue-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Link2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Link Berita</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'image'}
              onClick={() => handleTabChange('image')}
              className={`min-h-[44px] px-2 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'image'
                  ? 'bg-white text-blue-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ImagePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Screenshot</span>
            </button>
          </div>

          <form onSubmit={handleAnalyze} className="space-y-4">
            {/* Tab 1: Text */}
            {mode === 'text' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="hoax-text-input"
                    className="text-sm font-semibold text-slate-800"
                  >
                    Tempel teks atau pesan berantai
                  </label>
                  {textInput.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTextInput('')}
                      className="text-xs font-medium text-slate-500 hover:text-slate-800 px-2 py-1 rounded-md hover:bg-slate-100 cursor-pointer"
                    >
                      Bersihkan
                    </button>
                  )}
                </div>
                <textarea
                  id="hoax-text-input"
                  rows={5}
                  value={textInput}
                  onChange={(e) => {
                    setTextInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Contoh: Tempel pesan forward dari grup WhatsApp atau unggahan media sosial di sini..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm sm:text-[15px] text-slate-900 placeholder:text-slate-400 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                />
                <div className="flex justify-end">
                  <span className="text-xs text-slate-400 font-mono tabular-nums">
                    {textInput.length} / 6000
                  </span>
                </div>
              </div>
            )}

            {/* Tab 2: URL */}
            {mode === 'url' && (
              <div className="space-y-2">
                <label
                  htmlFor="hoax-url-input"
                  className="block text-sm font-semibold text-slate-800"
                >
                  Tempel link berita atau postingan
                </label>
                <div className="relative">
                  <input
                    id="hoax-url-input"
                    type="text"
                    inputMode="url"
                    value={urlInput}
                    onChange={(e) => {
                      setUrlInput(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="https://contoh-berita.com/judul-artikel"
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 py-3 pr-10 text-sm sm:text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                  />
                  {urlInput && (
                    <button
                      type="button"
                      onClick={() => setUrlInput('')}
                      aria-label="Hapus link"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  Link akan diperiksa isinya dan dicocokkan dengan pemberitaan media arus utama serta situs cek fakta.
                </p>
              </div>
            )}

            {/* Tab 3: Image Screenshot */}
            {mode === 'image' && (
              <div className="space-y-3">
                <span className="block text-sm font-semibold text-slate-800">
                  Upload screenshot (PNG, JPG, atau WEBP, maks. 4 MB)
                </span>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handleFileSelect(e.target.files?.[0])}
                  className="sr-only"
                  id="screenshot-file-input"
                />

                {!imageData ? (
                  <label
                    htmlFor="screenshot-file-input"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleFileSelect(e.dataTransfer.files?.[0]);
                    }}
                    className="flex flex-col items-center justify-center gap-2 min-h-[148px] rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50/70 hover:bg-blue-50/40 px-4 py-6 text-center transition-colors cursor-pointer"
                  >
                    <ImagePlus className="w-8 h-8 text-blue-700" aria-hidden="true" />
                    <span className="text-sm font-semibold text-slate-800">
                      Pilih gambar dari galeri atau seret ke sini
                    </span>
                    <span className="text-xs text-slate-500">
                      AI akan membaca teks dan konteks di dalam tangkapan layar
                    </span>
                  </label>
                ) : (
                  <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-3">
                    <div className="flex items-start gap-3">
                      <img
                        src={imageData.previewUrl}
                        alt="Pratinjau screenshot yang akan diperiksa"
                        className="w-20 h-20 sm:w-24 sm:h-24 object-cover rounded-lg border border-slate-200 bg-white shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-sm font-semibold text-slate-800 truncate">
                          {imageData.fileName}
                        </p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          {imageData.fileSizeKb} KB
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <label
                            htmlFor="screenshot-file-input"
                            className="inline-flex items-center min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold text-blue-800 bg-white border border-blue-200 hover:bg-blue-50 cursor-pointer"
                          >
                            Ganti Gambar
                          </label>
                          <button
                            type="button"
                            onClick={clearImage}
                            className="inline-flex items-center min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="image-caption-input"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Konteks tambahan (opsional)
                  </label>
                  <input
                    id="image-caption-input"
                    type="text"
                    value={imageCaption}
                    onChange={(e) => setImageCaption(e.target.value)}
                    placeholder="Misal: Disebut terjadi di Jayapura kemarin sore..."
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                  />
                </div>
              </div>
            )}

            {/* Quick Examples */}
            <div className="pt-1 space-y-2">
              <p className="text-xs font-medium text-slate-500">
                Coba contoh cepat:
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_EXAMPLES.map((example) => (
                  <button
                    key={example.id}
                    type="button"
                    onClick={() => handleSelectExample(example.text)}
                    title={example.shortDesc}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium text-blue-800 bg-blue-50/80 hover:bg-blue-100 border border-blue-200/80 transition-colors text-left cursor-pointer"
                  >
                    {example.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Error Alert */}
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-900 rounded-xl px-4 py-3 text-sm"
              >
                <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="leading-relaxed">{errorMsg}</p>
              </div>
            )}

            {/* Submit Action */}
            <div className="pt-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 active:scale-[0.99] text-white font-semibold text-sm sm:text-[15px] inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                    <span>Sedang mengecek sumber...</span>
                  </>
                ) : (
                  <>
                    <SearchCheck className="w-5 h-5" aria-hidden="true" />
                    <span>Periksa Fakta Sekarang</span>
                  </>
                )}
              </button>
              <p className="text-xs text-slate-500">
                Dicek langsung dengan pencarian web terkini &amp; sumber resmi.
              </p>
            </div>
          </form>
        </section>

        {/* Loading State Card */}
        {isLoading && (
          <motion.section
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            aria-live="polite"
            className="bg-white border border-blue-200 rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-center text-center space-y-3"
          >
            <div className="w-12 h-12 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-700">
              <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-base font-semibold text-slate-900">
                Sedang mengecek sumber...
              </p>
              <p className="text-sm text-slate-500 max-w-md">
                Menelusuri berita arus utama, klarifikasi aparat, serta kanal cek fakta tepercaya.
              </p>
            </div>
          </motion.section>
        )}

        {/* Result Section */}
        <div ref={resultSectionRef}>
          {result && !isLoading && (
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <ResultCard result={result} />
            </motion.div>
          )}
        </div>

        {/* Support & History Panels */}
        <SupportPanels
          history={history}
          onSelectHistory={handleSelectHistory}
          onClearHistory={handleClearHistory}
        />
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 mt-8">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 text-center sm:text-left">
          <p className="font-medium text-slate-600">
            Hasil analisis AI bisa keliru. Selalu cek ke sumber resmi.
          </p>
          <p>SaringDulu · Cek fakta cepat sebelum berbagi</p>
        </div>
      </footer>
    </div>
  );
}
