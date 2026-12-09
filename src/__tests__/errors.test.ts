import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { errorMessage, isNetworkError } from '../lib/errors';

describe('errorMessage', () => {
  it('ağ hatalarını çevirir', () => {
    assert.match(errorMessage(new TypeError('Network request failed')), /İnternet bağlantısı/);
    assert.match(errorMessage(new TypeError('Failed to fetch')), /İnternet bağlantısı/);
  });
  it('giriş hatalarını çevirir', () => assert.equal(errorMessage(new Error('Invalid login credentials')), 'E-posta ya da şifre hatalı.'));
  it('RLS hatasını çevirir', () => assert.match(errorMessage('new row violates row-level security policy'), /yetkiniz yok/));
  it('bilinmeyen hatayı olduğu gibi bırakır', () => assert.equal(errorMessage(new Error('Tarih hatalı')), 'Tarih hatalı'));
  it('boş hata için genel mesaj', () => assert.equal(errorMessage(undefined), 'Beklenmeyen bir hata oluştu.'));
  it('eski veritabanında yeni kategori hatası', () => {
    assert.match(errorMessage(new Error('new row for relation "receipts" violates check constraint "receipts_kategori_check"')), /kategori henüz etkin değil/);
  });
  it('bağlantı hatasını tanır', () => {
    assert.ok(isNetworkError(new TypeError('Network request failed')));
    assert.ok(isNetworkError(new TypeError('Failed to fetch')));
    assert.ok(!isNetworkError(new Error('JSON parse error')));
  });
});

describe('bağlantı hatası (iOS ve Supabase mesajları)', () => {
  it('Edge Function isteği gönderilemedi ve bağlantı koptu mesajları bağlantı hatasıdır', () => {
    for (const m of [
      'Fiş okunamadı: Failed to send a request to the Edge Function',
      'Error: fetch failed: The network connection was lost.',
      'Could not connect to the server.',
      'A server with the specified hostname could not be found.',
    ]) {
      assert.ok(isNetworkError(new Error(m)), m);
      assert.match(errorMessage(new Error(m)), /İnternet bağlantısı/);
    }
    assert.equal(isNetworkError(new Error('Fiş okunamadı: Günlük kota doldu')), false);
  });
});
