export type InputMode = 'text' | 'url' | 'image';

export type VerdictStatus =
  | 'Terindikasi Hoaks'
  | 'Belum Terverifikasi'
  | 'Sesuai Sumber Terpercaya';

export type ConfidenceLevel = 'Rendah' | 'Sedang' | 'Tinggi';

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface AnalysisResult {
  status: VerdictStatus;
  keyakinan: ConfidenceLevel;
  klaimUtama: string[];
  penjelasan: string;
  tandaBahaya: string[];
  skorProvokasi: number;
  ringkasanInput: string;
  sumber: GroundingSource[];
  parseFallbackUsed: boolean;
}

export interface AnalyzeApiResponse {
  rawText: string;
  groundingSources: GroundingSource[];
  searchQueries: string[];
}

export interface HistoryItem {
  id: string;
  mode: InputMode;
  previewText: string;
  checkedAt: string;
  result: AnalysisResult;
}
