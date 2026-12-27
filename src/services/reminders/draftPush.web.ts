/** Tarayıcıda bildirim yok */
export const PLANLI_TARAMA_KIND = 'planli-tarama';

export async function planBildirimi(_at: Date, _sunucuda: boolean): Promise<boolean> {
  return false;
}

export async function planBildirimiIptal(): Promise<void> {}

export async function bildirimCihaziniSil(): Promise<void> {}
