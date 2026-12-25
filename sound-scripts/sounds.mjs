/**
 * Cinderwatch's effects and ambience: fights, skills, the Old Stoker, the
 * beacon, the calls of the night and the ash rain. Everything is
 * synthesized here, with no recordings, and comes out the same on every run.
 * docs/design.md (Sound) lists what each one is for.
 *
 *   sh sound-scripts/build.sh          renders and encodes everything
 *   node sound-scripts/sounds.mjs      only the WAVs, into data/audio-out/
 */
import { BELL, CHIME, RATE, bandpass, buffer, highpass, hz, lowpass, mix, noise, normalize, partials, reverb, rng, seamless, shape, voice, wav } from './lib/synth.mjs';

const out = (id, buf, peak) => wav(`data/audio-out/${id}.wav`, normalize(buf, peak));
const fading = (rate) => (t) => Math.exp(-t * rate);
/** Rises to full at `top` seconds, then dies away at `rate`. */
const swell = (top, rate) => (t) => (t < top ? (t / top) ** 2 : Math.exp(-(t - top) * rate));

/** Filtered noise that dies away: a thump (low cutoff) or a scatter (high). */
const thump = (seconds, seed, cutoff, rate) => shape(lowpass(noise(seconds, seed), cutoff), fading(rate));
/** A tone sliding from one pitch to another: the body of a blow. */
const slide = (buf, t, from, to, seconds, gain) => {
  const start = Math.floor(t * RATE);
  const n = Math.min(Math.ceil(seconds * RATE), buf.length - start);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const k = i / n;
    phase += (Math.PI * 2 * from * (to / from) ** k) / RATE;
    buf[start + i] += Math.sin(phase) * gain * (1 - k) ** 2 * Math.min(1, i / 60);
  }
};
/** Rushing air whose brightness follows `cutoff`. */
const rush = (seconds, seed, cutoff, env, floor = 150) => shape(highpass(lowpass(noise(seconds, seed), cutoff), floor), env);
/** `count` tiny snaps at random times between `from` and `to`: embers, sparks, grit. */
const crackle = (buf, seed, count, from, to, gain) => {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const t = from + ((r() + 1) / 2) * (to - from);
    const snap = shape(bandpass(noise(0.03, seed * 1000 + i + 1), 1200 + (r() + 1) * 1600, 1.5), fading(180));
    mix(buf, snap, t, gain * (0.3 + (r() + 1) * 0.5));
  }
};

// --- Fights ---------------------------------------------------------------------

for (const [i, [seed, low, crack]] of [[11, 150, 1500], [12, 130, 1900], [13, 170, 1200]].entries()) {
  // hit_1 to hit_3: a blow that lands, or an axe on a dead tree
  const b = buffer(0.4);
  mix(b, thump(0.3, seed, 500, 32), 0, 1.6);
  mix(b, shape(bandpass(noise(0.08, seed + 20), crack, 1.2), fading(70)), 0, 0.7);
  slide(b, 0, low, low * 0.4, 0.18, 0.5);
  out(`hit_${i + 1}`, b, 0.7);
}
{ // sear: fire, frost, poison or a spat gland hurts somebody. Often heard, so small
  const b = buffer(0.4);
  mix(b, rush(0.35, 31, (t) => 5000 - t * 9000, swell(0.015, 16), 900), 0, 0.6);
  slide(b, 0, 240, 110, 0.12, 0.25);
  out('sear', b, 0.45);
}
{ // fall: something falls and does not get up; ash scatters
  const b = buffer(1.3);
  mix(b, thump(0.5, 41, 260, 14), 0, 2.6);
  slide(b, 0, 110, 38, 0.35, 0.6);
  mix(b, thump(0.3, 42, 400, 26), 0.17, 1);
  mix(b, rush(1, 43, (t) => 3000 - t * 2200, swell(0.05, 6), 700), 0.12, 0.25);
  out('fall', b, 0.75);
}

// --- Skills ---------------------------------------------------------------------

{ // firebolt: a flame catches and flies off
  const b = buffer(0.9);
  mix(b, rush(0.8, 51, (t) => 500 + 3800 * Math.exp(-((t - 0.12) ** 2) / 0.01), swell(0.1, 7)), 0, 0.9);
  slide(b, 0.03, 180, 420, 0.25, 0.22);
  crackle(b, 52, 9, 0.08, 0.55, 0.5);
  out('firebolt', b, 0.65);
}
{ // ignite: somebody starts to burn
  const b = buffer(0.9);
  mix(b, rush(0.8, 55, (t) => 1800 - t * 1500, swell(0.05, 6)), 0, 0.8);
  crackle(b, 56, 14, 0.02, 0.6, 0.6);
  out('ignite', b, 0.55);
}
{ // frost_nova: ice bursts outwards and rings
  const b = buffer(3);
  mix(b, rush(0.6, 61, (t) => 7000 - t * 9000, swell(0.02, 9), 1200), 0, 0.5);
  for (const [i, n] of ['D7', 'A6', 'F6', 'E6', 'D6', 'A5'].entries()) partials(b, 0.02 + i * 0.045, hz(n), CHIME, { gain: 0.2 });
  slide(b, 0, 160, 60, 0.25, 0.4);
  out('frost_nova', reverb(b, { wet: 0.3 }), 0.65);
}
{ // venom_strike: a fast cut, then something wet
  const b = buffer(0.7);
  mix(b, rush(0.25, 71, (t) => 2500 + 14000 * t, swell(0.06, 22), 1500), 0, 0.8);
  for (const [t, f] of [[0.1, 320], [0.17, 410], [0.23, 280], [0.31, 520]]) slide(b, t, f, f * 1.7, 0.07, 0.28);
  out('venom_strike', b, 0.6);
}

