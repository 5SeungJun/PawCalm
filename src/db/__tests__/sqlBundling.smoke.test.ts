import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { transformSync } from '@babel/core';
import migrations from '@/db/migrations/migrations';

describe('Drizzle .sql bundling smoke test', () => {
  it('registers .sql extension in metro.config.js', () => {
    const metroConfig = require('../../../metro.config.js');
    expect(metroConfig.resolver.sourceExts).toContain('sql');
  });

  it('inlines .sql file contents via babel-plugin-inline-import (POSIX & Windows-normalized paths)', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pawcalm-sql-smoke-'));
    try {
      const subDir = path.join(tmpDir, 'migrations');
      fs.mkdirSync(subDir, { recursive: true });
      const sqlContent = 'CREATE TABLE IF NOT EXISTS pets (id TEXT PRIMARY KEY);\n';
      fs.writeFileSync(path.join(subDir, '0000_init.sql'), sqlContent, 'utf8');

      // Use forward-slash relative import (portable across Windows & POSIX Metro/Babel)
      const entryFile = path.join(tmpDir, 'migrations.js');
      const source = "import m0000 from './migrations/0000_init.sql';\nexport default { m0000 };";

      const result = transformSync(source, {
        filename: entryFile,
        plugins: [['inline-import', { extensions: ['.sql'] }]],
        babelrc: false,
        configFile: false,
      });

      expect(result?.code).toBeDefined();
      expect(result?.code).toContain('CREATE TABLE IF NOT EXISTS pets');
      expect(result?.code).not.toContain("import m0000 from './migrations/0000_init.sql'");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('loads generated Drizzle migrations.js with journal entries and pets DDL', () => {
    expect(migrations.journal.entries.length).toBeGreaterThanOrEqual(1);
    expect(migrations.migrations.m0000).toContain('CREATE TABLE `pets`');
    expect(migrations.migrations.m0000).toContain('CREATE TABLE `srr_records`');
    expect(migrations.migrations.m0000).toContain('CREATE TABLE `medications`');
    expect(migrations.migrations.m0000).toContain('CREATE TABLE `med_logs`');
  });
});
