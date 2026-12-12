import type {
  AnalysisResult,
  ConfidenceLevel,
  GroundingSource,
  VerdictStatus,
} from '../types.ts';

function normalizeStatus(raw: unknown): VerdictStatus {
  if (typeof raw !== 'string') return 'Belum Terverifikasi';
  const lower = raw.toLowerCase().trim();
  if (lower.includes('hoaks') || lower.includes('hoax') || lower.includes('palsu')) {
    return 'Terindikasi Hoaks';
  }
  if (
    lower.includes('terpercaya') ||
    lower.includes('sesuai') ||
    lower.includes('benar') ||
    lower.includes('fakta')
  ) {
    return 'Sesuai Sumber Terpercaya';
  }
  return 'Belum Terverifikasi';
}

function normalizeConfidence(raw: unknown): ConfidenceLevel {
  if (typeof raw !== 'string') return 'Sedang';
  const lower = raw.toLowerCase().trim();
  if (lower.includes('tinggi')) return 'Tinggi';
  if (lower.includes('rendah')) return 'Rendah';
  return 'Sedang';
}

function clampScore(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (Number.isNaN(num)) return 50;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function toStringArray(raw: unknown, maxItems?: number): string[] {
  if (!Array.isArray(raw)) return [];
  const cleaned = raw
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0);
  return typeof maxItems === 'number' ? cleaned.slice(0, maxItems) : cleaned;
}

function extractJsonString(rawText: string): string | null {
  const fencedMatch = rawText.match(/```json\s*([\s\S]*?)\s*```/i);
  if (fencedMatch && fencedMatch[1]) {
    return fencedMatch[1].trim();
  }

  const genericFence = rawText.match(/```\s*([\s\S]*?)\s*```/);
  if (genericFence && genericFence[1]) {
    const candidate = genericFence[1].trim();
    if (candidate.startsWith('{')) {
      return candidate;
    }
  }

  const firstBrace = rawText.indexOf('{');
  const lastBrace = rawText.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return rawText.slice(firstBrace, lastBrace + 1).trim();
  }

  return null;
}

function cleanFallbackProse(rawText: string): string {
  const withoutFences = rawText
    .replace(/```json[\s\S]*?```/gi, '')
    .replace(/```[\s\S]*?```/g, '')
    .trim();
  if (!withoutFences) {
    return 'Analisis tidak dapat diproses dalam format terstruktur. Silakan periksa langsung melalui sumber resmi di bawah atau coba periksa ulang.';
  }
  const sentences = withoutFences
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .slice(0, 4);
  return sentences.join(' ');
}

export function parseAnalysisResponse(
  rawText: string,
  groundingSources: GroundingSource[],
  fallbackSummary: string
): AnalysisResult {
  const jsonCandidate = extractJsonString(rawText);

  if (jsonCandidate) {
    try {
      const parsed = JSON.parse(jsonCandidate) as Record<string, unknown>;
      const klaimUtama = toStringArray(parsed.klaim_utama ?? parsed.klaimUtama, 3);
      const tandaBahaya = toStringArray(parsed.tanda_bahaya ?? parsed.tandaBahaya, 6);
      const penjelasanRaw =
        typeof parsed.penjelasan === 'string' && parsed.penjelasan.trim()
          ? parsed.penjelasan.trim()
          : cleanFallbackProse(rawText);
      const ringkasanInput =
        typeof parsed.ringkasan_input === 'string' && parsed.ringkasan_input.trim()
          ? parsed.ringkasan_input.trim()
          : fallbackSummary;

      return {
        status: normalizeStatus(parsed.status),
        keyakinan: normalizeConfidence(parsed.keyakinan),
        klaimUtama:
          klaimUtama.length > 0
            ? klaimUtama
            : [ringkasanInput || 'Klaim pada konten yang dikirimkan'],
        penjelasan: penjelasanRaw,
        tandaBahaya,
        skorProvokasi: clampScore(parsed.skor_provokasi ?? parsed.skorProvokasi),
        ringkasanInput,
        sumber: groundingSources,
        parseFallbackUsed: false,
      };
    } catch {
      // Fall through to safe prose fallback below
    }
  }

  return {
    status: normalizeStatus(rawText),
    keyakinan: 'Rendah',
    klaimUtama: [fallbackSummary || 'Konten yang diperiksa memerlukan verifikasi lanjut.'],
    penjelasan: cleanFallbackProse(rawText),
    tandaBahaya: [],
    skorProvokasi: 50,
    ringkasanInput: fallbackSummary,
    sumber: groundingSources,
    parseFallbackUsed: true,
  };
}
