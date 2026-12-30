export interface AbcSynthModule {
  SynthController: typeof import('abcjs')['synth']['SynthController'];
  registerAudioContext: typeof import('abcjs')['synth']['registerAudioContext'];
  getMidiFile: typeof import('abcjs')['synth']['getMidiFile'];
}

let cachedAbcSynth: AbcSynthModule | null = null;
let abcSynthPromise: Promise<AbcSynthModule> | null = null;

export function getLoadedAbcSynth(): AbcSynthModule | null {
  return cachedAbcSynth;
}

export function getAbcSynth(): Promise<AbcSynthModule> {
  if (!cachedAbcSynth) {
    if (!abcSynthPromise) {
      abcSynthPromise = Promise.all([
        import('abcjs/src/synth/synth-controller'),
        import('abcjs/src/synth/register-audio-context'),
        import('abcjs/src/synth/get-midi-file'),
      ]).then(([scMod, regMod, midiMod]) => {
        const mod: AbcSynthModule = {
          SynthController: (scMod as { default?: AbcSynthModule['SynthController'] }).default ?? (scMod as unknown as AbcSynthModule['SynthController']),
          registerAudioContext: (regMod as { default?: AbcSynthModule['registerAudioContext'] }).default ?? (regMod as unknown as AbcSynthModule['registerAudioContext']),
          getMidiFile: (midiMod as { default?: AbcSynthModule['getMidiFile'] }).default ?? (midiMod as unknown as AbcSynthModule['getMidiFile']),
        };
        cachedAbcSynth = mod;
        return mod;
      });
    }
    return abcSynthPromise;
  }
  return Promise.resolve(cachedAbcSynth);
}

export async function downloadAbcMidi(
  doc: Document,
  source: string,
  transposeSteps: number,
  bpm: number,
): Promise<void> {
  const abcSynth = cachedAbcSynth ?? await getAbcSynth();
  const midiOptions: import('abcjs').MidiFileOptions & { bpm: number } = {
    midiOutputType: 'encoded',
    midiTranspose: transposeSteps,
    bpm,
  };
  const midiData: unknown = abcSynth.getMidiFile(source, midiOptions) as unknown;
  if (!midiData) return;
  const dataUrl = Array.isArray(midiData)
    ? (midiData as unknown[])[0]
    : midiData;
  if (typeof dataUrl !== 'string') return;
  const a = createEl('a');
  a.href = dataUrl;
  a.download = 'sheet-music.midi';
  doc.body.appendChild(a);
  a.click();
  doc.body.removeChild(a);
}
