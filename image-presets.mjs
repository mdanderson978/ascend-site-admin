// Image presets (2.24.0): one place that says which preset each image field
// uses and exactly what an upload into it becomes. The upload handler, the
// /api/config the UI reads, the startup check and verifySite all use these
// functions, so the shape the admin TELLS an editor can never drift from the
// shape the upload pipeline ENFORCES.
//
// Uploads are cropped to their preset on purpose: that is how a slot keeps
// the dimensions its design expects. The failure this module guards against
// is a field cropped to the WRONG preset: a typo'd `size` (silently the
// gallery preset), or a field left on the engine's built-in defaults
// (gallery 1200x400, hero 1920x600) when its slot is another shape. That
// once cut a site's 16:9 graphics and portrait photos into strips.

export const DEFAULT_IMAGE_SIZES = {
  hero:    { w: 1200, h: 600, label: 'at least 1200 x 600 px', maxWidth: 1920 },
  gallery: { w: 800,  h: 400, label: 'at least 800 x 400 px',  maxWidth: 1200 },
};

// Presets in force for a site: the built-in two, overridden or extended by
// the site's own `imageSizes`.
export function resolveImageSizes(config = {}) {
  return { ...DEFAULT_IMAGE_SIZES, ...(config.imageSizes || {}) };
}

// The preset name an image field asks for. A single `image` defaults to
// hero and an `images` list to gallery: the same defaults the editor UI
// has always used.
export function presetNameForField(field) {
  return field.size || field.imageType || (field.type === 'images' ? 'gallery' : 'hero');
}

// The preset an upload of `type` is processed with. Unknown names fall back
// to gallery (long-standing behaviour); checkImagePresets() reports them.
export function presetFor(sizes, type) {
  return sizes[type] || sizes.gallery;
}

// The sharp resize options an upload of `type` gets. Unchanged from the
// handler's pre-2.24 inline code, moved here so presetTarget() can describe
// the same numbers.
export function resizeOptions(sizes, type) {
  const preset = presetFor(sizes, type);
  const resize = {
    width: preset.maxWidth || preset.w || (type === 'gallery' ? 1200 : 1920),
    withoutEnlargement: true,
  };
  if (preset.maxHeight || preset.h) resize.height = preset.maxHeight || preset.h;
  if (preset.fit) resize.fit = preset.fit;
  if (preset.position) resize.position = preset.position;
  return resize;
}

// What an upload becomes, in words the UI can show. `crops` is true when a
// photo of another shape is cut to width x height (sharp's default fit is
// cover); `fit: 'inside'` only shrinks, so any shape is kept.
export function presetTarget(sizes, type) {
  const r = resizeOptions(sizes, type);
  const fit = r.fit || 'cover';
  return {
    width: r.width,
    height: r.height || null,
    fit: r.height ? fit : 'inside',
    crops: Boolean(r.height) && fit === 'cover',
  };
}

// The presets sent to the browser: each with its target attached.
export function publicImageSizes(sizes) {
  return Object.fromEntries(Object.keys(sizes).map(name => [name, { ...sizes[name], target: presetTarget(sizes, name) }]));
}

// Every image field the site declares, wherever it lives: page fields,
// dynamic-collection fields, and the fields of each block type inside a
// `blocks` field (recursively).
export function imageFields(config = {}) {
  const found = [];
  const walk = (fields, where) => {
    for (const field of fields || []) {
      if (!field || typeof field !== 'object') continue;
      if (field.type === 'image' || field.type === 'images') found.push({ where: `${where} > ${field.name}`, field });
      for (const blockType of field.blockTypes || []) walk(blockType.fields, `${where} > ${field.name} > ${blockType.id}`);
    }
  };
  for (const [key, fields] of Object.entries(config.fields || {})) walk(fields, key);
  for (const [name, collection] of Object.entries(config.dynamicCollections || {})) walk(collection?.fields, `${name} (collection)`);
  return found;
}

// Problems with the site's preset setup.
// errors: a field names a preset the site doesn't define (uploads would be
//   cropped to the gallery preset instead).
// warnings: a field relies on a built-in default preset the site hasn't
//   defined for itself; or a cropping preset's minimum is below its target,
//   so a photo between the two is left uncropped, in its own shape.
export function checkImagePresets(config = {}) {
  const sizes = resolveImageSizes(config);
  const own = config.imageSizes || {};
  const errors = [];
  const warnings = [];
  const usedNames = new Set();
  for (const { where, field } of imageFields(config)) {
    const name = presetNameForField(field);
    usedNames.add(name);
    if (!Object.hasOwn(sizes, name)) {
      errors.push(`${where}: image size '${name}' is not defined in imageSizes, so uploads would be cropped to the gallery preset. Add imageSizes.${name} or fix the name.`);
    } else if (!Object.hasOwn(own, name)) {
      const t = presetTarget(sizes, name);
      warnings.push(`${where}: uses the engine's default '${name}' preset (${t.width} x ${t.height ?? 'any'} px). Define imageSizes.${name} with the shape of the slot it fills.`);
    }
  }
  for (const name of usedNames) {
    if (!Object.hasOwn(sizes, name)) continue;
    const preset = sizes[name];
    const t = presetTarget(sizes, name);
    if (t.crops && ((preset.w || 0) < t.width || (preset.h || 0) < t.height)) {
      warnings.push(`imageSizes.${name}: minimum ${preset.w || 0} x ${preset.h || 0} px is below its ${t.width} x ${t.height} px target, so a photo between the two keeps its own shape instead of being cropped. Set w/h equal to maxWidth/maxHeight.`);
    }
  }
  return { errors, warnings };
}
