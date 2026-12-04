const mockMemoryKv = new Map<string, string>();

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: jest.fn((key: string) => mockMemoryKv.get(key) ?? null),
    setItemSync: jest.fn((key: string, value: string) => {
      mockMemoryKv.set(key, value);
    }),
    removeItemSync: jest.fn((key: string) => {
      mockMemoryKv.delete(key);
    }),
    getItem: jest.fn(async (key: string) => mockMemoryKv.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockMemoryKv.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      mockMemoryKv.delete(key);
    }),
    clear: jest.fn(async () => {
      mockMemoryKv.clear();
    }),
  },
  __resetMockKv: () => {
    mockMemoryKv.clear();
  },
}));

jest.mock('expo-crypto', () => {
  const nodeCrypto = require('node:crypto');
  return {
    __esModule: true,
    randomUUID: jest.fn(() => nodeCrypto.randomUUID()),
  };
});
