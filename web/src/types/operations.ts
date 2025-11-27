import type { JSONContent } from '@tiptap/core';

export type OperationActor = 'local' | 'remote';

export type OperationKind = 'insert' | 'delete' | 'format' | 'resolution' | 'unknown';

export type OperationDiff = {
  start: number;
  end: number;
  removedText: string;
  addedText: string;
};

export type OperationEntry = {
  id: string;
  timestamp: number;
  actor: OperationActor;
  kind: OperationKind;
  summary: string;
  snapshotText: string;
  snapshotJson: JSONContent;
  diff?: OperationDiff;
  conflictsWith: string[];
  resolutionOf?: string;
};


