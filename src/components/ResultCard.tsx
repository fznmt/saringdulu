import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  HelpCircle,
  MessageSquareHeart,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { AnalysisResult, VerdictStatus } from '../types.ts';

interface ResultCardProps {
  result: AnalysisResult;
  onReplyError?: (message: string) => void;
}

function getStatusPresentation(status: VerdictStatus) {
  switch (status) {
    case 'Terindikasi Hoaks':
      return {
        containerClass: 'bg-red-50 border-red-200 text-red-950',
        iconClass: 'text-red-700',
        subtextClass: 'text-red-800',
        Icon: ShieldAlert,
        summaryHint: 'Klaim bertentangan dengan fakta atau memakai pola manipulasi.',
      };
    case 'Sesuai Sumber Terpercaya':
      return {
        containerClass: 'bg-emerald-50 border-emerald-200 text-emerald-950',
        iconClass: 'text-emerald-700',
        subtextClass: 'text-emerald-800',
        Icon: ShieldCheck,
        summaryHint: 'Klaim selaras dengan pemberitaan media kredibel atau kanal resmi.',
      };
    case 'Belum Terverifikasi':
    default:
      return {
        containerClass: 'bg-amber-50 border-amber-200 text-amber-950',
        iconClass: 'text-amber-700',
        subtextClass: 'text-amber-800',
        Icon: HelpCircle,
        summaryHint: 'Belum ada bukti cukup dari sumber resmi. Tahan dulu sebelum meneruskan.',
      };
  }
}

function getProvocationMeta(score: number) {
  if (score >= 67) {
    return {
      label: 'Tinggi (Berpotensi Memicu Konflik)',
      barClass: 'bg-red-600',
      textClass: 'text-red-700',
    };
  }
  if (score >= 34) {
    return {
      label: 'Sedang (Perlu Sikap Kritis)',
      barClass: 'bg-amber-500',
      textClass: 'text-amber-700',
    };
  }
  return {
    label: 'Rendah (Cenderung Tenang / Netral)',
    barClass: 'bg-blue-600',
    textClass: 'text-blue-700',
  };
}

