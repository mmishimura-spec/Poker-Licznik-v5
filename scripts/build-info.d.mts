export interface BuildInfo {
  release: string | null; packageVersion: string; environment: string; kind: 'build' | 'dev';
  commit: string | null; dirty: boolean | null; builtAt: string | null;
}
export function buildInfo(options: { environment: string; command: string }): BuildInfo;
