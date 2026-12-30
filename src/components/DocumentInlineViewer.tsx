import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import DOMPurify from 'dompurify';
import {
  ChevronLeft,
  ChevronRight,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Maximize2,
  RotateCw,
  ScrollText,
  Table2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { MarkdownView } from './MarkdownView';
import { btnSecondaryCls } from './FlowbiteUI';
import {
  isCsvDoc,
  isJsonDoc,
  isMarkdownDoc,
  parseCsvRows,
} from '../lib/documentPreview';
import type { ExternalPreviewTarget } from '../lib/documentPreview';
import { copyTextSafely, safeExternalUrl } from '../lib/format';
import type { DocumentItem } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

// ---------- Safe React converter for sanitized DOCX HTML ----------
function safeDataImageSrc(raw: string): string | null {
  if (/^data:image\/(png|jpe?g|gif|webp|bmp);base64,/i.test(raw)) return raw;
  return safeExternalUrl(raw);
}

function domNodeToReact(node: Node, key: string): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const children = Array.from(el.childNodes).map((child, idx) =>
    domNodeToReact(child, `${key}-${idx}`)
  );

  switch (tag) {
    case 'h1':
      return (
        <h1 key={key} className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-2 mb-4 tracking-tight">
          {children}
        </h1>
      );
    case 'h2':
      return (
        <h2 key={key} className="font-display text-xl font-semibold text-slate-900 dark:text-white mt-6 mb-3 pb-1.5 border-b border-slate-200 dark:border-slate-700">
          {children}
        </h2>
      );
    case 'h3':
      return (
        <h3 key={key} className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 mt-5 mb-2">
          {children}
        </h3>
      );
    case 'h4':
    case 'h5':
    case 'h6':
      return (
        <h4 key={key} className="text-base font-semibold text-slate-800 dark:text-slate-200 mt-4 mb-1.5">
          {children}
        </h4>
      );
    case 'p':
      return (
        <p key={key} className="my-2.5 text-[15px] leading-[1.7] text-slate-800 dark:text-slate-200">
          {children}
        </p>
      );
    case 'br':
      return <br key={key} />;
    case 'strong':
    case 'b':
      return (
        <strong key={key} className="font-semibold text-slate-900 dark:text-white">
          {children}
        </strong>
      );
    case 'em':
    case 'i':
      return (
        <em key={key} className="italic">
          {children}
        </em>
      );
    case 'u':
      return <u key={key}>{children}</u>;
    case 's':
    case 'del':
      return <del key={key}>{children}</del>;
    case 'sup':
      return <sup key={key}>{children}</sup>;
    case 'sub':
      return <sub key={key}>{children}</sub>;
    case 'ul':
      return (
        <ul key={key} className="my-3 pl-5 list-disc space-y-1.5 text-[15px] leading-relaxed text-slate-800 dark:text-slate-200">
          {children}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key} className="my-3 pl-5 list-decimal space-y-1.5 text-[15px] leading-relaxed text-slate-800 dark:text-slate-200">
          {children}
        </ol>
      );
    case 'li':
      return <li key={key}>{children}</li>;
    case 'blockquote':
      return (
        <blockquote key={key} className="my-4 px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 italic text-slate-700 dark:text-slate-200">
          {children}
        </blockquote>
      );
    case 'table':
      return (
        <div key={key} className="my-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
          <table className="w-full text-sm text-left text-slate-700 dark:text-slate-200 border-collapse">
            {children}
          </table>
        </div>
      );
    case 'thead':
      return (
        <thead key={key} className="bg-slate-50 dark:bg-slate-800 font-semibold border-b border-slate-200 dark:border-slate-700">
          {children}
        </thead>
      );
    case 'tbody':
      return <tbody key={key} className="divide-y divide-slate-200 dark:divide-slate-700">{children}</tbody>;
    case 'tr':
      return <tr key={key}>{children}</tr>;
    case 'th':
      return (
        <th
          key={key}
          colSpan={Number(el.getAttribute('colspan')) || undefined}
          rowSpan={Number(el.getAttribute('rowspan')) || undefined}
          className="px-3 py-2 border-r last:border-r-0 border-slate-200 dark:border-slate-700 font-semibold"
        >
          {children}
        </th>
      );
    case 'td':
      return (
        <td
          key={key}
          colSpan={Number(el.getAttribute('colspan')) || undefined}
          rowSpan={Number(el.getAttribute('rowspan')) || undefined}
          className="px-3 py-2 border-r last:border-r-0 border-slate-200 dark:border-slate-700 align-top"
        >
          {children}
        </td>
      );
    case 'a': {
      const href = safeExternalUrl(el.getAttribute('href') ?? '');
      if (!href) return <span key={key}>{children}</span>;
      return (
        <a
          key={key}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-700 dark:text-blue-400 underline underline-offset-2 hover:text-blue-800 dark:hover:text-blue-300"
        >
          {children}
        </a>
      );
    }
    case 'img': {
      const src = safeDataImageSrc(el.getAttribute('src') ?? '');
      if (!src) return null;
      return (
        <img
          key={key}
          src={src}
          alt={el.getAttribute('alt') ?? 'Image du document'}
          className="my-4 max-w-full h-auto rounded-lg border border-slate-200 dark:border-slate-700"
        />
      );
    }
    default:
      return <span key={key}>{children}</span>;
  }
}

