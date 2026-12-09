import type { NoteEntry } from './notes';

export interface StreamStageResult {
  stageIndex: number;
  stageNumber: string;
  delayMs: number;
  completedAt: string;
  elapsedMs: number;
  runtime: string;
  boundary: string;
}

export type PageData =
  | {
      route: 'overview';
      builtAt: string;
    }
  | {
      route: 'ssg';
      builtAt: string;
      buildId: string;
    }
  | {
      route: 'isr';
      generatedAt: string;
      generationId: string;
      ttlSeconds: number;
      swrSeconds: number;
      tag: string;
    }
  | {
      route: 'revalidate';
      generatedAt: string;
      generationId: string;
      ttlSeconds: number;
      swrSeconds: number;
      tag: string;
    }
  | {
      route: 'ssr';
      renderedAt: string;
      requestId: string;
      name: string;
      url: string;
      nodeVersion: string;
      esaContext: {
        hostname: string;
        protocol: string;
        clientAddress: string;
        traceId: string;
      };
      headers: Array<{ name: string; value: string }>;
    }
  | {
      route: 'streaming';
      shellIso: string;
      resolvedStages?: StreamStageResult[];
    }
  | {
      route: 'api-demo';
    }
  | {
      route: 'actions';
      notes: NoteEntry[];
    }
  | {
      route: 'not-found';
      pathname: string;
    };

export interface InitialAppData {
  pathname: string;
  page: PageData;
}
