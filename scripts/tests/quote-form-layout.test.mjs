import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('quote options retain the intended order and form reset defaults', async () => {
  const source = await readFile(new URL('../../components/contact/QuoteRequestForm.tsx', import.meta.url), 'utf8');
  const options = source.split('const USAGE_PURPOSE_OPTIONS = [')[1].split('];')[0];
  const values = [...options.matchAll(/value: UsagePurposeValue\.(\w+)/g)].map(match => match[1]);
  assert.deepEqual(values.slice(0, 7), ['MOC_KHOA_MICA', 'STICKER_SHEET', 'STICKER', 'STICKER_DIECUT', 'PIN_CAI_AO_MICA', 'STICKER_MAGNET', 'ACRYLIC_MAGNET']);
  assert.deepEqual(values.slice(-5), ['LIGHTER_CUSTOMIZE', 'LAPTOP_CUSTOMIZE', 'MACNUT_CUSTOMIZE', 'PHONE_CUSTOMIZE', 'OTHER']);
  assert.match(source, /designStatus: DesignStatusValue\.HAVE_DESIGN/);
  assert.match(source, /reset\(\)/);
  assert.doesNotMatch(source, /showOptionalDetails|value="other" control=\{<Radio/);
});
