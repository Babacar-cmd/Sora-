import { extractYouTubeId } from './firestoreStore';
import { safeExternalUrl } from './format';
import type { DocumentItem } from '../types';

export type ExternalPreviewTarget =
  | { kind: 'image'; src: string; label: string }
  | { kind: 'pdf'; src: string; label: string }
  | { kind: 'iframe'; src: string; label: string; isNativeEmbed: boolean };

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|svg|bmp|avif)(?:$|[?#])/i;
const PDF_EXT_RE = /\.pdf(?:$|[?#])/i;

export function getFileExtension(fileName: string): string {
  const parts = fileName.trim().toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() ?? '' : '';
}

export function isMarkdownDoc(doc: DocumentItem): boolean {
  const ext = getFileExtension(doc.file_name);
  return ext === 'md' || ext === 'markdown' || doc.mime_type === 'text/markdown';
}

export function isCsvDoc(doc: DocumentItem): boolean {
  const ext = getFileExtension(doc.file_name);
  return ext === 'csv' || ext === 'tsv' || doc.mime_type === 'text/csv';
}

export function isJsonDoc(doc: DocumentItem): boolean {
  const ext = getFileExtension(doc.file_name);
  return ext === 'json' || doc.mime_type === 'application/json';
}

export function isDocxDoc(doc: DocumentItem): boolean {
  const ext = getFileExtension(doc.file_name);
  return (
    doc.doc_type === 'docx' ||
    ext === 'docx' ||
    doc.mime_type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
}

export function normalizeBlobMime(blob: Blob, doc: DocumentItem): Blob {
  if (blob.type && blob.type !== 'application/octet-stream') return blob;
  const ext = getFileExtension(doc.file_name);
  let targetType = doc.mime_type && doc.mime_type !== 'application/octet-stream' ? doc.mime_type : '';
  if (!targetType) {
    if (doc.doc_type === 'pdf' || ext === 'pdf') targetType = 'application/pdf';
    else if (ext === 'png') targetType = 'image/png';
    else if (ext === 'jpg' || ext === 'jpeg') targetType = 'image/jpeg';
    else if (ext === 'webp') targetType = 'image/webp';
    else if (ext === 'gif') targetType = 'image/gif';
    else if (ext === 'svg') targetType = 'image/svg+xml';
    else if (ext === 'txt' || ext === 'md') targetType = 'text/plain;charset=utf-8';
  }
  return targetType ? new Blob([blob], { type: targetType }) : blob;
}

export function resolveExternalPreview(rawUrl: string): ExternalPreviewTarget | null {
  const safeHref = safeExternalUrl(rawUrl);
  if (!safeHref) return null;

  let parsed: URL;
  try {
    parsed = new URL(safeHref);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  // YouTube
  const ytId = extractYouTubeId(safeHref);
  if (ytId && (host.includes('youtube.com') || host.includes('youtu.be'))) {
    return {
      kind: 'iframe',
      src: `https://www.youtube.com/embed/${ytId}`,
      label: 'YouTube',
      isNativeEmbed: true,
    };
  }

  // Google Drive files
  if (host === 'drive.google.com') {
    const fileMatch = path.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch) {
      return {
        kind: 'iframe',
        src: `https://drive.google.com/file/d/${fileMatch[1]}/preview`,
        label: 'Google Drive',
        isNativeEmbed: true,
      };
    }
    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam) && (path === '/open' || path === '/uc')) {
      return {
        kind: 'iframe',
        src: `https://drive.google.com/file/d/${idParam}/preview`,
        label: 'Google Drive',
        isNativeEmbed: true,
      };
    }
  }

  // Google Docs / Sheets / Slides
  if (host === 'docs.google.com') {
    const docMatch = path.match(/\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/);
    if (docMatch) {
      const kindMap: Record<string, string> = {
        document: 'Google Docs',
        spreadsheets: 'Google Sheets',
        presentation: 'Google Slides',
      };
      return {
        kind: 'iframe',
        src: `https://docs.google.com/${docMatch[1]}/d/${docMatch[2]}/preview`,
        label: kindMap[docMatch[1]] ?? 'Google Docs',
        isNativeEmbed: true,
      };
    }
  }

  // Direct image URL
  if (IMAGE_EXT_RE.test(path)) {
    return { kind: 'image', src: safeHref, label: host.replace(/^www\./, '') };
  }

  // Direct PDF URL
  if (PDF_EXT_RE.test(path)) {
    return { kind: 'pdf', src: safeHref, label: host.replace(/^www\./, '') };
  }

  // Generic web link
  return {
    kind: 'iframe',
    src: safeHref,
    label: host.replace(/^www\./, ''),
    isNativeEmbed: false,
  };
}

export function parseCsvRows(raw: string, fileName = ''): { headers: string[]; rows: string[][] } {
  const cleaned = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = cleaned.split('\n').filter((line) => line.length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };

  const first = lines[0];
  let delimiter = ',';
  if (getFileExtension(fileName) === 'tsv' || first.includes('\t')) {
    delimiter = '\t';
  } else if ((first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0)) {
    delimiter = ';';
  }

  const parseLine = (line: string): string[] => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const parsed = lines.slice(0, 501).map(parseLine);
  const headers = parsed[0] ?? [];
  const rows = parsed.slice(1);
  return { headers, rows };
}
