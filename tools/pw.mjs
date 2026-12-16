// Resolve the pre-installed Playwright (global NODE_PATH) from ES modules.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export const { chromium } = require('playwright');
