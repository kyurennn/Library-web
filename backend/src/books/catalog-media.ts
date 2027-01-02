// Indeks koleksi awal. Judul hanya dipakai untuk sampul grafis tanpa coverKey.
const keys = new Set(['AH', 'ARW', 'BM', 'CL', 'DTL', 'LP', 'MRI', 'N5M', 'surrounded']);
const artwork = new Map([
  ['Antarmuka Digital', 'antarmuka'],
  ['Sistem Otomasi', 'otomasi'],
  ['Desain UX', 'ux'],
  ['Sang Pemimpi', 'pemimpi'],
]);

export function bookImage(book: { title: string; coverKey: string | null }) {
  if (book.coverKey && keys.has(book.coverKey)) return 'books/' + book.coverKey + '.jpg';
  const name = artwork.get(book.title);
  return name ? 'artwork/' + name + '.png' : null;
}

export function eventImage(key: string | null) {
  return key && /^news[1-4]$/.test(key) ? 'news/' + key + '.png' : null;
}

export function roomImage(code: string) {
  if (/^private-room-[123]$/.test(code)) return 'ruangan/ruangan-pribadi.jpg';
  if (/^meeting-room-[ab]$/.test(code)) return 'ruangan/ruangan-meeting.jpg';
  return null;
}
