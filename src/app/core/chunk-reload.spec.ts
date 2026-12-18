import { isStaleChunkError } from './chunk-reload';

describe('isStaleChunkError', () => {
  it('spots failed lazy loads from each browser', () => {
    expect(
      isStaleChunkError(
        new TypeError('Failed to fetch dynamically imported module: https://x/chunk-A.js'),
      ),
    ).toBe(true);
    expect(isStaleChunkError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isStaleChunkError(new Error('error loading dynamically imported module'))).toBe(true);
  });

  it('ignores other errors', () => {
    expect(isStaleChunkError(new Error('Missing or insufficient permissions.'))).toBe(false);
    expect(isStaleChunkError(undefined)).toBe(false);
  });
});
