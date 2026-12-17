declare module 'abcjs/src/api/abc_tunebook_svg' {
  const renderAbc: typeof import('abcjs')['renderAbc'];
  export = renderAbc;
}

declare module 'abcjs/src/synth/synth-controller' {
  const SynthController: typeof import('abcjs')['synth']['SynthController'];
  export = SynthController;
}

declare module 'abcjs/src/synth/register-audio-context' {
  const registerAudioContext: typeof import('abcjs')['synth']['registerAudioContext'];
  export = registerAudioContext;
}

declare module 'abcjs/src/synth/get-midi-file' {
  const getMidiFile: typeof import('abcjs')['synth']['getMidiFile'];
  export = getMidiFile;
}
