export const transcriptionStatuses = [
  'queued',
  'processing',
  'completed',
  'failed',
] as const;
export type TranscriptionStatus = (typeof transcriptionStatuses)[number];
export type Recording = {
  originalName: string;
  sizeBytes: number;
  transcriptionStatus: TranscriptionStatus;
};
