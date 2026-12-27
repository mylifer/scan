import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import type { Mukellef } from './tahminiKar';

const KEY = 'mukellef-turu:v1';

/** Tahmini geçici vergi oranı için: şahıs işletmesi mi, şirket mi (bu telefonda saklanır) */
export function useMukellef(): [Mukellef, (m: Mukellef) => void] {
  const [m, setM] = useState<Mukellef>('sahis');
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (alive && v === 'sirket') setM(v);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return [
    m,
    (v) => {
      setM(v);
      AsyncStorage.setItem(KEY, v).catch(() => {});
    },
  ];
}