// --- The Old Stoker ---------------------------------------------------------------

{ // stoker_warning: iron scrapes and heat builds: tiles are marked, move
  const b = buffer(1.9);
  for (const [r, a] of [[1, 0.4], [1.41, 0.3], [2.76, 0.18], [4.1, 0.1]]) partials(b, 0, 92 * r, [[1, a, 0.6, 0.6]], { gain: 0.7, attack: 0.05 });
  mix(b, rush(1.6, 81, (t) => 300 + 1500 * t, (t) => (t < 1.2 ? (t / 1.2) ** 2 : Math.exp(-(t - 1.2) * 14))), 0, 0.6);
  out('stoker_warning', reverb(b, { wet: 0.2 }), 0.7);
}
{ // backdraft_warning: the kilns breathe in for as long as the tiles are marked (3.5 s): hide
  const b = buffer(3.6);
  const rise = (t) => (t < 3.35 ? (t / 3.35) ** 1.6 : Math.exp(-(t - 3.35) * 30));
  mix(b, rush(3.6, 85, (t) => 200 + 260 * t * t, rise), 0, 0.8);
  const hum = buffer(3.6);
  let phase = 0;
  for (let i = 0; i < hum.length; i++) {
    const t = i / RATE;
    phase += (Math.PI * 2 * (55 + 12 * t * t)) / RATE;
    hum[i] = (Math.sin(phase) + 0.4 * Math.sin(phase * 2)) * rise(t);
  }
  mix(b, hum, 0, 0.35);
  out('backdraft_warning', b, 0.75);
}
{ // rake_coals: iron drags through live coals
  const b = buffer(1);
  mix(b, shape(bandpass(noise(0.6, 91), 1500, 0.8), (t) => swell(0.08, 7)(t) * (0.6 + 0.4 * Math.sin(t * 190))), 0, 1.4);
  mix(b, thump(0.4, 92, 350, 18), 0.05, 1.4);
  crackle(b, 93, 22, 0.05, 0.75, 0.7);
  out('rake_coals', b, 0.75);
}
{ // slag_burst: a shovelful of slag hits the floor
  const b = buffer(1.3);
  mix(b, thump(0.6, 95, 300, 11), 0, 2.6);
  slide(b, 0, 130, 36, 0.4, 0.7);
  mix(b, rush(1.1, 96, (t) => 4500 - t * 3800, swell(0.03, 5), 800), 0.03, 0.35);
  crackle(b, 97, 16, 0.08, 0.9, 0.5);
  out('slag_burst', b, 0.8);
}
{ // backdraft: the kilns breathe out
  const b = buffer(3);
  mix(b, shape(lowpass(noise(2.9, 101, 'brown'), 400), swell(0.08, 2.4)), 0, 1.6);
  mix(b, rush(2.6, 102, (t) => 3500 * Math.exp(-t * 1.6) + 200, swell(0.06, 2.6)), 0, 0.8);
  slide(b, 0, 90, 28, 0.9, 0.7);
  crackle(b, 103, 26, 0.2, 1.8, 0.4);
  out('backdraft', b, 0.89);
}

// --- The beacon -------------------------------------------------------------------

