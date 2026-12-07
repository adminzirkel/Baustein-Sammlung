// Minimale Typen für die Node-Funktionen, die die Tests benutzen (ohne @types/node).
declare module 'node:child_process' {
  export function execFileSync(cmd: string, args: string[], opts?: { encoding?: 'utf8'; stdio?: unknown }): string;
}
declare module 'node:fs' {
  export function writeFileSync(path: string, data: Uint8Array | string): void;
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function readdirSync(path: string, opts: { withFileTypes: true }): { name: string; isDirectory(): boolean }[];
  export function mkdtempSync(prefix: string): string;
  export function rmSync(path: string, opts?: { recursive?: boolean; force?: boolean }): void;
}
declare module 'node:os' {
  export function tmpdir(): string;
}
