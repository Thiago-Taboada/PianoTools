import { buildChord } from '../../core/music/chords';
import type { LessonGroup } from './types';

// Do de cada octava del teclado de pantalla (Do3–Do6).
const ALL_C = [48, 60, 72, 84];
const WHITE_C4_B4 = [60, 62, 64, 65, 67, 69, 71];
const BASS_C3_C4 = [48, 50, 52, 53, 55, 57, 59, 60];
const C_MAJOR = buildChord(60, 'major');
const F_MAJOR = buildChord(53, 'major');
const G_MAJOR = buildChord(55, 'major');

/**
 * Secciones de «Aprender». El camino del aprendiz va de cero en orden; los
 * retos miden lo aprendido. Añadir una lección o un grupo es añadir datos aquí
 * (los pasos los interpreta `useLearn`).
 */
export const LEARN_GROUPS: LessonGroup[] = [
  {
    id: 'path',
    title: 'Camino del aprendiz',
    summary: 'Desde cero y en orden: el teclado, leer en las dos claves y tus primeros acordes.',
    lessons: [
      {
        id: 'keyboard',
        title: 'El teclado',
        summary: 'Grupos de teclas negras, dónde está el Do y los nombres de las teclas blancas.',
        steps: [
          {
            kind: 'explain',
            title: 'Teclas negras en grupos',
            text: [
              'Las teclas negras no están repartidas al azar: van en grupos de DOS y de TRES que se repiten a lo largo de todo el teclado.',
              'Esos grupos son tu mapa. Míralos marcados en el teclado de abajo.',
            ],
            keys: [49, 51, 54, 56, 58, 61, 63, 66, 68, 70, 73, 75, 78, 80, 82],
          },
          {
            kind: 'explain',
            title: 'Encontrar el Do',
            text: [
              'El Do es la tecla blanca justo a la IZQUIERDA de cada grupo de dos teclas negras.',
              'Hay un Do en cada octava. El que está en el centro del piano se llama Do central (Do4).',
            ],
            keys: ALL_C,
            listen: [48, 60, 72],
          },
          {
            kind: 'practice',
            title: 'Busca el Do',
            instructions: 'Toca cualquier Do del teclado. Pista: a la izquierda de las dos negras.',
            task: 'play',
            pool: [60],
            anyOctave: true,
            goal: 3,
          },
          {
            kind: 'explain',
            title: 'Do, Re, Mi, Fa, Sol, La, Si',
            text: [
              'Desde el Do, las teclas blancas se llaman Do, Re, Mi, Fa, Sol, La y Si. Después de Si vuelve a empezar otro Do.',
              'En inglés usan letras: C, D, E, F, G, A, B. Las verás entre paréntesis.',
            ],
            keys: WHITE_C4_B4,
            listen: [...WHITE_C4_B4, 72],
          },
          {
            kind: 'practice',
            title: 'Nombra las teclas',
            instructions: 'Toca la nota que se pide, en cualquier octava.',
            task: 'play',
            pool: WHITE_C4_B4,
            anyOctave: true,
            goal: 7,
          },
        ],
      },
      {
        id: 'staff',
        title: 'Pentagrama y Do central',
        summary: 'Cómo se escriben las notas: líneas, espacios, la clave de sol y el Do central.',
        steps: [
          {
            kind: 'explain',
            title: 'El pentagrama',
            text: [
              'Las notas se escriben en un pentagrama: cinco líneas y los cuatro espacios entre ellas.',
              'Cuanto más arriba está la nota, más aguda suena. Cada paso de línea a espacio es la tecla blanca de al lado.',
            ],
            staff: { clef: 'treble', pitches: [64, 65, 67, 69, 71] },
            listen: [64, 65, 67, 69, 71],
          },
          {
            kind: 'explain',
            title: 'La clave de sol',
            text: [
              'El símbolo del principio es la clave de sol. Su espiral rodea la segunda línea (empezando por abajo) y dice: «esta línea es Sol» (Sol4).',
              'A partir de ese Sol puedes contar hacia arriba o hacia abajo.',
            ],
            staff: { clef: 'treble', pitches: [67] },
            keys: [67],
            listen: [67],
          },
          {
            kind: 'explain',
            title: 'El Do central',
            text: [
              'El Do central (Do4) se escribe debajo del pentagrama, con una rayita corta propia: una línea adicional.',
              'En el teclado es el Do del medio; en este teclado lleva la marca «C4».',
            ],
            staff: { clef: 'treble', pitches: [60] },
            keys: [60],
            listen: [60],
          },
          {
            kind: 'practice',
            title: 'Do o Sol',
            instructions: 'Toca la nota que ves escrita, en su octava exacta.',
            task: 'play',
            pool: [60, 67],
            clef: 'treble',
            showStaff: true,
            goal: 4,
          },
        ],
      },
      {
        id: 'treble',
        title: 'Notas en clave de sol',
        summary: 'Leer y tocar de Do4 a Do5, la zona de la mano derecha.',
        steps: [
          {
            kind: 'explain',
            title: 'Do, Re, Mi, Fa, Sol',
            text: [
              'Desde el Do central se sube nota a nota: Do (línea adicional), Re (debajo de la primera línea), Mi (primera línea), Fa (primer espacio) y Sol (segunda línea).',
            ],
            staff: { clef: 'treble', pitches: [60, 62, 64, 65, 67] },
            keys: [60, 62, 64, 65, 67],
            listen: [60, 62, 64, 65, 67],
          },
          {
            kind: 'practice',
            title: 'Lee y toca',
            instructions: 'Toca la nota que ves, en su octava exacta.',
            task: 'play',
            pool: [60, 62, 64, 65, 67],
            clef: 'treble',
            showStaff: true,
            goal: 8,
          },
          {
            kind: 'practice',
            title: '¿Cómo se llama?',
            instructions: 'Elige el nombre de la nota escrita.',
            task: 'name',
            pool: [60, 62, 64, 65, 67],
            clef: 'treble',
            showStaff: true,
            goal: 6,
          },
          {
            kind: 'explain',
            title: 'Hasta el Do de arriba',
            text: [
              'Seguimos subiendo: La (segundo espacio), Si (tercera línea) y Do5 (tercer espacio). Ocho notas, de Do a Do: una octava.',
            ],
            staff: { clef: 'treble', pitches: [67, 69, 71, 72] },
            keys: [67, 69, 71, 72],
            listen: [67, 69, 71, 72],
          },
          {
            kind: 'practice',
            title: 'Toda la octava',
            instructions: 'Toca la nota que ves, en su octava exacta.',
            task: 'play',
            pool: [...WHITE_C4_B4, 72],
            clef: 'treble',
            showStaff: true,
            goal: 10,
          },
        ],
      },
      {
        id: 'bass',
        title: 'Notas en clave de fa',
        summary: 'La zona de la mano izquierda: de Do3 al Do central.',
        steps: [
          {
            kind: 'explain',
            title: 'La clave de fa',
            text: [
              'Para las notas graves se usa la clave de fa. Sus dos puntos rodean la cuarta línea (empezando por abajo) y dicen: «esta línea es Fa» (Fa3).',
            ],
            staff: { clef: 'bass', pitches: [53] },
            keys: [53],
            listen: [53],
          },
          {
            kind: 'explain',
            title: 'De Do3 al Do central',
            text: [
              'Do3 está en el segundo espacio. Subiendo: Re, Mi, Fa (cuarta línea), Sol, La, Si… y el Do central, ahora con su línea adicional ENCIMA del pentagrama.',
              'Es el mismo Do4 de la clave de sol: el Do central une las dos claves.',
            ],
            staff: { clef: 'bass', pitches: [48, 50, 52, 53, 55, 57, 59, 60] },
            keys: [48, 50, 52, 53, 55, 57, 59, 60],
            listen: [48, 50, 52, 53, 55, 57, 59, 60],
          },
          {
            kind: 'practice',
            title: 'Lee y toca',
            instructions: 'Toca la nota que ves, en su octava exacta.',
            task: 'play',
            pool: [48, 50, 52, 53, 55],
            clef: 'bass',
            showStaff: true,
            goal: 8,
          },
          {
            kind: 'practice',
            title: '¿Cómo se llama?',
            instructions: 'Elige el nombre de la nota escrita.',
            task: 'name',
            pool: BASS_C3_C4,
            clef: 'bass',
            showStaff: true,
            goal: 6,
          },
        ],
      },
      {
        id: 'first-chords',
        title: 'Tu primer acorde: Do mayor',
        summary: 'Tres notas a la vez, el arpegio y los acordes de Do, Fa y Sol.',
        steps: [
          {
            kind: 'explain',
            title: 'Un acorde son notas a la vez',
            text: [
              'Do mayor se forma con Do, Mi y Sol: tecla sí, tecla no, tecla sí, tecla no, tecla sí.',
              'Con la mano derecha: pulgar (1) en Do, dedo medio (3) en Mi y meñique (5) en Sol.',
            ],
            staff: { clef: 'treble', pitches: C_MAJOR.pitches },
            keys: C_MAJOR.pitches,
            listen: C_MAJOR.pitches,
          },
          {
            kind: 'practice',
            title: 'Toca Do mayor',
            instructions: 'Pulsa las tres notas a la vez.',
            task: 'chord',
            items: [C_MAJOR],
            clef: 'treble',
            goal: 3,
          },
          {
            kind: 'explain',
            title: 'El arpegio',
            text: [
              'Un arpegio es el acorde tocado nota a nota: Do, Mi, Sol. Mismos dedos, una nota cada vez.',
            ],
            staff: { clef: 'treble', pitches: C_MAJOR.pitches },
            keys: C_MAJOR.pitches,
            listen: [...C_MAJOR.pitches, 72],
          },
          {
            kind: 'practice',
            title: 'Arpegio de Do mayor',
            instructions: 'Toca Do, Mi y Sol en orden, de grave a agudo.',
            task: 'arpeggio',
            items: [C_MAJOR],
            clef: 'treble',
            goal: 3,
          },
          {
            kind: 'explain',
            title: 'Do, Fa y Sol',
            text: [
              'Con la misma forma (tecla sí, tecla no) salen Fa mayor (Fa-La-Do) y Sol mayor (Sol-Si-Re).',
              'Do, Fa y Sol son los tres acordes principales de Do mayor: con ellos se acompañan muchísimas canciones.',
            ],
            keys: [...F_MAJOR.pitches, ...G_MAJOR.pitches],
            listen: [...C_MAJOR.pitches, ...F_MAJOR.pitches, ...G_MAJOR.pitches],
          },
          {
            kind: 'practice',
            title: 'Cambia de acorde',
            instructions: 'Toca el acorde que se pide, las tres notas a la vez.',
            task: 'chord',
            items: [C_MAJOR, F_MAJOR, G_MAJOR],
            clef: 'treble',
            goal: 6,
          },
        ],
      },
    ],
  },
  {
    id: 'challenges',
    title: 'Ponme a prueba',
    summary: 'Retos sin ayudas para medir lo que ya sabes. Se guarda tu mejor resultado.',
    lessons: [
      {
        id: 'challenge-treble',
        title: 'Reto: clave de sol',
        summary: 'Quince notas de Do4 a Do5, sin pistas.',
        testOnly: true,
        steps: [
          {
            kind: 'practice',
            title: 'Clave de sol',
            instructions: 'Toca la nota que ves, en su octava exacta.',
            task: 'play',
            pool: [...WHITE_C4_B4, 72],
            clef: 'treble',
            showStaff: true,
            goal: 15,
          },
        ],
      },
      {
        id: 'challenge-both',
        title: 'Reto: las dos claves',
        summary: 'Diez notas en clave de sol y diez en clave de fa.',
        testOnly: true,
        steps: [
          {
            kind: 'practice',
            title: 'Clave de sol',
            instructions: 'Toca la nota que ves, en su octava exacta.',
            task: 'play',
            pool: [...WHITE_C4_B4, 72],
            clef: 'treble',
            showStaff: true,
            goal: 10,
          },
          {
            kind: 'practice',
            title: 'Clave de fa',
            instructions: 'Toca la nota que ves, en su octava exacta.',
            task: 'play',
            pool: BASS_C3_C4,
            clef: 'bass',
            showStaff: true,
            goal: 10,
          },
        ],
      },
      {
        id: 'challenge-chords',
        title: 'Reto: Do, Fa y Sol',
        summary: 'Nueve acordes seguidos, sin ver las teclas.',
        testOnly: true,
        steps: [
          {
            kind: 'practice',
            title: 'Acordes',
            instructions: 'Toca el acorde que se pide, las tres notas a la vez.',
            task: 'chord',
            items: [C_MAJOR, F_MAJOR, G_MAJOR],
            clef: 'treble',
            goal: 9,
          },
        ],
      },
    ],
  },
];
