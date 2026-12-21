
'use client';

import { useSyncExternalStore } from 'react';
import { DiabetesAssessment } from './diabetes/DiabetesAssessment';
import { getToken } from '@/lib/auth-client';

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener('focus', onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener('focus', onChange);
  };
}

export function DiabetesRiskPredictor(_props: { laboratoryOnly?: boolean } = {}) {
  const session = useSyncExternalStore(subscribe, getToken, () => null);
  return <DiabetesAssessment key={session ?? 'signed-out'} />;
}
