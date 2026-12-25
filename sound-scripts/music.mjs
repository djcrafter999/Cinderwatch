/**
 * Cinderwatch's music: one theme of 16 bars, played seven ways, a cue for
 * each map. The key is D, the note of the watchtower's horn and the beacon
 * (sounds.mjs), so a call in the night never clashes with what is playing.
 *
 *   sh sound-scripts/build.sh          renders and encodes everything
 *   node sound-scripts/music.mjs       only the WAVs, into data/audio-out/
 */
import { BELL, MAJOR, MINOR, PIANO, RATE, bandpass, buffer, deg, highpass, hz, lowpass, mix, noise, normalize, partials, play, reverb, rng, seamless, shape, stats, triad, voice, wav } from './lib/synth.mjs';

const D4 = hz('D4');

// The theme, in 4/4: [degree, beats] per bar, and the chord root of each bar.
const A = {
  melody: [
    [[5, 3], [4, 1]], [[3, 2], [1, 2]], [[2, 1], [3, 1], [4, 2]], [[5, 4]],
    [[8, 2], [7, 1], [5, 1]], [[6, 2], [5, 1], [3, 1]], [[4, 2], [3, 1], [1, 1]], [[2, 4]],
  ],
  chords: [1, 6, 7, 3, 1, 6, 4, 5],
};
const B = {
  melody: [
    [[6, 2], [8, 2]], [[5, 3], [3, 1]], [[4, 2], [2, 2]], [[3, 4]],
    [[3, 1], [4, 1], [6, 2]], [[7, 2], [4, 2]], [[5, 2], [2, 2]], [[1, 4]],
  ],
  chords: [4, 1, 7, 3, 6, 7, 5, 1],
};
/** In major the chord on 7 is a sour one; the chord on 5 has the same two notes of the melody. */
const inMajor = (s) => ({ ...s, chords: s.chords.map((c) => (c === 7 ? 5 : c)) });

/** Notes ring this long past the last bar; that tail is laid over the first bars, so the loop has no gap. */
const TAIL = 7;
/**
 * Renders a loop of `seconds`. `render` writes the notes; `bed`, if given,
 * returns a steady background (wind, rumble) of the length it is asked for.
 * Set by loudness, so no map is louder than the next, and kept under full scale.
 */
const cue = (id, seconds, render, { wet = 0.3, size = 1.4, bed, loudness = 0.12 } = {}) => {
  const b = buffer(seconds + TAIL);
  render(b);
  reverb(b, { wet, size });
  const n = Math.floor(seconds * RATE);
  const loop = b.slice(0, n);
  for (let i = n; i < b.length; i++) loop[i - n] += b[i];
  if (bed !== undefined) mix(loop, seamless(bed(seconds + 2), 2));
  const { peak, rms } = stats(loop);
  wav(`data/audio-out/${id}.wav`, normalize(loop, Math.min(0.85, (peak * loudness) / rms), 0));
};

const LUTE = [[1, 0.6, 0.55], [2, 0.3, 0.3, 0.4], [3, 0.16, 0.18], [4, 0.08, 0.1], [5, 0.04, 0.07]];
const lute = (b, t, f, gain) => partials(b, t, f, LUTE, { gain, attack: 0.003 });
const piano = (b, t, f, gain) => partials(b, t, f, PIANO, { gain, attack: 0.006 });
const strings = (b, t, s, f, gain) =>
  voice(b, t, s, f, { harmonics: [[1, 1], [2, 0.5], [3, 0.3], [4, 0.15], [5, 0.1]], gain, attack: Math.min(0.5, s * 0.4), release: 0.7, vibrato: 0.004 });
const pipe = (b, t, s, f, gain) => voice(b, t, s * 0.92, f, { harmonics: [[1, 1], [2, 0.18], [3, 0.08]], gain, attack: 0.06, release: 0.2, vibrato: 0.006 });
const brass = (b, t, s, f, gain) => voice(b, t, s * 0.9, f, { harmonics: [[1, 1], [2, 0.6], [3, 0.35], [4, 0.18]], gain, attack: 0.18, release: 0.5, vibrato: 0.003, vrate: 4 });
const drone = (b, t, s, f, gain) => voice(b, t, s, f, { harmonics: [[1, 1], [2, 0.35], [3, 0.12]], gain, attack: Math.min(3, s / 2), release: 3, vibrato: 0.002, vrate: 0.2 });
/** A big soft drum. */
const drum = (b, t, gain, f = 62) => {
  partials(b, t, f, [[1, 1, 0.16], [1.6, 0.4, 0.07]], { gain, attack: 0.004 });
  mix(b, shape(lowpass(noise(0.2, 7 + Math.round(t * 50)), 300), (u) => Math.exp(-u * 30)), t, gain * 1.2);
};
const wind = (seed, centre, gain) => (s) =>
  shape(bandpass(noise(s, seed), centre, 0.8), (t) => gain * (0.55 + 0.3 * Math.sin(t * 0.45) + 0.15 * Math.sin(t * 1.13)));

const minor = (d) => deg(d, MINOR, D4);
const theme = [A, B];

// The outpost: a lute by the beacon, with quiet strings. Home, if a worn one.
cue('music_outpost', play(theme, 76), (b) =>
  play(theme, 76, {
    note: (t, d, s) => {
      lute(b, t, minor(d) * 2, 0.34);
      strings(b, t, s, minor(d), 0.035);
    },
    bar: (t, root, beat) => {
      const [x, y, z] = triad(root).map(minor);
      for (const [i, f] of [x / 2, y, z, y, x, y, z, y].entries()) lute(b, t + (i * beat) / 2, f, i === 0 ? 0.3 : 0.12);
      strings(b, t, beat * 4, x / 2, 0.05);
    },
  }),
);

