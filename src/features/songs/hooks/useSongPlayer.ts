import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NormalizedMidiNote } from '../../../core/midi/types';
import { parseMidiFile } from '../../../core/music/midiFile';
import type { MusicalDocument } from '../../../core/music/types';
import {
  groupByOnset,
  keyboardRangeFor,
  pitchesSoundingAt,
  songEnd,
} from '../services/timeline';

/** Segundos de cuenta atrás al empezar, para que las primeras notas caigan. */
export const LEAD_IN_S = 2;
// En modo espera, una nota tocada hasta este margen (s) antes de que llegue a
// la línea cuenta como acierto: nadie toca exactamente a tiempo.
const EARLY_HIT_S = 0.2;

const EMPTY: number[] = [];

/**
 * Reproductor de una canción cargada (MIDI): transporte, velocidad y modo
 * espera. La posición NO se acumula por frame: se calcula desde un ancla
 * (`posición + (ahora − instante del ancla) × velocidad`), así no deriva.
 * La posición vive en refs (`getPosition`) para que el piano roll la lea en su
 * propio bucle sin re-renderizar React a 60 fps; el estado de React solo
 * cambia en eventos discretos (play/pausa, notas objetivo, espera).
 */
export function useSongPlayer() {
  const [song, setSong] = useState<MusicalDocument | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeedState] = useState(1);
  const [waitMode, setWaitModeState] = useState(true);
  // Notas que el teclado debe marcar ahora y si el modo espera está parado.
  const [targets, setTargets] = useState<number[]>(EMPTY);
  const [waiting, setWaiting] = useState(false);

  const anchorPosRef = useRef(-LEAD_IN_S);
  const anchorTimeRef = useRef(0);
  const playingRef = useRef(false);
  const speedRef = useRef(1);
  const waitModeRef = useRef(true);
  const waitingRef = useRef(false);
  const nextGroupRef = useRef(0);
  const hitRef = useRef<Set<number>>(new Set());

  const groups = useMemo(() => (song ? groupByOnset(song.notes) : []), [song]);
  const end = useMemo(() => (song ? songEnd(song.notes) : 0), [song]);
  const range = useMemo(
    () => (song ? keyboardRangeFor(song.notes) : undefined),
    [song],
  );

  const getPosition = useCallback(() => {
    if (!playingRef.current || waitingRef.current) {
      return anchorPosRef.current;
    }
    return (
      anchorPosRef.current +
      ((performance.now() - anchorTimeRef.current) / 1000) * speedRef.current
    );
  }, []);

  // Fija el ancla en la posición actual (antes de cambiar velocidad, pausar...).
  const reanchor = useCallback(
    (position = getPosition()) => {
      anchorPosRef.current = position;
      anchorTimeRef.current = performance.now();
    },
    [getPosition],
  );

  const setWaitingBoth = (value: boolean) => {
    waitingRef.current = value;
    setWaiting(value);
  };

  const pause = useCallback(() => {
    reanchor();
    playingRef.current = false;
    setPlaying(false);
  }, [reanchor]);

  const restart = useCallback(() => {
    reanchor(-LEAD_IN_S);
    nextGroupRef.current = 0;
    hitRef.current = new Set();
    setWaitingBoth(false);
    setTargets(EMPTY);
  }, [reanchor]);

  const play = useCallback(() => {
    if (!song) {
      return;
    }
    if (getPosition() >= end) {
      restart();
    }
    reanchor();
    playingRef.current = true;
    setPlaying(true);
  }, [song, end, getPosition, reanchor, restart]);

  const togglePlay = useCallback(() => {
    if (playingRef.current) {
      pause();
    } else {
      play();
    }
  }, [pause, play]);

  const setSpeed = useCallback(
    (value: number) => {
      reanchor();
      speedRef.current = value;
      setSpeedState(value);
    },
    [reanchor],
  );

  const setWaitMode = useCallback(
    (value: boolean) => {
      reanchor();
      waitModeRef.current = value;
      setWaitModeState(value);
      hitRef.current = new Set();
      setWaitingBoth(false);
    },
    [reanchor],
  );

  const loadFile = useCallback(
    async (file: File) => {
      try {
        const doc = parseMidiFile(await file.arrayBuffer(), file.name);
        playingRef.current = false;
        setPlaying(false);
        setSong(doc);
        setError(null);
        restart();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'No se pudo leer el archivo.');
      }
    },
    [restart],
  );

  // Pasa al siguiente acorde en modo espera y reanuda desde donde se paró.
  const advanceGroup = useCallback(() => {
    nextGroupRef.current += 1;
    hitRef.current = new Set();
    if (waitingRef.current) {
      reanchor(anchorPosRef.current);
      setWaitingBoth(false);
    }
  }, [reanchor]);

  // Bucle del transporte: solo corre mientras suena. Decide paradas del modo
  // espera, el final de la canción y qué teclas marcar.
  useEffect(() => {
    if (!playing) {
      return;
    }
    let frame = 0;
    let lastTargets = '';
    const tick = () => {
      let position = getPosition();
      const group = groups[nextGroupRef.current];

      if (waitModeRef.current) {
        if (group && !waitingRef.current && position >= group.time) {
          if (group.pitches.every((pitch) => hitRef.current.has(pitch))) {
            advanceGroup(); // ya lo había tocado (un poco antes de tiempo)
          } else {
            reanchor(group.time);
            position = group.time;
            setWaitingBoth(true);
          }
        }
      } else {
        while (groups[nextGroupRef.current] && groups[nextGroupRef.current].time < position) {
          nextGroupRef.current += 1;
        }
      }

      const nextTargets = waitingRef.current
        ? group.pitches.filter((pitch) => !hitRef.current.has(pitch))
        : pitchesSoundingAt(song?.notes ?? EMPTY_NOTES, position);
      const key = nextTargets.join(',');
      if (key !== lastTargets) {
        lastTargets = key;
        setTargets(nextTargets.length > 0 ? nextTargets : EMPTY);
      }

      if (position >= end) {
        reanchor(end);
        playingRef.current = false;
        setPlaying(false);
        setTargets(EMPTY);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, groups, end, song, getPosition, reanchor, advanceGroup]);

  const handleMidiEvent = useCallback(
    (event: NormalizedMidiNote | null) => {
      if (!event || event.type !== 'note-on' || !playingRef.current || !waitModeRef.current) {
        return;
      }
      const group = groups[nextGroupRef.current];
      if (!group || !group.pitches.includes(event.pitch)) {
        return; // notas de más no penalizan: solo se espera a las correctas
      }
      if (!waitingRef.current && group.time - getPosition() > EARLY_HIT_S) {
        return; // demasiado pronto: aún no es su turno
      }
      hitRef.current.add(event.pitch);
      if (waitingRef.current) {
        if (group.pitches.every((pitch) => hitRef.current.has(pitch))) {
          advanceGroup();
        } else {
          setTargets(group.pitches.filter((pitch) => !hitRef.current.has(pitch)));
        }
      }
    },
    [groups, getPosition, advanceGroup],
  );

  return {
    song,
    error,
    loadFile,
    playing,
    togglePlay,
    pause,
    restart,
    speed,
    setSpeed,
    waitMode,
    setWaitMode,
    waiting,
    targets,
    range,
    getPosition,
    handleMidiEvent,
  };
}

const EMPTY_NOTES: MusicalDocument['notes'] = [];
