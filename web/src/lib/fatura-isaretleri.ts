"use client";

import { faaliyetDegistir, isaretDeposuKur, type IsaretDeposuDurumu } from "@shared/services/efatura/faturaIsaretleri";
import { getFaaliyetKararlari } from "@shared/services/efatura/qnbEfatura";
import { useSyncExternalStore } from "react";
import { setIsaretTemizleyici, webInvoker } from "./efatura";
import { supabase } from "./supabase";
import { getFaaliyet, writeFaaliyet } from "./user-extras";

/** Panel genelinde tek depo: e-Faturalar, fatura detayı ve KDV sayfaları aynı işaretleri gösterir */
export const faturaIsaretDeposu = isaretDeposuKur({
  client: supabase,
  faaliyetGetir: getFaaliyet,
  kontrolEt: (ettnler, faaliyet) => getFaaliyetKararlari(webInvoker, ettnler, faaliyet),
});

// Çıkışta ve hesap değişince e-Fatura önbellekleriyle birlikte unutulur
setIsaretTemizleyici(() => faturaIsaretDeposu.temizle());

/** Faaliyeti kaydeder; e-Faturaların otomatik işaretleri yeni faaliyete göre baştan verilir */
export const saveFaaliyet = (faaliyet: string | null) => faaliyetDegistir(supabase, faturaIsaretDeposu, () => writeFaaliyet(faaliyet));

/** Gelen e-Faturaların faaliyet işaretleri ve süren kontrolün durumu */
export const useFaturaIsaretleri = (): IsaretDeposuDurumu =>
  useSyncExternalStore(faturaIsaretDeposu.abone, faturaIsaretDeposu.durum, faturaIsaretDeposu.durum);