// ---------- PDF Canvas Viewer ----------
function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  scale,
}: {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  scale: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendering, setRendering] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;
    setRendering(true);

    pdfDoc
      .getPage(pageNumber)
      .then((page) => {
        if (cancelled || !canvasRef.current) return;
        const canvas = canvasRef.current;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale });
        const scaledViewport = page.getViewport({ scale: scale * dpr });

        canvas.width = Math.floor(scaledViewport.width);
        canvas.height = Math.floor(scaledViewport.height);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        renderTask = page.render({
          canvas,
          viewport: scaledViewport,
        });
        return renderTask.promise;
      })
      .catch((err: unknown) => {
        const name = (err as { name?: string })?.name;
        if (name !== 'RenderingCancelledException' && !cancelled) {
          // Handled silently per page
        }
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDoc, pageNumber, scale]);

  return (
    <div className="relative flex justify-center">
      <div className="relative bg-white shadow-sm border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden">
        {rendering && (
          <div className="absolute inset-0 bg-white/70 flex items-center justify-center text-xs text-slate-500 z-10">
            Rendu page {pageNumber}…
          </div>
        )}
        <canvas ref={canvasRef} className="block max-w-full" />
      </div>
    </div>
  );
}

interface PdfCanvasViewerProps {
  source: ArrayBuffer | string;
  title: string;
  onDownload?: () => void;
  fallbackUrl?: string | null;
}

