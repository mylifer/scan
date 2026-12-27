const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

/** "2026-10" → "Ekim 2026" */
export const ayAdiYil = (ay: string) => `${AYLAR[Number(ay.slice(5, 7)) - 1] ?? ay} ${ay.slice(0, 4)}`;
