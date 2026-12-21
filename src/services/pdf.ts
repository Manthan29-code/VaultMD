import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { PREVIEW_PRINT_CSS } from '@/generated/preview-html';
import { sanitizeZipSegment } from '@/markdown/zip-paths';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const PRINT_LIGHT_STYLESHEET = `
  @page {
    margin: 16mm;
    size: auto;
  }
  :root {
    --bg: #ffffff !important;
    --surface: #f7f8fa !important;
    --surface-variant: #eceef2 !important;
    --text: #111318 !important;
    --muted: #4b5563 !important;
    --primary: #274777 !important;
    --on-primary: #ffffff !important;
    --primary-container: #e3ecff !important;
    --outline: #d1d5db !important;
    --error: #ba1a1a !important;
    --error-container: #ffdad6 !important;
  }
  html, body {
    background: #ffffff !important;
    color: #111318 !important;
    font-size: 14px;
  }
  #content {
    padding: 0;
  }
  h1, h2, h3, h4 {
    break-after: avoid;
    page-break-after: avoid;
  }
  pre, .code-card, .diagram-card, .callout, details, img, tr {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .code-copy-btn, .diagram-expand-btn {
    display: none !important;
  }
  .table-scroll {
    overflow: visible !important;
  }
  table {
    width: 100%;
    table-layout: auto;
  }
`;

export function buildPrintableHtml(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)}</title>
<style>${PREVIEW_PRINT_CSS}\n${PRINT_LIGHT_STYLESHEET}</style>
</head>
<body>
<main id="content">${bodyHtml}</main>
</body>
</html>`;
}

export const pdfService = {
  async exportHtmlToPdf(title: string, bodyHtml: string): Promise<string> {
    const html = buildPrintableHtml(title, bodyHtml);
    const { uri } = await Print.printToFileAsync({ html });

    // Copy to Paths.cache with a clean filename so ExpoSharing's FileProvider can always read it
    const safeStem = sanitizeZipSegment(title, 'note');
    const targetFile = new File(Paths.cache, `${safeStem}.pdf`);
    if (targetFile.exists) {
      targetFile.delete();
    }

    let shareUri = uri;
    try {
      const printedFile = new File(uri);
      await printedFile.copy(targetFile, { overwrite: true });
      shareUri = targetFile.uri;
    } catch {
      // Fallback to original uri if copy is unsupported on web/platform
      shareUri = uri;
    }

    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      try {
        await Sharing.shareAsync(shareUri, {
          mimeType: 'application/pdf',
          UTI: 'com.adobe.pdf',
          dialogTitle: `Export ${safeStem}.pdf`,
        });
        return shareUri;
      } catch {
        // In Expo Go on Android, expo-print's temp URI sits outside the scoped ExperienceData cache,
        // so FilePermissionModule rejects shareAsync. Fall back to the system Print / Save-as-PDF dialog.
        await Print.printAsync({ html });
        return shareUri;
      }
    }

    await Print.printAsync({ html });
    return shareUri;
  },
};
