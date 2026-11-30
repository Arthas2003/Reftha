export interface YouTubeStoryboardFrame {
  sheetDataUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
  cols: number;
  rows: number;
  col: number;
  row: number;
  timestamp: number;
  title: string;
  author: string;
}

export function fetchYouTubeFrame(
  videoId: string,
  timestampSec?: number
): Promise<YouTubeStoryboardFrame | null>;
