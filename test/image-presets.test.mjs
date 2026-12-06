// Image presets (2.24.0). The promise under test: every image field is
// cropped to ITS OWN preset, the admin describes that preset with the same
// numbers the upload pipeline uses, and a site whose fields would fall onto
// the wrong preset is caught by verifySite. A site once had every field
// silently on the engine defaults, which cut 16:9 graphics and portrait
// photos into strips.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { startAdmin } from '../index.mjs';
import { verifySite } from '../verify-site.mjs';
import {
  DEFAULT_IMAGE_SIZES, checkImagePresets, imageFields, presetNameForField, presetTarget,
  publicImageSizes, resizeOptions, resolveImageSizes,
} from '../image-presets.mjs';

sharp.cache(false);

// Three slots of three different shapes, as a real site has them.
const SIZES = {
  hero:    { w: 1920, h: 1280, label: 'at least 1920 × 1280 px', maxWidth: 1920, maxHeight: 1280 },
  gallery: { w: 1200, h: 900,  label: 'at least 1200 × 900 px',  maxWidth: 1200, maxHeight: 900 },
  notice:  { w: 1000, h: 1414, label: 'at least 1000 × 1414 px', maxWidth: 1000, maxHeight: 1414 },
};
const FIELDS = {
  'pages/home': [
    { name: 'title', label: 'Title', type: 'string', required: true },
    { name: 'hero_images', label: 'Hero', type: 'images', size: 'hero' },
    { name: 'notice_images', label: 'Notice', type: 'images', size: 'notice' },
    { name: 'photo', label: 'Photo', type: 'image', size: 'gallery' },
  ],
};

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'site-admin-presets-'));
  fs.mkdirSync(path.join(root, 'src/content/pages'), { recursive: true });
  fs.mkdirSync(path.join(root, 'src/assets/uploads'), { recursive: true });
  fs.mkdirSync(path.join(root, 'public/documents'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src/content/pages/home.md'), '---\ntitle: Home\n---\nWelcome\n');
  execFileSync('git', ['init'], { cwd: root, stdio: 'ignore' });
  return root;
}
const siteConfig = (root, extra = {}) => ({
  root,
  pullOnStart: false,
  siteTitle: 'Preset Fixture',
  developerName: 'Test Developer',
  developerEmail: 'developer@example.invalid',
  fields: FIELDS,
  imageSizes: SIZES,
  ...extra,
});
async function ready(server) {
  if (!server.listening) await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  return `http://127.0.0.1:${server.address().port}`;
}
const shutdown = server => server.listening && new Promise(r => server.close(r));

test('presetTarget describes exactly what resizeOptions does', () => {
  const sizes = resolveImageSizes({ imageSizes: { ...SIZES, free: { w: 400, h: 400, maxWidth: 1600, maxHeight: 1600, fit: 'inside' }, wide: { maxWidth: 1600 } } });
  for (const name of Object.keys(sizes)) {
    const r = resizeOptions(sizes, name);
    const t = presetTarget(sizes, name);
    assert.equal(t.width, r.width, name);
    assert.equal(t.height, r.height ?? null, name);
  }
  assert.deepEqual(presetTarget(sizes, 'notice'), { width: 1000, height: 1414, fit: 'cover', crops: true });
  assert.equal(presetTarget(sizes, 'free').crops, false, "fit 'inside' only shrinks");
  assert.equal(presetTarget(sizes, 'wide').crops, false, 'width-only presets keep the shape');
  // The built-in defaults, unchanged: hero 1920x600 and gallery 1200x400, both cropping.
  const defaults = resolveImageSizes({});
  assert.deepEqual(presetTarget(defaults, 'hero'), { width: 1920, height: 600, fit: 'cover', crops: true });
  assert.deepEqual(presetTarget(defaults, 'gallery'), { width: 1200, height: 400, fit: 'cover', crops: true });
  assert.deepEqual(DEFAULT_IMAGE_SIZES.hero, { w: 1200, h: 600, label: 'at least 1200 x 600 px', maxWidth: 1920 });
});

test('each field resolves to its own preset name', () => {
  assert.equal(presetNameForField({ type: 'image' }), 'hero');
  assert.equal(presetNameForField({ type: 'images' }), 'gallery');
  assert.equal(presetNameForField({ type: 'images', size: 'notice' }), 'notice');
  assert.equal(presetNameForField({ type: 'image', imageType: 'gallery' }), 'gallery');
});

test('imageFields finds image fields in pages, collections and nested blocks', () => {
  const found = imageFields({
    fields: { 'pages/home': [{ name: 'a', type: 'image' }, { name: 't', type: 'string' }, { name: 'blocks', type: 'blocks', blockTypes: [{ id: 'card', fields: [{ name: 'pic', type: 'image', size: 'card' }] }] }] },
    dynamicCollections: { sermons: { fields: [{ name: 'thumb', type: 'images' }] } },
  }).map(f => f.where);
  assert.deepEqual(found, ['pages/home > a', 'pages/home > blocks > card > pic', 'sermons (collection) > thumb']);
});

test('checkImagePresets: clean when every field has its own site preset', () => {
  assert.deepEqual(checkImagePresets({ fields: FIELDS, imageSizes: SIZES }), { errors: [], warnings: [] });
});

test('checkImagePresets: an undefined preset name is an error', () => {
  const { errors } = checkImagePresets({ fields: { 'pages/home': [{ name: 'pic', type: 'image', size: 'herro' }] }, imageSizes: SIZES });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /pages\/home > pic: image size 'herro' is not defined/);
});

