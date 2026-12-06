import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ImageField, ImagesField, describeRequirement, describeSize, isTooSmall, isWrongShape, presetForField, shapeName } from './MediaFields';
import { api } from '../../api/client';
import type { FieldConfig, ImagePreset } from '../../api/types';

vi.mock('../../api/client', () => ({ api: { uploads: vi.fn().mockResolvedValue({ files: [] }), uploadImage: vi.fn() } }));

afterEach(cleanup);

const field: FieldConfig = { name: 'card_image', label: 'Hub Card Image', type: 'image' };

describe('ImageField', () => {
  it('clears to null (not an empty {src,alt} object) when Remove is clicked', async () => {
    // A present-but-empty { src: '', alt: '' } round-trips through save as a
    // real value, defeating the server's null/undefined/'' "field cleared"
    // filter and the content schema's z.optional() — the saved page then
    // fails the Astro build wherever it's rendered. null clears the field
    // for real.
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ImageField field={field} value={{ src: '/assets/uploads/pool.webp', alt: 'A pool' }} onChange={onChange} onNotice={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: `Remove ${field.label}` }));

    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('shows a preview derived from the current value, not a stale server-computed preview', () => {
    // `preview` is computed once by the server when the entry loads and
    // never refreshes for the rest of the editing session. Once this field's
    // value moves on (a fresh pick, an upload, a drop), showing `preview`
    // over the current value re-displays whatever photo the field held at
    // page-load time — the field looks like it reverted even though the
    // underlying value is correct.
    render(<ImageField
      field={field}
      value={{ src: '../../assets/uploads/new-photo.webp', alt: 'New photo' }}
      preview="/api/preview?p=src%2Fassets%2Fuploads%2Fold-photo.webp"
      onChange={vi.fn()}
      onNotice={vi.fn()}
    />);

    const img = screen.getByAltText('New photo') as HTMLImageElement;
    expect(img.src).toContain('new-photo.webp');
    expect(img.src).not.toContain('old-photo.webp');
  });

  it('uploads a dropped file and applies it to the field', async () => {
    vi.mocked(api.uploadImage).mockResolvedValue({ path: '../../assets/uploads/dropped.webp', name: 'dropped.webp', preview: '/api/preview?p=src%2Fassets%2Fuploads%2Fdropped.webp' });
    const onChange = vi.fn();
    render(<ImageField field={field} value={undefined} onChange={onChange} onNotice={vi.fn()} />);

    const dropzone = screen.getByText('Add a photo').closest('.image-field') as HTMLElement;
    const file = new File(['x'], 'dropped.webp', { type: 'image/webp' });
    fireEvent.drop(dropzone, { dataTransfer: { files: [file] } });

    await waitFor(() => expect(onChange).toHaveBeenCalledWith({ src: '../../assets/uploads/dropped.webp', alt: '' }));
  });
});

const arrayField: FieldConfig = { name: 'gallery_photos', label: 'Photos', type: 'images' };

describe('ImagesField', () => {
  it('uploads multiple dropped files and appends all of them, not just the last one', async () => {
    // Each onChange call only sees the `value` prop as of the last render,
    // which does not update mid-loop between awaited uploads — appending by
    // reading that stale prop on each iteration would silently drop earlier
    // files instead of accumulating them.
    vi.mocked(api.uploadImage)
      .mockResolvedValueOnce({ path: '../../assets/uploads/one.webp', name: 'one.webp', preview: '' })
      .mockResolvedValueOnce({ path: '../../assets/uploads/two.webp', name: 'two.webp', preview: '' });
    const onChange = vi.fn();
    render(<ImagesField field={arrayField} value={[]} onChange={onChange} onNotice={vi.fn()} />);

    const dropzone = screen.getByText(/Add photo/);
    const files = [new File(['a'], 'one.webp', { type: 'image/webp' }), new File(['b'], 'two.webp', { type: 'image/webp' })];
    fireEvent.drop(dropzone, { dataTransfer: { files } });

    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith([
      { src: '../../assets/uploads/one.webp', alt: '' },
      { src: '../../assets/uploads/two.webp', alt: '' },
    ]));
  });
});

