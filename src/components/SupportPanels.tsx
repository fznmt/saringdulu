import { Clock, ExternalLink, Flag, Trash2 } from 'lucide-react';
import type { HistoryItem } from '../types.ts';

interface SupportPanelsProps {
  history: HistoryItem[];
  onSelectHistory: (item: HistoryItem) => void;
  onClearHistory: () => void;
}

const OFFICIAL_CHANNELS = [
  {
    name: 'Aduan Konten Komdigi',
    url: 'https://aduankonten.id',
    desc: 'Laporkan konten hoaks, provokasi SARA, atau penipuan ke Kementerian Komunikasi dan Digital.',
  },
  {
    name: 'CekFakta.com',
    url: 'https://cekfakta.com',
    desc: 'Kolaborasi verifikasi fakta dari media nasional dan organisasi jurnalis Indonesia.',
  },
  {
    name: 'TurnBackHoax.id',
    url: 'https://turnbackhoax.id',
    desc: 'Arsip klarifikasi hoaks dan edukasi literasi digital oleh relawan MAFINDO.',
  },
];

function getCompactStatusColor(status: HistoryItem['result']['status']) {
  switch (status) {
    case 'Terindikasi Hoaks':
      return 'text-red-700';
    case 'Sesuai Sumber Terpercaya':
      return 'text-emerald-700';
    default:
      return 'text-amber-700';
  }
}

function formatTimeLabel(isoDate: string): string {
  try {
    return new Date(isoDate).toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function SupportPanels({
  history,
  onSelectHistory,
  onClearHistory,
}: SupportPanelsProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
      {/* Lapor & Cek Lanjut */}
      <section
        aria-label="Lapor dan Cek Lanjut"
        className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <Flag className="w-5 h-5 text-blue-700 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Lapor &amp; Cek Lanjut
            </h2>
            <p className="text-xs text-slate-500">
              Kanal resmi pelaporan dan verifikasi independen di Indonesia
            </p>
          </div>
        </div>

        <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {OFFICIAL_CHANNELS.map((channel) => (
            <li key={channel.url}>
              <a
                href={channel.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 px-4 py-3.5 min-h-[44px] bg-white hover:bg-blue-50/60 transition-colors group"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-blue-800 group-hover:underline">
                    {channel.name}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {channel.desc}
                  </p>
                </div>
                <ExternalLink
                  className="w-4 h-4 text-slate-400 group-hover:text-blue-700 shrink-0"
                  aria-hidden="true"
                />
              </a>
            </li>
          ))}
        </ul>
      </section>

      {/* Riwayat 5 Pengecekan Terakhir */}
      <section
        aria-label="Riwayat Pengecekan Terakhir"
        className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-blue-700 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Riwayat Terakhir
              </h2>
              <p className="text-xs text-slate-500">
                Maksimal 5 pengecekan tersimpan di perangkat ini
              </p>
            </div>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hapus</span>
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="border border-dashed border-slate-200 rounded-xl px-4 py-6 text-center">
            <p className="text-sm text-slate-500">
              Belum ada riwayat pengecekan. Hasil analisis Anda akan muncul di sini.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {history.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectHistory(item)}
                  className="w-full text-left px-4 py-3 min-h-[44px] bg-white hover:bg-blue-50/60 transition-colors cursor-pointer"
                >
                  <p className="text-sm font-medium text-slate-800 line-clamp-1">
                    {item.previewText}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs mt-1">
                    <span className={`font-semibold ${getCompactStatusColor(item.result.status)}`}>
                      {item.result.status}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-slate-500 font-mono tabular-nums">
                      Provokasi {item.result.skorProvokasi}/100
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-slate-500">
                      {formatTimeLabel(item.checkedAt)}
                    </span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
