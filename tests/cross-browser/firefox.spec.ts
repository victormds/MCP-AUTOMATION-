import fs from 'fs';
import path from 'path';
import { test } from '@playwright/test';
import { blocked } from '../../utils/results';
import { smoke } from './smoke';
import { tagsFor } from '../../utils/tags';

// Section 22 - Cross-browser smoke (project "firefox").
// On Windows, Firefox needs the Microsoft Visual C++ Redistributable
// (msvcp140_1.dll). Without it the browser cannot start, so the case is
// reported as blocked instead of failing.

export const firefoxCanStart =
  process.platform !== 'win32' || fs.existsSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'msvcp140_1.dll'));

if (firefoxCanStart) {
  smoke('TC-172', 'Firefox');
} else {
  test('TC-172 - Firefox: login page, main menu, side menu and a Consultas screen work', tagsFor('TC-172'), () => {
    blocked('Firefox cannot start on this machine: install the Microsoft Visual C++ Redistributable (msvcp140_1.dll is missing).');
  });
}