export function PdfCanvasViewer({ source, title, onDownload, fallbackUrl }: PdfCanvasViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [scale, setScale] = useState(1.1);
  const [viewMode, setViewMode] = useState<'single' | 'scroll'>('scroll');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [basePageWidth, setBasePageWidth] = useState<number>(595);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg('');
    setPdfDoc(null);
    setNumPages(0);
    setPageNumber(1);
    setPageInput('1');

    const initParam =
      typeof source === 'string'
        ? { url: source }
        : { data: new Uint8Array(source.slice(0)) };

    const task = pdfjsLib.getDocument(initParam);
    task.promise
      .then(async (doc) => {
        if (cancelled) {
          await task.destroy();
          return;
        }
        const firstPage = await doc.getPage(1);
        const vp = firstPage.getViewport({ scale: 1 });
        setBasePageWidth(vp.width);
        const availWidth = (containerRef.current?.clientWidth ?? 800) - 48;
        const fitScale = Math.max(0.5, Math.min(1.6, availWidth / vp.width));
        setScale(Number(fitScale.toFixed(2)));
        setNumPages(doc.numPages);
        setPdfDoc(doc);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg(
            typeof source === 'string'
              ? 'Impossible de charger ce PDF directement (le serveur distant bloque peut-être la lecture intégrée).'
              : 'Impossible d’afficher ce PDF. Le fichier est peut-être protégé par mot de passe ou endommagé.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      task.destroy().catch(() => undefined);
    };
  }, [source]);

  useEffect(() => {
    setPageInput(String(pageNumber));
  }, [pageNumber]);

  const handleFitWidth = () => {
    const availWidth = (containerRef.current?.clientWidth ?? 800) - 48;
    const fitScale = Math.max(0.4, Math.min(2.5, availWidth / basePageWidth));
    setScale(Number(fitScale.toFixed(2)));
  };

  const commitPageInput = () => {
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed) && numPages > 0) {
      const clamped = Math.max(1, Math.min(numPages, parsed));
      setPageNumber(clamped);
      setPageInput(String(clamped));
    } else {
      setPageInput(String(pageNumber));
    }
  };

  const pagesToRender = useMemo(() => {
    if (!numPages) return [];
    if (viewMode === 'single') return [pageNumber];
    // Cap simultaneous canvases slightly on huge PDFs by offering single-page seamlessly
    const maxScrollPages = Math.min(numPages, 40);
    return Array.from({ length: maxScrollPages }, (_, i) => i + 1);
  }, [numPages, viewMode, pageNumber]);

  return (
    <div ref={containerRef} className="w-full h-full flex flex-col min-h-0">
      {/* Sticky viewer toolbar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'scroll' ? 'single' : 'scroll')}
            title={viewMode === 'scroll' ? 'Afficher page par page' : 'Afficher tout en défilement'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ScrollText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {viewMode === 'scroll' ? 'Défilement' : 'Page unique'}
            </span>
          </button>

          {numPages > 0 && viewMode === 'single' && (
            <div className="inline-flex items-center gap-1 text-xs tabular-nums">
              <button
                type="button"
                disabled={pageNumber <= 1}
                onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                aria-label="Page précédente"
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <input
                type="text"
                inputMode="numeric"
                aria-label="Numéro de page"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={commitPageInput}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitPageInput();
                }}
                className="w-10 text-center py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:border-blue-600"
              />
              <span className="text-slate-500 dark:text-slate-400">/ {numPages}</span>
              <button
                type="button"
                disabled={pageNumber >= numPages}
                onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
                aria-label="Page suivante"
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {numPages > 0 && viewMode === 'scroll' && (
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums px-1.5">
              {numPages} page{numPages > 1 ? 's' : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.4, Number((s - 0.15).toFixed(2))))}
            aria-label="Zoom arrière"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="w-12 text-center text-xs font-medium text-slate-700 dark:text-slate-200 tabular-nums">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.8, Number((s + 0.15).toFixed(2))))}
            aria-label="Zoom avant"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFitWidth}
            title="Ajuster à la largeur"
            aria-label="Ajuster à la largeur"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Ajuster</span>
          </button>
        </div>
      </div>

      {/* Scrollable canvas area */}
      <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-5 space-y-4">
        {loading && (
          <div className="h-full flex items-center justify-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">Chargement du PDF…</p>
          </div>
        )}

        {!loading && errorMsg && (
          <div className="h-full flex items-center justify-center">
            <div className="max-w-md text-center p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <FileText className="w-9 h-9 mx-auto text-blue-700 dark:text-blue-400 mb-3" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {title}
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {errorMsg}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                {fallbackUrl && (
                  <a
                    href={fallbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={btnSecondaryCls}
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Ouvrir le lien</span>
                  </a>
                )}
                {onDownload && (
                  <button type="button" onClick={onDownload} className={btnSecondaryCls}>
                    <Download className="w-4 h-4" />
                    <span>Télécharger</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {!loading && pdfDoc && (
          <>
            {pagesToRender.map((p) => (
              <PdfPageCanvas key={p} pdfDoc={pdfDoc} pageNumber={p} scale={scale} />
            ))}
            {viewMode === 'scroll' && numPages > 40 && (
              <div className="text-center py-4">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                  Aperçu limité aux 40 premières pages en mode défilement ({numPages} pages au total).
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPageNumber(41);
                    setViewMode('single');
                  }}
                  className={btnSecondaryCls}
                >
                  Parcourir les pages suivantes
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ---------- DOCX Preview Viewer ----------
export function DocxPreviewViewer({
  arrayBuffer,
  title,
  onDownload,
}: {
  arrayBuffer: ArrayBuffer;
  title: string;
  onDownload: () => void;
}) {
  const [nodes, setNodes] = useState<ReactNode[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg('');
    setNodes(null);

    mammoth
      .convertToHtml({ arrayBuffer: arrayBuffer.slice(0) })
      .then((result) => {
        if (cancelled) return;
        const fragment = DOMPurify.sanitize(result.value, {
          ALLOWED_TAGS: [
            'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'strong', 'b', 'em', 'i',
            'u', 's', 'del', 'sup', 'sub', 'ul', 'ol', 'li', 'blockquote',
            'table', 'thead', 'tbody', 'tr', 'th', 'td', 'a', 'img', 'span', 'div',
          ],
          ALLOWED_ATTR: ['href', 'src', 'alt', 'colspan', 'rowspan'],
          RETURN_DOM_FRAGMENT: true,
        });
        const converted = fragment
          ? Array.from(fragment.childNodes).map((child, idx) =>
              domNodeToReact(child, `docx-${idx}`)
            )
          : [];
        setNodes(converted);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg(
            'Impossible de lire ce fichier Word directement. Vous pouvez le télécharger pour l’ouvrir sur votre appareil.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [arrayBuffer]);

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <p className="text-sm text-slate-500 dark:text-slate-400">Mise en page du document Word…</p>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="h-full flex items-center justify-center p-4">
        <div className="max-w-md text-center p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <FileText className="w-9 h-9 mx-auto text-blue-700 dark:text-blue-400 mb-3" />
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{errorMsg}</p>
          <button type="button" onClick={onDownload} className={`${btnSecondaryCls} mt-5`}>
            <Download className="w-4 h-4" />
            <span>Télécharger</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full overflow-auto p-3 sm:p-6">
      <article className="mx-auto max-w-[78ch] min-h-[70%] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-10 break-words [overflow-wrap:anywhere]">
        {nodes && nodes.length > 0 ? (
          nodes
        ) : (
          <p className="text-sm italic text-slate-500 dark:text-slate-400">
            Ce document Word ne contient aucun texte lisible.
          </p>
        )}
      </article>
    </div>
  );
}

// ---------- Image Preview Viewer ----------
export function ImagePreviewViewer({ src, title }: { src: string; title: string }) {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  return (
    <div className="w-full h-full flex flex-col min-h-0">
      <div className="shrink-0 flex items-center justify-center gap-1.5 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))))}
          aria-label="Zoom arrière"
          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span className="w-12 text-center text-xs font-medium text-slate-700 dark:text-slate-200 tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
          aria-label="Zoom avant"
          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setRotation(0);
          }}
          className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          Ajuster
        </button>
        <button
          type="button"
          onClick={() => setRotation((r) => (r + 90) % 360)}
          aria-label="Pivoter de 90°"
          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <RotateCw className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-4 sm:p-6">
        <img
          src={src}
          alt={title}
          style={{
            transform: `scale(${zoom}) rotate(${rotation}deg)`,
            transformOrigin: 'center center',
          }}
          className="max-w-full max-h-[75dvh] rounded-lg border border-slate-200 dark:border-slate-800 object-contain transition-transform duration-150 bg-white dark:bg-slate-900"
        />
      </div>
    </div>
  );
}

// ---------- Text / Markdown / CSV / JSON Viewer ----------
export function TextPreviewViewer({ text, doc }: { text: string; doc: DocumentItem }) {
  const isMd = isMarkdownDoc(doc);
  const isCsv = isCsvDoc(doc);
  const isJson = isJsonDoc(doc);
  const [view, setView] = useState<'formatted' | 'raw'>(isMd || isCsv ? 'formatted' : 'raw');
  const [copied, setCopied] = useState(false);

  const formattedJson = useMemo(() => {
    if (!isJson) return text;
    try {
      return JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      return text;
    }
  }, [isJson, text]);

  const csvData = useMemo(() => {
    if (!isCsv) return null;
    return parseCsvRows(text, doc.file_name);
  }, [isCsv, text, doc.file_name]);

  const handleCopy = async () => {
    const ok = await copyTextSafely(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div className="w-full h-full flex flex-col min-h-0">
      <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center gap-1.5">
          {(isMd || isCsv) && (
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setView('formatted')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  view === 'formatted'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {isCsv ? <Table2 className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{isCsv ? 'Tableau' : 'Aperçu'}</span>
              </button>
              <button
                type="button"
                onClick={() => setView('raw')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  view === 'raw'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Source</span>
              </button>
            </div>
          )}
          {!isMd && !isCsv && (
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 px-1">
              {doc.file_name || 'texte'}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copié' : 'Copier'}</span>
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-6">
        {isMd && view === 'formatted' ? (
          <div className="mx-auto max-w-[78ch] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-10">
            <MarkdownView content={text} />
          </div>
        ) : isCsv && view === 'formatted' && csvData && csvData.headers.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  {csvData.headers.map((header, idx) => (
                    <th key={idx} className="px-3.5 py-2.5 whitespace-nowrap">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {csvData.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    {csvData.headers.map((_, cIdx) => (
                      <td key={cIdx} className="px-3.5 py-2 text-slate-700 dark:text-slate-200 whitespace-nowrap tabular-nums">
                        {row[cIdx] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <pre className="mx-auto max-w-5xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 text-xs sm:text-sm font-mono leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
            {isJson ? formattedJson : text}
          </pre>
        )}
      </div>
    </div>
  );
}

// ---------- External Link Embed Viewer ----------
export function ExternalEmbedViewer({
  target,
  originalUrl,
  title,
}: {
  target: ExternalPreviewTarget;
  originalUrl: string;
  title: string;
}) {
  const [reloadKey, setReloadKey] = useState(0);

  if (target.kind === 'image') {
    return <ImagePreviewViewer src={target.src} title={title} />;
  }

  if (target.kind === 'pdf') {
    return <PdfCanvasViewer source={target.src} title={title} fallbackUrl={originalUrl} />;
  }

  return (
    <div className="w-full h-full flex flex-col min-h-0">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs">
        <span className="text-slate-500 dark:text-slate-400 truncate">
          Aperçu intégré · <strong className="font-medium text-slate-700 dark:text-slate-200">{target.label}</strong>
          {!target.isNativeEmbed && (
            <span className="hidden md:inline">
              {' '}— si la page reste blanche, ce site refuse l’affichage intégré
            </span>
          )}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Recharger
          </button>
          <a
            href={originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Nouvel onglet</span>
          </a>
        </div>
      </div>

      <div className="flex-1 min-h-0 p-2 sm:p-4">
        <iframe
          key={reloadKey}
          src={target.src}
          title={title}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
          allow="fullscreen; autoplay; encrypted-media"
          referrerPolicy="no-referrer"
          className="w-full h-full min-h-[55vh] rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
        />
      </div>
    </div>
  );
}
