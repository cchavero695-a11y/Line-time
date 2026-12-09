import type { Proyecto } from '../model/proyecto'
import { FORMATOS } from '../model/proyecto'

// Proyecto de ejemplo para que el editor abra con algo que mover y probar.
export const proyectoEjemplo: Proyecto = {
  formato: FORMATOS[0]!,
  fps: 30,
  duracion: 20,
  clips: [
    { id: 'v1', carril: 'vid', nombre: 'mi-video.mp4', ts: 0, te: 18 },
    { id: 't1', carril: 'txt', nombre: 'Focus on creativity', ts: 1, te: 4.5, texto: 'Focus on creativity', tamano: 96, color: '#ffffff' },
    { id: 't2', carril: 'txt', nombre: 'Boost', ts: 6, te: 8.5, texto: 'Boost', tamano: 140, color: '#ffffff' },
    { id: 't3', carril: 'txt', nombre: 'Get started now', ts: 12, te: 16, texto: 'Get started now', tamano: 96, color: '#ffffff' },
    { id: 'f1', carril: 'frm', nombre: 'Tarjeta de ejemplo', ts: 2, te: 7 },
    { id: 'z1', carril: 'zoom', nombre: 'Zoom 1.0 → 1.3', ts: 8.5, te: 11, z0: 1, z1: 1.3 },
    { id: 'tr1', carril: 'trn', nombre: 'Flash', ts: 11, te: 11.6, tipo: 'flash' },
    { id: 'e1', carril: 'efx', nombre: 'Viñeta', ts: 0, te: 14, tipo: 'vineta' },
    { id: 's1', carril: 'sfx', nombre: 'whoosh', ts: 1, te: 1.8, volumen: 1 },
    { id: 's2', carril: 'sfx', nombre: 'pop', ts: 11, te: 11.6, volumen: 1 },
    { id: 'm1', carril: 'mus', nombre: 'música de fondo', ts: 0, te: 18, volumen: 0.6 },
  ],
}
