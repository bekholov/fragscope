export type VoicePacket = { speaker: string; tick: number; order: number; packet: Buffer };

export function snappyDecompress(input: Buffer): Buffer;
export function withoutVoices(data: Buffer, keep?: Set<string>): Buffer | null;
export function readVoices(
  source: string, startTick: number, endTick: number, speakers: string[],
): Promise<VoicePacket[]>;
export function writeQuietDemo(
  source: string, target: string, startTick: number, endTick: number, speakers?: string[],
): Promise<boolean>;