// The frontier: the theme in F major on a pipe, a little faster. Open land, something to build.
{
  const F = hz('F4');
  const major = (d) => deg(d, MAJOR, F);
  const bright = theme.map(inMajor);
  cue('music_frontier', play(bright, 92), (b) =>
    play(bright, 92, {
      note: (t, d, s) => pipe(b, t, s, major(d), 0.2),
      bar: (t, root, beat) => {
        const [x, y, z] = triad(root).map((d) => major(d) / 2);
        for (const [i, f] of [x, z, y * 2, z, x, z, y * 2, z].entries()) lute(b, t + (i * beat) / 2, f, i % 4 === 0 ? 0.3 : 0.16);
        strings(b, t, beat * 4, x / 2, 0.05);
      },
    }),
  );
}

// The outer waste: wind, a low drone, and the theme's first notes far apart. Nobody here is a friend.
cue('music_outer_waste', play([A], 40), (b) =>
  play([A], 40, {
    note: (t, d, s) => {
      if (s > 2) brass(b, t, Math.min(s, 3.5), minor(d) / 2, 0.13);
      else piano(b, t, minor(d), 0.1);
    },
    bar: (t, root, beat) => {
      drone(b, t, beat * 4, D4 / 4, 0.13);
      drone(b, t, beat * 4, minor(triad(root)[2]) / 4, 0.07);
      drum(b, t, 0.22);
      drum(b, t + beat * 0.5, 0.12);
    },
  }), { bed: wind(201, 420, 0.32), size: 1.8, wet: 0.35 },
);

// The Ash-Warren: plucked low, close and careful, over a slow heartbeat.
cue('music_ash_warren', play(theme, 66), (b) =>
  play(theme, 66, {
    note: (t, d, s) => {
      piano(b, t, minor(d), 0.2);
      if (s > 2) piano(b, t + s / 2, minor(d) * 2, 0.05);
    },
    bar: (t, root, beat) => {
      const [x, , z] = triad(root).map(minor);
      strings(b, t, beat * 4, x / 4, 0.09);
      strings(b, t, beat * 4, z / 4, 0.05);
      for (const at of [0, 0.35, 2, 2.35]) drum(b, t + at * beat, at % 1 === 0 ? 0.24 : 0.14, 55);
    },
  }), { size: 1.7, wet: 0.4 },
);

// The Sunken Works: the theme as a broken music box, with machinery still ticking somewhere.
cue('music_sunken_works', play(theme, 72), (b) => {
  const r = rng(211);
  const box = BELL.map(([ratio, amp, decay, detune]) => [ratio, amp, decay * 0.35, detune]);
  const tick = (t, f, gain) => partials(b, t, f, [[1, 0.5, 0.03], [2.7, 0.4, 0.05], [4.1, 0.2, 0.03]], { gain, attack: 0.001 });
  play(theme, 72, {
    note: (t, d) => {
      if (r() > -0.75) partials(b, t, minor(d), box, { gain: 0.2 }); // one tooth in eight is missing
    },
    bar: (t, root, beat) => {
      const [x, y] = triad(root).map(minor);
      drone(b, t, beat * 4, x / 4, 0.09);
      drone(b, t, beat * 4, y / 2, 0.025);
      for (let i = 0; i < 8; i++) tick(t + (i * beat) / 2, i % 2 === 0 ? 620 : 480, i === 0 ? 0.16 : 0.08);
      tick(t + beat * 3.75, 210, 0.22);
    },
  });
}, { size: 1.8, wet: 0.35 });

// The Ember Deep: the theme at half speed on low brass, over the fire's own rumble.
cue('music_ember_deep', play([A], 44), (b) =>
  play([A], 44, {
    note: (t, d, s) => brass(b, t, s, minor(d) / 2, 0.16),
    bar: (t, root, beat) => {
      drone(b, t, beat * 4, D4 / 4, 0.12);
      drone(b, t, beat * 4, minor(triad(root)[1]) / 4, 0.07);
      strings(b, t, beat * 4, minor(root) / 2, 0.035);
      drum(b, t, 0.3, 48);
      drum(b, t + beat * 2, 0.18, 48);
    },
  }), { bed: (s) => shape(lowpass(noise(s, 221, 'brown'), 160), (t) => 0.16 + 0.06 * Math.sin(t * 0.7)), size: 1.8, wet: 0.35, loudness: 0.16 },
);

// The Kiln Vault: the fight music: drums, driving low strings and the theme on brass.
cue('music_kiln_vault', play([A, B, A], 126), (b) =>
  play([A, B, A], 126, {
    note: (t, d, s) => {
      brass(b, t, s, minor(d), 0.12);
      brass(b, t, s, minor(d) / 2, 0.1);
    },
    bar: (t, root, beat) => {
      const [x, , z] = triad(root).map(minor);
      for (let i = 0; i < 8; i++) lute(b, t + (i * beat) / 2, (i === 3 || i === 6 ? z : x) / 4, i % 4 === 0 ? 0.6 : 0.4);
      strings(b, t, beat * 4, x / 2, 0.05);
      for (const at of [0, 1.5, 2, 3, 3.5]) drum(b, t + at * beat, at === 0 ? 0.55 : 0.34, 58);
      for (const at of [1, 3]) mix(b, shape(highpass(noise(0.12, 231 + at), 2500), (u) => Math.exp(-u * 45)), t + at * beat, 0.09);
    },
  }), { wet: 0.22 },
);