for (const [i, seed] of [111, 121, 131].entries()) {
  // beacon_fire_1 to 3: five seconds of a big fire each. The game overlaps them (modules/nightwatch/client.ts), so each fades in and out
  const s = 5;
  const edge = (t) => Math.sin((Math.PI / 2) * Math.min(1, t / 0.6, (s - t) / 0.6));
  const b = buffer(s);
  mix(b, shape(lowpass(noise(s, seed, 'brown'), 320), (t) => 0.8 + 0.2 * Math.sin(t * 5.3 + i) * Math.sin(t * 2.1)), 0, 1.3);
  mix(b, rush(s, seed + 1, 900, (t) => 0.7 + 0.3 * Math.sin(t * 3.7 + i * 2), 200), 0, 0.18);
  crackle(b, seed + 2, 34, 0.2, 4.7, 0.5);
  out(`beacon_fire_${i + 1}`, shape(b, edge), 0.55);
}
{ // beacon_fed: fuel goes on, the fire roars up, and the beacon's note answers
  const b = buffer(3.4);
  mix(b, rush(2, 141, (t) => 400 + 2600 * Math.exp(-((t - 0.35) ** 2) / 0.06), swell(0.35, 2.6)), 0, 0.9);
  mix(b, shape(lowpass(noise(2, 142, 'brown'), 300), swell(0.3, 2.2)), 0, 1.4);
  crackle(b, 143, 24, 0.1, 1.5, 0.5);
  for (const [t, n] of [[0.35, 'D4'], [0.5, 'A4'], [0.65, 'D5']]) partials(b, t, hz(n), CHIME, { gain: 0.16, attack: 0.02 });
  out('beacon_fed', reverb(b, { wet: 0.25 }), 0.7);
}
{ // beacon_low: the watch bell, twice, small and worried; the fire gutters under it
  const b = buffer(4.6);
  const small = BELL.map(([r, a, d, detune]) => [r, a, d * 0.4, detune]);
  for (const t of [0, 0.55]) partials(b, t, hz('A4'), small, { gain: 0.35 });
  mix(b, rush(1.6, 151, 1200, (t) => fading(2)(t) * (0.5 + 0.5 * Math.sin(t * 38)), 250), 0.1, 0.35);
  out('beacon_low', reverb(b, { size: 1.4, wet: 0.3 }), 0.7);
}

// --- The calls of the night ---------------------------------------------------------

/** The watchtower's horn: a held brass note with a breath of air at the front. */
const horn = (buf, t, seconds, note, gain, seed) => {
  const v = buffer(seconds + 0.6);
  voice(v, 0, seconds, hz(note), { harmonics: [[1, 1], [2, 0.75], [3, 0.55], [4, 0.35], [5, 0.22], [6, 0.12]], gain: 0.3, attack: 0.12, release: 0.45, vibrato: 0.004, vrate: 4.5 });
  lowpass(v, (s) => 350 + 1500 * Math.min(1, s / 0.35));
  mix(v, rush(0.25, seed, 1500, swell(0.05, 18), 300), 0, 0.12);
  mix(buf, v, t, gain);
};
{ // nightfall: two long notes, falling: the Shades are out
  const b = buffer(6.5);
  horn(b, 0, 1.1, 'D4', 0.9, 161);
  horn(b, 0, 1.1, 'D3', 0.7, 162);
  horn(b, 1.45, 2, 'A3', 0.9, 163);
  horn(b, 1.45, 2, 'A2', 0.8, 164);
  out('nightfall', reverb(b, { size: 1.8, wet: 0.35 }), 0.6);
}
{ // stalkers: three short blasts and a long one a half step up, over drums: everyone to the gate
  const b = buffer(6.5);
  for (const [i, t] of [0, 0.38, 0.76].entries()) {
    horn(b, t, 0.2, 'A3', 0.9, 171 + i);
    horn(b, t, 0.2, 'D3', 0.7, 175 + i);
  }
  horn(b, 1.14, 2, 'Bb3', 1, 178);
  horn(b, 1.14, 2, 'D3', 0.9, 179);
  for (const t of [0, 0.38, 0.76, 1.14, 1.9, 2.28]) {
    mix(b, thump(0.5, 180 + Math.round(t * 100), 180, 12), t, 1.5);
    slide(b, t, 95, 45, 0.3, 0.45);
  }
  out('stalkers', reverb(b, { size: 1.8, wet: 0.35 }), 0.89);
}
{ // light_back: the dark is over: three rising bells, major at last
  const b = buffer(6);
  for (const [t, n] of [[0, 'D4'], [0.4, 'F#4'], [0.8, 'A4'], [1.2, 'D5']]) partials(b, t, hz(n), CHIME.map(([r, a, d]) => [r, a, d * 1.4]), { gain: 0.3, attack: 0.008 });
  out('light_back', reverb(b, { size: 1.6, wet: 0.4 }), 0.6);
}

// --- Weather ----------------------------------------------------------------------

{ // ash_rain (loop): dry flakes and grit pattering down, with a slow wind behind
  const s = 13;
  const b = rush(s, 191, 5200, () => 1, 1400);
  shape(b, (t) => 0.16 + 0.03 * Math.sin(t * 1.1) * Math.sin(t * 0.37));
  mix(b, shape(bandpass(noise(s, 192), 320, 0.7), (t) => 0.5 + 0.3 * Math.sin((t * Math.PI * 2) / 6)), 0, 0.45);
  const r = rng(193);
  for (let i = 0; i < 520; i++) {
    const t = ((r() + 1) / 2) * (s - 0.05);
    mix(b, shape(bandpass(noise(0.02, 5000 + i), 1800 + (r() + 1) * 1700, 2), fading(260)), t, 0.25 + (r() + 1) * 0.35);
  }
  wav('data/audio-out/ash_rain.wav', normalize(seamless(b, 1), 0.6, 0));
}