describe('image size label', () => {
  it('names common shapes and falls back to landscape/portrait', () => {
    expect(describeSize({ width: 1600, height: 900 })).toBe('1600 × 900 px · 16:9');
    expect(describeSize({ width: 1200, height: 400 })).toBe('1200 × 400 px · 3:1 wide');
    expect(describeSize({ width: 800, height: 800 })).toBe('800 × 800 px · square');
    expect(describeSize({ width: 600, height: 950 })).toBe('600 × 950 px · portrait');
  });

  it('flags images under the preset minimum', () => {
    expect(isTooSmall({ width: 1200, height: 400 }, { w: 1600, h: 900 })).toBe(true);
    expect(isTooSmall({ width: 1600, height: 900 }, { w: 1600, h: 900 })).toBe(false);
    expect(isTooSmall({ width: 10, height: 10 })).toBe(false);
  });

  it("shows the chosen photo's real size once it loads", () => {
    const { container } = render(<ImageField field={field} value={{ src: '/assets/uploads/banner.webp', alt: '' }} onChange={vi.fn()} onNotice={vi.fn()} preset={{ w: 1600, h: 900, label: '1600 × 900 px' }} />);
    const img = container.querySelector('.image-preview img') as HTMLImageElement;
    Object.defineProperty(img, 'naturalWidth', { value: 1200 });
    Object.defineProperty(img, 'naturalHeight', { value: 400 });
    fireEvent.load(img);
    expect(screen.getByText('1200 × 400 px · 3:1 wide · too small (needs 1600 × 900 px)')).toBeTruthy();
  });
});

// Presets as the server sends them (image-presets.mjs publicImageSizes):
// three slots of three shapes, each with its computed target.
const SIZES: Record<string, ImagePreset> = {
  hero:    { w: 1920, h: 1280, maxWidth: 1920, maxHeight: 1280, target: { width: 1920, height: 1280, fit: 'cover', crops: true } },
  gallery: { w: 1200, h: 900,  maxWidth: 1200, maxHeight: 900,  target: { width: 1200, height: 900,  fit: 'cover', crops: true } },
  notice:  { w: 1000, h: 1414, maxWidth: 1000, maxHeight: 1414, target: { width: 1000, height: 1414, fit: 'cover', crops: true } },
  free:    { w: 400,  h: 400,  maxWidth: 1600, maxHeight: 1600, fit: 'inside', target: { width: 1600, height: 1600, fit: 'inside', crops: false } },
};

