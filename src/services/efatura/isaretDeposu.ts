import { okumaIcinFaaliyet, extrasOku } from '../../lib/userExtras';
import { supabase } from '../supabase/client';
import { isaretDeposuKur } from './faturaIsaretleri';
import { getFaaliyetKararlari } from './qnbEfatura';

/** Uygulama genelinde tek depo: e-Faturalar, fatura detayı ve KDV ekranları aynı işaretleri gösterir */
export const faturaIsaretDeposu = isaretDeposuKur({
  client: supabase,
  faaliyetGetir: () =>
    okumaIcinFaaliyet(async () => {
      const uid = (await supabase.auth.getSession()).data.session?.user.id;
      return uid ? extrasOku(supabase, uid) : null;
    }),
  kontrolEt: (ettnler, faaliyet) => getFaaliyetKararlari((name, options) => supabase.functions.invoke(name, options), ettnler, faaliyet),
});
