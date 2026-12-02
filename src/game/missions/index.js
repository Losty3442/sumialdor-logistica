/* Índice de misiones: orden de la jornada de aprendizaje */
import { missionRecepcion } from './m1.js';
import { missionInspeccion } from './m2.js';
import { missionAlmacenamiento } from './m3.js';
import { missionPreparacion } from './m4.js';
import { missionEmpaque } from './m5.js';
import { missionDespacho } from './m6.js';
import { missionDistribucion } from './m7.js';
import { missionJornada } from './m8.js';

export function buildMissions(ctx) {
  return [
    missionRecepcion(ctx),
    missionInspeccion(ctx),
    missionAlmacenamiento(ctx),
    missionPreparacion(ctx),
    missionEmpaque(ctx),
    missionDespacho(ctx),
    missionDistribucion(ctx),
    missionJornada(ctx)
  ];
}
