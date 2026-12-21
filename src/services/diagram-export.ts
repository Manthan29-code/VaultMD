import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

function sanitizeFileStem(name: string): string {
  return (
    name
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'diagram'
  );
}

export const diagramExportService = {
  async shareDiagram(format: 'png' | 'svg', data: string, title: string): Promise<string> {
    const stem = sanitizeFileStem(title);
    const fileName = `${stem}-${Date.now()}.${format}`;
    const file = new File(Paths.cache, fileName);

    if (file.exists) {
      file.delete();
    }
    file.create({ overwrite: true });

    if (format === 'svg') {
      file.write(data);
    } else {
      const base64 = data.replace(/^data:image\/png;base64,/, '');
      file.write(base64, { encoding: 'base64' });
    }

    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      if (format === 'png') {
        await Sharing.shareAsync(file.uri, {
          mimeType: 'image/png',
          UTI: 'public.png',
          dialogTitle: `Export Diagram (PNG)`,
        });
      } else {
        try {
          await Sharing.shareAsync(file.uri, {
            mimeType: 'text/plain',
            UTI: 'public.svg-image',
            dialogTitle: `Export Diagram (SVG)`,
          });
        } catch {
          await Sharing.shareAsync(file.uri, {
            mimeType: 'image/svg+xml',
            UTI: 'public.svg-image',
            dialogTitle: `Export Diagram (SVG)`,
          });
        }
      }
    }

    return file.uri;
  },
};
