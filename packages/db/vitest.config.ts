// Database tests share one database and each runs the migrations, so test files run one at a time.
import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { fileParallelism: false } });
