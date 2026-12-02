export type AudioAnalysisResult = {
  bpm?: number | null;
  warnings?: string[];
  style?: string | null;
  error?: string;
};
export const analyzeAudio = async (
  decode: () => Promise<Float32Array>,
  tempo: (pcm: Float32Array) => { bpm: number | null; warnings: string[] },
): Promise<AudioAnalysisResult> => {
  try {
    const pcm = await decode();
    return tempo(pcm);
  } catch(error) { return {error:error instanceof Error ? error.message : String(error)}; }
};
