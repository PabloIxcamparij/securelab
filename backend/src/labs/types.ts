// Contrato que debe cumplir cada laboratorio. Para agregar una vulnerabilidad nueva basta con
// crear un archivo que exporte un LabDefinition y registrarlo en labs/index.ts (RNF-10):
// no se modifica ningún módulo existente.
import type { Router } from 'express';

export type LabMode = 'vulnerable' | 'secure';

export interface LabRunResult {
  mode: LabMode;
  /** true si el ataque tuvo efecto (fuga de datos, script activo, acceso indebido). */
  exploited: boolean;

  /** true si el resultado del laboratorio cuenta para el progreso del usuario. */
  countsForProgress: boolean;
  /** true si un control de seguridad detuvo la entrada. */
  
  blocked: boolean;
  summary: string;
  httpStatus?: number;
  /** Representación de la operación ejecutada (consulta SQL, petición HTTP o HTML emitido). */
  operation?: string;
  rows?: Array<Record<string, unknown>>;
  error?: string;
  html?: string;
  renderUrl?: string;
  data?: unknown;
}

export interface LabDefinition<S = unknown> {
  key: string;
  title: string;
  owasp: { id: string; name: string; url: string };
  summary: string;
  theory: { description: string; impact: string[]; prevention: string[] };
  code: { language: string; vulnerable: string; secure: string };
  input: { label: string; placeholder: string; samples: Array<{ label: string; value: string; description: string }> };
  createState(): S;
  disposeState?(state: S): void;
  /** Información no sensible del laboratorio que la interfaz puede mostrar (p. ej. "mis facturas"). */
  snapshot?(state: S): unknown;
  run(state: S, mode: LabMode, input: string): LabRunResult;
  /** Rutas adicionales propias del laboratorio, montadas bajo /api/labs/<key>. */
  registerRoutes?(router: Router, helpers: LabRouteHelpers<S>): void;
}

export interface LabRouteHelpers<S> {
  getState(userId: number): S;
}
