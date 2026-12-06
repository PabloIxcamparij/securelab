// Registro de laboratorios. Para agregar una vulnerabilidad: cree <nombre>.lab.ts y añádalo aquí.
import { accessLab } from './access.lab.js';
import { sqliLab } from './sqli.lab.js';
import type { LabDefinition } from './types.js';
import { xssLab } from './xss.lab.js';

export const defaultLabs: LabDefinition<any>[] = [sqliLab, xssLab, accessLab];
