export interface QuickExample {
  id: string;
  label: string;
  shortDesc: string;
  text: string;
}

export const QUICK_EXAMPLES: QuickExample[] = [
  {
    id: 'papua-kendari',
    label: 'Pesan Berantai Papua',
    shortDesc: 'Contoh pesan provokatif tanpa sumber resmi',
    text: 'BREAKING!! Tolong sebarkan sekarang sebelum dihapus! Kabar duka, 18 mahasiswa asal Papua dikabarkan tewas diserang massa di Kendari malam ini dan aparat hanya diam saja. Jangan tinggal diam, kirim ke semua grup WhatsApp keluarga dan kampus sekarang juga!!',
  },
  {
    id: 'bansos-palsu',
    label: 'Klaim Bansos Mendesak',
    shortDesc: 'Contoh ajakan klik tautan mencurigakan',
    text: 'INFO RESMI PENTING: Mulai besok seluruh penerima bantuan sosial yang tidak mendaftar ulang sebelum jam 12 malam akan langsung dicoret permanen oleh Kemensos. Segera kirim pesan ini ke 5 grup WA dan klik daftar-bansos-resmi.info sekarang.',
  },
  {
    id: 'cuaca-bmkg',
    label: 'Imbauan Resmi BMKG',
    shortDesc: 'Contoh informasi faktual dan netral',
    text: 'BMKG mengimbau masyarakat di sejumlah wilayah Indonesia untuk mewaspadai potensi hujan lebat disertai angin kencang pada pertengahan Desember 2026 serta memantau pembaruan cuaca melalui kanal resmi BMKG.',
  },
];
