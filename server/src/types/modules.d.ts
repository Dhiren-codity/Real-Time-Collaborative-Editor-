declare module 'y-leveldb' {
  export class LeveldbPersistence {
    constructor(location: string);
    on(event: string, listener: (...args: unknown[]) => void): void;
  }
}

