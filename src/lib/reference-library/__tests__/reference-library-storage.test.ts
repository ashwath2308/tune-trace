import { afterEach, describe, expect, it, vi } from 'vitest';
import { getReferenceLibraryTracks } from '../reference-library-storage';

describe('reference-library storage availability', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('surfaces unavailable IndexedDB instead of pretending the library loaded', async () => {
    vi.stubGlobal('indexedDB', undefined);

    await expect(getReferenceLibraryTracks()).rejects.toThrow(
      'IndexedDB is unavailable. The reference library requires browser storage.',
    );
  });
});
