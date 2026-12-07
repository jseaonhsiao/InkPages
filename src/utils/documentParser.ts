import { SourceFileMeta } from '../types';

export interface ParsedDocumentResult {
  suggestedTitle: string;
  bodyText: string;
  paragraphs: string[];
  sourceFile: SourceFileMeta;
  warning?: string;
}

function stripExtension(filename: string): string {
  return filename.replace(/\.(docx|doc|pdf|txt|md)$/i, '').trim();
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function parseDocx(file: File): Promise<{ paragraphs: string[]; warning?: string }> {
  const mammothMod = await import('mammoth');
  const mammoth = mammothMod.default ?? mammothMod;
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  const rawText = result.value || '';
  const paragraphs = rawText
    .replace(/\r\n/g, '\n')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (paragraphs.length === 0) {
    return {
      paragraphs: [],
      warning: '未能从该 Word 文档中读取到正文文字（可能是纯图片文档），你可以手动补充正文内容。',
    };
  }
  return { paragraphs };
}

interface PdfTextItemLike {
  str?: string;
  transform?: number[];
  hasEOL?: boolean;
}

async function parsePdf(
  file: File
): Promise<{ paragraphs: string[]; pageCount: number; warning?: string }> {
  const [pdfjsLib, workerMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  const allParagraphs: string[] = [];

  for (let pageNum = 1; pageNum <= pageCount; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const items = content.items as PdfTextItemLike[];

    let currentParagraph = '';
    let lastY: number | null = null;
    let lastHeight = 12;

    for (const item of items) {
      const text = (item.str ?? '').replace(/\s+/g, ' ');
      if (!text.trim()) continue;

      const y = item.transform ? item.transform[5] : null;
      const height = item.transform ? Math.max(8, Math.abs(item.transform[0]) || 12) : 12;

      if (lastY !== null && y !== null) {
        const yDiff = Math.abs(lastY - y);
        if (yDiff > lastHeight * 1.65) {
          if (currentParagraph.trim()) {
            allParagraphs.push(currentParagraph.trim());
          }
          currentParagraph = text.trim();
        } else if (yDiff > lastHeight * 0.4) {
          const needsSpace =
            /[a-zA-Z0-9]$/.test(currentParagraph) && /^[a-zA-Z0-9]/.test(text.trim());
          currentParagraph += (needsSpace ? ' ' : '') + text.trim();
        } else {
          currentParagraph += text;
        }
      } else {
        currentParagraph += text.trim();
      }

      if (y !== null) {
        lastY = y;
        lastHeight = height;
      }
    }

    if (currentParagraph.trim()) {
      allParagraphs.push(currentParagraph.trim());
    }
  }

  if (allParagraphs.length === 0) {
    return {
      paragraphs: [],
      pageCount,
      warning:
        '该 PDF 未包含可提取的文本层（可能为扫描图片版 PDF）。原文件已保留，你可以在下方文本框中补充正文以便小组成员划线批注。',
    };
  }

  return { paragraphs: allParagraphs, pageCount };
}

export async function parseUploadedManuscript(file: File): Promise<ParsedDocumentResult> {
  const lower = file.name.toLowerCase();
  const suggestedTitle = stripExtension(file.name);
  const downloadUrl = URL.createObjectURL(file);

  if (lower.endsWith('.docx')) {
    const { paragraphs, warning } = await parseDocx(file);
    return {
      suggestedTitle,
      paragraphs,
      bodyText: paragraphs.join('\n\n'),
      sourceFile: {
        name: file.name,
        format: 'word',
        sizeBytes: file.size,
        downloadUrl,
      },
      warning,
    };
  }

  if (lower.endsWith('.doc')) {
    return {
      suggestedTitle,
      paragraphs: [],
      bodyText: '',
      sourceFile: {
        name: file.name,
        format: 'word',
        sizeBytes: file.size,
        downloadUrl,
      },
      warning:
        '检测到旧版二进制 .doc 格式，浏览器无法直接提取段落。建议另存为 .docx 或 .pdf 后重新上传，或直接将正文粘贴至下方预览框。',
    };
  }

  if (lower.endsWith('.pdf')) {
    const { paragraphs, pageCount, warning } = await parsePdf(file);
    return {
      suggestedTitle,
      paragraphs,
      bodyText: paragraphs.join('\n\n'),
      sourceFile: {
        name: file.name,
        format: 'pdf',
        sizeBytes: file.size,
        pageCount,
        downloadUrl,
      },
      warning,
    };
  }

  if (lower.endsWith('.txt') || lower.endsWith('.md')) {
    const raw = await file.text();
    const paragraphs = raw
      .replace(/\r\n/g, '\n')
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    return {
      suggestedTitle,
      paragraphs,
      bodyText: paragraphs.join('\n\n'),
      sourceFile: {
        name: file.name,
        format: 'text',
        sizeBytes: file.size,
        downloadUrl,
      },
    };
  }

  URL.revokeObjectURL(downloadUrl);
  throw new Error('仅支持上传 Word (.docx / .doc)、PDF (.pdf) 或纯文本 (.txt / .md) 文件。');
}