export function ResultCard({ result }: ResultCardProps) {
  const [replyText, setReplyText] = useState<string>('');
  const [replyLoading, setReplyLoading] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const statusUI = getStatusPresentation(result.status);
  const StatusIcon = statusUI.Icon;
  const provMeta = getProvocationMeta(result.skorProvokasi);

  async function handleGenerateReply() {
    setReplyLoading(true);
    setReplyError(null);
    setCopied(false);

    try {
      const response = await fetch('/api/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: result.status,
          klaimUtama: result.klaimUtama,
          penjelasan: result.penjelasan,
          sumberTeratas: result.sumber.slice(0, 2).map((s) => s.title),
        }),
      });

      const data = (await response.json()) as { replyText?: string; error?: string };
      if (!response.ok || !data.replyText) {
        throw new Error(data.error || 'Gagal membuat balasan penyejuk.');
      }
      setReplyText(data.replyText);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Tidak dapat membuat balasan saat ini. Coba beberapa saat lagi.';
      setReplyError(message);
    } finally {
      setReplyLoading(false);
    }
  }

  async function handleCopyReply() {
    if (!replyText) return;
    try {
      await navigator.clipboard.writeText(replyText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setReplyError('Browser memblokir penyalinan otomatis. Silakan blok teks dan salin manual.');
    }
  }

  const whatsappShareUrl = replyText
    ? `https://wa.me/?text=${encodeURIComponent(replyText)}`
    : '#';

  return (
    <section
      aria-label="Hasil Analisis Cek Fakta"
      className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden"
    >
      {/* Status Banner */}
      <div className={`px-5 py-4 sm:px-6 sm:py-5 border-b ${statusUI.containerClass}`}>
        <div className="flex items-start gap-3.5">
          <StatusIcon className={`w-7 h-7 shrink-0 mt-0.5 ${statusUI.iconClass}`} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight">
                {result.status}
              </h2>
              <span className={`text-xs sm:text-sm font-medium ${statusUI.subtextClass}`}>
                · Keyakinan: {result.keyakinan}
              </span>
            </div>
            <p className={`text-sm mt-1 leading-relaxed ${statusUI.subtextClass}`}>
              {statusUI.summaryHint}
            </p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="p-5 sm:p-6 space-y-6">
        {result.parseFallbackUsed && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
            Catatan: Format ringkasan otomatis disederhanakan karena respons penelusuran berbentuk narasi.
          </p>
        )}

        {/* Skor Provokasi */}
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-sm font-semibold text-slate-800">
              Skor Provokasi
            </span>
            <div className="flex items-baseline gap-2 text-right">
              <span className={`text-xs font-medium ${provMeta.textClass}`}>
                {provMeta.label}
              </span>
              <span className="font-mono tabular-nums text-base font-semibold text-slate-900">
                {result.skorProvokasi}/100
              </span>
            </div>
          </div>
          <div
            className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/70"
            role="progressbar"
            aria-valuenow={result.skorProvokasi}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Skor provokasi"
          >
            <div
              className={`h-full transition-all duration-300 ${provMeta.barClass}`}
              style={{ width: `${result.skorProvokasi}%` }}
            />
          </div>
        </div>

        {/* Penjelasan Singkat */}
        <div className="pt-5 border-t border-slate-100 space-y-2">
          <h3 className="text-sm font-semibold text-slate-800">
            Penjelasan Singkat
          </h3>
          <p className="text-[15px] sm:text-base text-slate-700 leading-relaxed">
            {result.penjelasan}
          </p>
        </div>

        {/* Klaim Utama */}
        <div className="pt-5 border-t border-slate-100 space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-800">
            Klaim Utama yang Dicek
          </h3>
          <ul className="space-y-2">
            {result.klaimUtama.slice(0, 3).map((klaim, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 text-sm sm:text-[15px] text-slate-700 leading-relaxed"
              >
                <span className="font-mono tabular-nums text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-100 rounded-md w-6 h-6 flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span>{klaim}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Tanda Bahaya */}
        <div className="pt-5 border-t border-slate-100 space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-800">
            Tanda Bahaya yang Terdeteksi
          </h3>
          {result.tandaBahaya.length > 0 ? (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {result.tandaBahaya.map((tanda, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-sm text-slate-700 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5"
                >
                  <AlertTriangle
                    className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{tanda}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">
              Tidak ditemukan pola bahasa provokatif atau ajakan penyebaran yang mencurigakan.
            </p>
          )}
        </div>

        {/* Daftar Sumber */}
        <div className="pt-5 border-t border-slate-100 space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-800">
            Daftar Sumber Penelusuran
          </h3>
          {result.sumber.length > 0 ? (
            <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {result.sumber.map((source, idx) => {
                let host = source.uri;
                try {
                  host = new URL(source.uri).hostname.replace(/^www\./, '');
                } catch {
                  // fallback
                }
                return (
                  <li key={`${source.uri}-${idx}`}>
                    <a
                      href={source.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 px-4 py-3 min-h-[44px] bg-white hover:bg-blue-50/60 transition-colors group"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-blue-800 group-hover:underline truncate">
                          {source.title}
                        </p>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {host}
                        </p>
                      </div>
                      <ExternalLink
                        className="w-4 h-4 text-slate-400 group-hover:text-blue-700 shrink-0"
                        aria-hidden="true"
                      />
                    </a>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
              Belum ada tautan sumber web yang tercatat dari hasil pencarian otomatis. Anda dapat memverifikasi ulang melalui kanal cek fakta resmi di bawah.
            </p>
          )}
        </div>

        {/* Balasan Penyejuk */}
        <div className="pt-5 border-t border-slate-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">
                Balasan Penyejuk untuk Grup WhatsApp
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Buat pesan sopan dan tidak menghakimi agar orang lain tidak ikut menyebarkan kabar yang belum jelas.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateReply}
              disabled={replyLoading}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {replyLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Menyusun balasan...</span>
                </>
              ) : (
                <>
                  <MessageSquareHeart className="w-4 h-4" aria-hidden="true" />
                  <span>{replyText ? 'Buat Ulang Balasan' : 'Buat Balasan Penyejuk'}</span>
                </>
              )}
            </button>
          </div>

          {replyError && (
            <div className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
              {replyError}
            </div>
          )}

          {replyText && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <textarea
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                rows={3}
                aria-label="Teks balasan penyejuk yang bisa diedit sebelum dikirim"
                className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
              />
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleCopyReply}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-slate-600" aria-hidden="true" />
                      <span>Salin</span>
                    </>
                  )}
                </button>
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>Bagikan ke WhatsApp</span>
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