describe('image slot requirements', () => {
  it('resolves every field to its own preset, like the server', () => {
    expect(presetForField(SIZES, { name: 'a', label: 'A', type: 'images', size: 'notice' })).toBe(SIZES.notice);
    expect(presetForField(SIZES, { name: 'b', label: 'B', type: 'image', size: 'hero' })).toBe(SIZES.hero);
    expect(presetForField(SIZES, { name: 'c', label: 'C', type: 'image' })).toBe(SIZES.hero);
    expect(presetForField(SIZES, { name: 'd', label: 'D', type: 'images' })).toBe(SIZES.gallery);
    // An undefined name is cropped to gallery by the server, so say gallery here too.
    expect(presetForField(SIZES, { name: 'e', label: 'E', type: 'image', size: 'herro' })).toBe(SIZES.gallery);
  });

  it('names slot shapes in words', () => {
    expect(shapeName(1920, 1280)).toBe('3:2 landscape');
    expect(shapeName(1200, 900)).toBe('4:3 landscape');
    expect(shapeName(1000, 1414)).toBe('A4 portrait (also A5, A6)');
    expect(shapeName(1080, 1080)).toBe('square');
    expect(shapeName(1920, 600)).toBe('3.2:1 landscape');
  });

  it('describes what a slot needs from its own target', () => {
    expect(describeRequirement(SIZES.hero)).toBe('Shape: 3:2 landscape · at least 1920 × 1280 px · other shapes are cropped to fit');
    expect(describeRequirement(SIZES.notice)).toBe('Shape: A4 portrait (also A5, A6) · at least 1000 × 1414 px · other shapes are cropped to fit');
    expect(describeRequirement(SIZES.free)).toBe('Any shape · at least 400 × 400 px');
    expect(describeRequirement({ w: 10 })).toBeNull();
  });

  it('shows each field its own requirement, side by side', () => {
    render(<>
      <ImagesField field={{ name: 'hero_images', label: 'Hero', type: 'images', size: 'hero' }} value={[]} onChange={vi.fn()} onNotice={vi.fn()} preset={presetForField(SIZES, { name: 'hero_images', label: 'Hero', type: 'images', size: 'hero' })} />
      <ImagesField field={{ name: 'notice_images', label: 'Notice', type: 'images', size: 'notice' }} value={[]} onChange={vi.fn()} onNotice={vi.fn()} preset={presetForField(SIZES, { name: 'notice_images', label: 'Notice', type: 'images', size: 'notice' })} />
      <ImageField field={{ name: 'photo', label: 'Photo', type: 'image', size: 'gallery' }} value={undefined} onChange={vi.fn()} onNotice={vi.fn()} preset={presetForField(SIZES, { name: 'photo', label: 'Photo', type: 'image', size: 'gallery' })} />
    </>);
    // The closed picker <dialog> repeats each line; count the field's own.
    const lines = Array.from(document.querySelectorAll('.image-requirement')).filter(el => !el.closest('dialog')).map(el => el.textContent);
    expect(lines).toEqual([
      '📐 Shape: 3:2 landscape · at least 1920 × 1280 px · other shapes are cropped to fit',
      '📐 Shape: A4 portrait (also A5, A6) · at least 1000 × 1414 px · other shapes are cropped to fit',
      '📐 Shape: 4:3 landscape · at least 1200 × 900 px · other shapes are cropped to fit',
    ]);
  });

  it('flags a chosen photo that is not the slot shape', () => {
    expect(isWrongShape({ width: 1600, height: 900 }, SIZES.hero)).toBe(true);
    expect(isWrongShape({ width: 3000, height: 2000 }, SIZES.hero)).toBe(false);
    expect(isWrongShape({ width: 1600, height: 900 }, SIZES.free)).toBe(false);
    const { container } = render(<ImageField field={field} value={{ src: '/assets/uploads/flyer.webp', alt: '' }} onChange={vi.fn()} onNotice={vi.fn()} preset={SIZES.notice} />);
    const img = container.querySelector('.image-preview img') as HTMLImageElement;
    Object.defineProperty(img, 'naturalWidth', { value: 2000 });
    Object.defineProperty(img, 'naturalHeight', { value: 1500 });
    fireEvent.load(img);
    expect(screen.getByText("2000 × 1500 px · 4:3 · not this spot's shape (needs A4 portrait (also A5, A6))")).toBeTruthy();
  });

  it("uploads with the field's own preset and says when the photo was cropped", async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 4000, height: 3000, close: () => {} }));
    try {
      vi.mocked(api.uploadImage).mockReset().mockResolvedValue({ path: '../../assets/uploads/flyer.webp', name: 'flyer.webp', preview: '' });
      const onNotice = vi.fn();
      const notice: FieldConfig = { name: 'notice_images', label: 'Notice', type: 'images', size: 'notice' };
      render(<ImagesField field={notice} value={[]} onChange={vi.fn()} onNotice={onNotice} preset={presetForField(SIZES, notice)} />);
      fireEvent.drop(screen.getByText(/Add photo/), { dataTransfer: { files: [new File(['x'], 'flyer.png', { type: 'image/png' })] } });
      await waitFor(() => expect(onNotice).toHaveBeenCalled());
      expect(api.uploadImage).toHaveBeenCalledWith(expect.any(File), 'notice');
      expect(onNotice).toHaveBeenLastCalledWith(expect.stringContaining('flyer.png was a different shape, so it was cropped to A4 portrait (also A5, A6) to fit this spot.'), 'info');
    } finally { vi.unstubAllGlobals(); }
  });

  it('refuses a photo below the slot minimum', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 297, height: 419, close: () => {} }));
    try {
      vi.mocked(api.uploadImage).mockReset();
      const onNotice = vi.fn();
      const notice: FieldConfig = { name: 'notice_images', label: 'Notice', type: 'images', size: 'notice' };
      render(<ImagesField field={notice} value={[]} onChange={vi.fn()} onNotice={onNotice} preset={{ ...SIZES.notice, label: 'at least 1000 × 1414 px' }} />);
      fireEvent.drop(screen.getByText(/Add photo/), { dataTransfer: { files: [new File(['x'], 'small.jpg', { type: 'image/jpeg' })] } });
      await waitFor(() => expect(onNotice).toHaveBeenCalledWith('small.jpg: That photo is too small. Please choose one at least 1000 × 1414 px.', 'error'));
      expect(api.uploadImage).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });
});
