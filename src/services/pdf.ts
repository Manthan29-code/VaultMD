import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { PREVIEW_PRINT_CSS } from '@/generated/preview-html';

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

    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        UTI: 'com.adobe.pdf',
        dialogTitle: `Export ${title}.pdf`,
      });
    }

    return uri;
  },
};
