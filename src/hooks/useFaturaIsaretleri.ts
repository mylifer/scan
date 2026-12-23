import { useSyncExternalStore } from 'react';

import type { IsaretDeposuDurumu } from '../services/efatura/faturaIsaretleri';
import { faturaIsaretDeposu } from '../services/efatura/isaretDeposu';

/** Gelen e-Faturaların faaliyet işaretleri ve süren kontrolün durumu */
export const useFaturaIsaretleri = (): IsaretDeposuDurumu =>
  useSyncExternalStore(faturaIsaretDeposu.abone, faturaIsaretDeposu.durum, faturaIsaretDeposu.durum);