test('checkImagePresets: fields on the built-in defaults are warned about, once per field', () => {
  const { errors, warnings } = checkImagePresets({ fields: { 'pages/home': [{ name: 'hero', type: 'image' }, { name: 'pics', type: 'images' }] } });
  assert.deepEqual(errors, []);
  assert.ok(warnings.some(w => /pages\/home > hero: uses the engine's default 'hero' preset \(1920 x 600 px\)/.test(w)));
  assert.ok(warnings.some(w => /pages\/home > pics: uses the engine's default 'gallery' preset \(1200 x 400 px\)/.test(w)));
});

test('checkImagePresets: a minimum below the crop target is warned about', () => {
  const { warnings } = checkImagePresets({ fields: FIELDS, imageSizes: { ...SIZES, notice: { w: 600, h: 300, maxWidth: 1000, maxHeight: 1414 } } });
  assert.deepEqual(warnings.length, 1);
  assert.match(warnings[0], /imageSizes\.notice: minimum 600 x 300 px is below its 1000 x 1414 px target/);
});

test('uploads are cropped to each field\'s own preset, matching what /api/config tells the UI', async t => {
  const root = fixture();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const server = startAdmin({ ...siteConfig(root), port: 4781 });
  try {
    const base = await ready(server);
    const config = await (await fetch(base + '/api/config', { headers: { Origin: base } })).json();
    assert.deepEqual(config.imageSizes, publicImageSizes(resolveImageSizes({ imageSizes: SIZES })));
    // One 4:3 landscape source, uploaded into every slot.
    const png = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: { r: 30, g: 60, b: 90 } } }).png().toBuffer();
    const expected = { hero: [1920, 1280], gallery: [1200, 900], notice: [1000, 1414], undefinedName: [1200, 900] };
    for (const [type, [w, h]] of Object.entries(expected)) {
      const fd = new FormData();
      fd.append('imageType', type);
      fd.append('file', new Blob([png], { type: 'image/png' }), `${type}.png`);
      const json = await (await fetch(base + '/api/upload/image', { method: 'POST', headers: { Origin: base }, body: fd })).json();
      assert.equal(json.error, undefined, type);
      const meta = await sharp(fs.readFileSync(path.join(root, 'src/assets/uploads', json.name))).metadata();
      assert.deepEqual([meta.width, meta.height], [w, h], `${type} upload`);
      const told = config.imageSizes[type]?.target ?? config.imageSizes.gallery.target;
      assert.deepEqual([told.width, told.height], [w, h], `${type}: the admin describes the size it crops to`);
    }
  } finally { await shutdown(server); }
});

test('verifySite fails on an undefined preset and reports default presets', async t => {
  const root = fixture();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const bad = siteConfig(root, { fields: { 'pages/home': [...FIELDS['pages/home'], { name: 'typo', label: 'Typo', type: 'image', size: 'herro' }] } });
  await assert.rejects(verifySite(bad, { root, port: 4782 }), /image size 'herro' is not defined/);

  const onDefaults = siteConfig(root, { imageSizes: { notice: SIZES.notice } });
  const result = await verifySite(onDefaults, { root, port: 4783 });
  assert.equal(result.ok, true);
  assert.ok(result.warnings.some(w => /hero_images: uses the engine's default 'hero' preset/.test(w)));
  assert.ok(result.warnings.some(w => /photo: uses the engine's default 'gallery' preset/.test(w)));
  assert.ok(!result.warnings.some(w => /notice_images/.test(w)));
});
