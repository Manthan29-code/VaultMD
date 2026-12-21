import type { DiagramKind } from '@/bridge';

export interface ActiveDiagramPayload {
  noteId: string;
  noteTitle: string;
  kind: DiagramKind;
  source: string;
  svg?: string;
}

let activeDiagram: ActiveDiagramPayload | null = null;

export const diagramSession = {
  set(payload: ActiveDiagramPayload): void {
    activeDiagram = payload;
  },
  get(): ActiveDiagramPayload | null {
    return activeDiagram;
  },
  clear(): void {
    activeDiagram = null;
  },
};
