/**
 * Everything the organist plays. All of it was written for this game.
 * Times are in beats. Notes are MIDI numbers, 60 is middle C.
 */
export type Tune = {
  bpm: number;
  /** Start, length, then the notes that sound together. */
  notes: readonly (readonly [number, number, ...number[]])[];
  /** When the building claps and stomps along. */
  claps?: readonly number[];
  stomps?: readonly number[];
  /** Soft stops and a closed lid, for background playing. */
  soft?: boolean;
  /** Total length in beats. */
  beats: number;
};

/** A fast run up the keys, `step` semitones at a time. */
const run = (from: number, to: number, start: number, length: number, step = 1) => {
  const count = Math.floor((to - from) / step);
  return Array.from({ length: count }, (_, i): [number, number, number] => [
    start + (i / count) * length,
    (length / count) * 1.6,
    from + i * step,
  ]);
};

/** Five steps up while the camera flies in, then the crowd answers. */
export const TIP_OFF: Tune = {
  bpm: 138,
  notes: [
    [0, 0.4, 48, 60, 64, 67],
    [0.5, 0.4, 50, 62, 65, 69],
    [1, 0.4, 52, 64, 67, 72],
    [1.5, 0.9, 53, 65, 69, 74],
    [2.5, 0.4, 52, 64, 67, 72],
    [3, 1.7, 55, 67, 71, 74, 79],
  ],
  claps: [5, 5.5, 6],
  beats: 7,
};

/** A boogie figure that moves up a step each time the crowd answers it. */
const BOOGIE_CLIMB: Tune = {
  bpm: 132,
  notes: [
    [0, 0.45, 38, 62, 74], [0.5, 0.45, 66, 78], [1, 0.45, 69, 81], [1.5, 0.4, 71, 83],
    [4, 0.45, 40, 64, 76], [4.5, 0.45, 68, 80], [5, 0.45, 71, 83], [5.5, 0.4, 73, 85],
    [8, 0.45, 42, 66, 78], [8.5, 0.45, 70, 82], [9, 0.45, 73, 85], [9.5, 0.45, 75, 87],
    [10, 0.45, 43, 67, 79], [10.5, 0.45, 71, 83], [11, 0.45, 74, 86], [11.5, 0.4, 76, 88],
    [12, 0.5, 45, 69, 73, 76, 81], [12.75, 0.5, 45, 69, 73, 76, 81], [13.5, 1.4, 38, 66, 69, 74, 78],
  ],
  claps: [2, 2.5, 3, 6, 6.5, 7, 15, 15.5],
  beats: 17,
};

/** Short chords that push off the beat, twice, then a run into the last one. */
const PUSH_CHORDS: Tune = {
  bpm: 126,
  notes: [
    [0, 0.5, 41, 65, 69, 72], [0.75, 0.5, 39, 63, 67, 70], [1.5, 0.35, 41, 65, 69, 72],
    [4, 0.5, 44, 68, 72, 75], [4.75, 0.5, 46, 70, 74, 77], [5.5, 0.35, 48, 72, 76, 79],
    ...run(65, 77, 8, 1, 2),
    [9, 1.6, 41, 69, 72, 77, 81],
  ],
  claps: [2, 2.5, 3, 6, 6.5, 7, 11, 11.5, 12],
  beats: 13,
};

/** Two stomps and two claps to the bar, getting louder. The organ stays out of it. */
const STOMP_CLAP: Tune = {
  bpm: 104,
  notes: [],
  stomps: [0, 1, 4, 5, 8, 9, 12, 13],
  claps: [2, 2.5, 6, 6.5, 10, 10.5, 14, 14.5, 15],
  beats: 16,
};

export const QUIET_MOMENTS: readonly Tune[] = [STOMP_CLAP, PUSH_CHORDS, STOMP_CLAP, BOOGIE_CLIMB];

export const STREAK_OF_THREE: Tune = {
  bpm: 140,
  notes: [...run(55, 72, 0, 0.8), [0.9, 0.35, 44, 68, 72, 75, 80], [1.5, 0.35, 46, 70, 74, 77, 82], [2.1, 1.5, 48, 72, 76, 79, 84]],
  stomps: [0.9, 1.5, 2.1],
  claps: [4, 4.5, 5],
  beats: 6,
};

export const STREAK_OF_FIVE: Tune = {
  bpm: 140,
  notes: [
    ...run(48, 74, 0, 1.2),
    [1.4, 0.4, 41, 65, 69, 72, 77], [2.1, 0.4, 43, 67, 71, 74, 79], [2.8, 0.4, 45, 69, 73, 76, 81],
    [3.5, 0.4, 47, 71, 75, 78, 83], [4.2, 2.6, 40, 68, 71, 76, 80, 83],
    ...run(76, 88, 4.6, 1.6, 2),
  ],
  stomps: [1.4, 2.1, 2.8, 3.5, 4.2],
  claps: [7, 7.5, 8, 8.5],
  beats: 9,
};

/** Climbs in minor thirds, so it never lands: the game is not over yet. */
export const OVERTIME: Tune = {
  bpm: 112,
  notes: [[0, 0.7, 36, 60, 63, 67], [1, 0.7, 39, 63, 66, 70], [2, 0.7, 42, 66, 69, 73], [3, 2.4, 45, 69, 72, 76, 81]],
  stomps: [0, 1, 2, 3],
  claps: [6, 6.5, 7],
  beats: 8,
};

export const VICTORY: Tune = {
  bpm: 126,
  notes: [
    ...run(53, 70, 0, 1),
    [1, 0.9, 41, 65, 69, 72, 77], [2, 0.45, 43, 67, 71, 74, 79], [2.5, 0.45, 43, 67, 71, 74, 79], [3, 0.9, 45, 69, 72, 76, 81],
    [4, 0.9, 41, 65, 69, 72, 77], [5, 0.9, 43, 67, 71, 74, 79], [6, 4, 36, 60, 67, 72, 76, 79, 84],
    [7, 0.45, 88], [7.5, 0.45, 86], [8, 0.45, 88], [8.5, 1.4, 91],
  ],
  claps: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22],
  beats: 23,
};

/** Doors are open, seats are filling, and the organist is warming up. */
export const WARM_UP: Tune = {
  bpm: 76,
  soft: true,
  notes: [
    [0, 3.7, 39, 55, 58, 62], [0.5, 1, 67], [2, 0.66, 70], [2.66, 0.34, 72], [3, 1, 70],
    [4, 3.7, 36, 55, 58, 63], [4.5, 1, 67], [6, 1.5, 63],
    [8, 3.7, 41, 56, 60, 63], [8.5, 1, 68], [10, 0.66, 72], [10.66, 0.34, 75], [11, 1, 72],
    [12, 3.7, 46, 56, 60, 62], [12.5, 1, 74], [14, 0.66, 72], [14.66, 1.3, 70],
    [16, 3.7, 43, 53, 58, 62], [16, 0.66, 70], [16.66, 0.34, 74], [17, 1.2, 77], [18.5, 1.2, 74],
    [20, 3.7, 36, 52, 58, 64], [20, 1.2, 76], [21.33, 0.6, 79], [22, 0.66, 76], [22.66, 1.2, 72],
    [24, 1.8, 41, 56, 60, 63], [24, 0.9, 68], [25, 0.9, 72], [26, 1.8, 46, 56, 62, 65], [26, 0.6, 74], [26.66, 1.2, 77],
    [28, 3.6, 39, 55, 60, 63], [28, 3.2, 75],
  ],
  beats: 38,
};
