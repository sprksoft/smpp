import { browser } from "../common/utils.js";

/**
 * Keeps a value derived from browser.storage.local in memory, so the
 * background script doesn't read and rebuild it for every message.
 *
 * The cache clears itself when one of `keys` changes in storage (also when a
 * content script writes it). Background code that writes those keys should
 * call invalidate() right after writing, because storage.onChanged arrives
 * asynchronously and a read in between would otherwise get the old value.
 *
 * get() returns the shared cached value: clone it before handing it to code
 * that might modify it.
 */
export class StorageCache<T> {
  #value: Promise<T> | undefined;

  constructor(
    keys: string[],
    private readonly load: () => Promise<T>
  ) {
    browser.storage.onChanged.addListener((changes: any, area: string) => {
      if (area === "local" && keys.some((key) => key in changes)) {
        this.invalidate();
      }
    });
  }

  invalidate() {
    this.#value = undefined;
  }

  get(): Promise<T> {
    if (!this.#value) {
      const value = this.load();
      this.#value = value;
      // Don't keep a failed load around, the next call tries again.
      value.catch(() => {
        if (this.#value === value) this.#value = undefined;
      });
    }
    return this.#value;
  }
}
