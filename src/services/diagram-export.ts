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
      const mimeType = format === 'png' ? 'image/png' : 'image/svg+xml';
      try {
        await Sharing.shareAsync(file.uri, {
          mimeType,
          dialogTitle: `Export Diagram (${format.toUpperCase()})`,
        });
      } catch {
        await Sharing.shareAsync(file.uri, {
          mimeType: 'application/octet-stream',
          dialogTitle: `Export Diagram (${format.toUpperCase()})`,
        });
      }
    }

    return file.uri;
  },
};
