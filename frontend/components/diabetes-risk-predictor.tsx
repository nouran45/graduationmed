'use client';
import { DiabetesAssessment } from './diabetes/DiabetesAssessment';
/** Compatibility entry point for both existing pages. The patient UI is laboratory-only. */
export function DiabetesRiskPredictor(_props: { laboratoryOnly?: boolean } = {}) {
  return <DiabetesAssessment />;
}
