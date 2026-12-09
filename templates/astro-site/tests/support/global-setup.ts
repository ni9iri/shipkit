import type { TestProject } from 'vitest/node';
import { startPreviewServer } from './preview-server.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    baseUrl: string;
  }
}

/** Vitest runs the returned teardown whether the tests passed, failed or were interrupted. */
export default async function setup(project: TestProject) {
  const server = await startPreviewServer();
  project.provide('baseUrl', server.baseUrl);
  return server.stop;
}
