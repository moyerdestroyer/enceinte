export interface EnceinteVitePlugin {
  readonly name: string;
  readonly apply: 'build';
  generateBundle(this: {
    emitFile(emittedFile: { type: 'asset'; fileName: string; source: string | Uint8Array }): string;
  }): void;
}

/** Preserve bundled font licenses and provenance under licenses/fonts in a Vite build. */
export declare function fontNotices(): EnceinteVitePlugin;

/** Preserve bundled Pretext measurement-engine notices under licenses/pretext in a Vite build. */
export declare function letteringNotices(): EnceinteVitePlugin;
