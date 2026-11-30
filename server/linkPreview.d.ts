export interface WebLinkPreviewResult {
  imageUrl: string;
  title: string;
  author: string;
  sourceUrl: string;
}

export function fetchLinkPreview(rawUrl: string): Promise<WebLinkPreviewResult | null>;
