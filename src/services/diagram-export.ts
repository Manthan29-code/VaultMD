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
      await file.write(data, { encoding: 'utf8' });
    } else {
      const base64 = data.replace(/^data:image\/png;base64,/, '');
      await file.write(base64, { encoding: 'base64' });
    }

    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(file.uri, {
        mimeType: format === 'png' ? 'image/png' : 'image/svg+xml',
        dialogTitle: `Export Diagram (${format.toUpperCase()})`,
      });
    }

    return file.uri;
  },
};
