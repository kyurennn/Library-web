import { bookImage, eventImage, roomImage } from './catalog-media';

describe('Media katalog', () => {
  it('mencakup kelima buku dan tiga acara tanpa gambar di Mobile', () => {
    for (const title of ['Antarmuka Digital', 'Sistem Otomasi', 'Desain UX', 'Sang Pemimpi']) {
      expect(bookImage({ title, coverKey: null })).toMatch(/^artwork\//);
    }
    expect(bookImage({ title: 'Cantik itu Luka', coverKey: 'CL' })).toBe('books/CL.jpg');
    for (const n of [2, 3, 4]) expect(eventImage('news' + n)).toBe('news/news' + n + '.png');
    expect(roomImage('private-room-2')).toBe('ruangan/ruangan-pribadi.jpg');
  });

  it('melewati kunci yang tidak dikenal', () => {
    expect(bookImage({ title: 'Baru', coverKey: '../x' })).toBeNull();
    expect(eventImage('news5')).toBeNull();
    expect(roomImage('baru')).toBeNull();
  });
});
