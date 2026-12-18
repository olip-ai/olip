export const release: '1.0.0';
export const maxBytes: number;
export interface Schema {
  readonly id: string;
  readonly wire: '0.1' | '0.2';
  readonly name: string;
  readonly url: string;
  readonly sha256: string;
}
export const schemas: readonly Schema[];
export interface Issue {
  code: string;
  path: string;
  message: string;
  line?: number;
}
export interface Report {
  release: typeof release;
  schema: string | null;
  valid: boolean;
  stage: 'input' | 'schema' | 'valid';
  issues: Issue[];
  total: number;
  truncated: boolean;
}
export function validateJson(id: string, source: string): Report;
export type DigestResult =
  | {status: 'invalid'; result: Report}
  | {status: 'noncanonical' | 'unavailable'}
  | {status: 'match' | 'mismatch'; digest: string; canonical: string};
export function checkConsentDigest(source: string): Promise<DigestResult>;
