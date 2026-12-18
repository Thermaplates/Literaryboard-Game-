import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VFX_LIBRARY_CONFIG,
  DEFAULT_VFX_PRESETS,
  VFX_SHAPES,
  applySnappySlashCurve,
  buildDefaultTimelineForPreset,
  computePresetTotalDurationMs,
  getPresetTravelMs,
  interpolateTimelineFrames,
  resolveVfxPresetFromLibrary,
  sanitizeVfxLibraryConfig,
  validateVfxLibraryConfig,
} from '../index.js';

test('DEFAULT_VFX_LIBRARY_CONFIG has valid presets and bindings', () => {
  const res = validateVfxLibraryConfig(DEFAULT_VFX_LIBRARY_CONFIG);
  assert.equal(res.valid, true, `Validation failed: ${res.errors.join('; ')}`);
  assert.ok(DEFAULT_VFX_PRESETS.length >= 10);
});

test('validateVfxLibraryConfig rejects duplicate preset IDs and invalid hex colors', () => {
  const bad = {
    version: 1,
    updatedAt: 0,
    presets: [
      { ...DEFAULT_VFX_PRESETS[0], id: 'dup_id', primaryColor: 'not-a-color' },
      { ...DEFAULT_VFX_PRESETS[1], id: 'dup_id' },
    ],
    effectBindings: {
      slash: 'missing_preset',
    },
  };
  const res = validateVfxLibraryConfig(bad);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.includes('duplikat')));
  assert.ok(res.errors.some((e) => e.includes('primaryColor')));
  assert.ok(res.errors.some((e) => e.includes('missing_preset')));
});

test('sanitizeVfxLibraryConfig clamps out-of-range numbers and restores dangling bindings', () => {
  const dirty = {
    version: 2,
    presets: [
      {
        id: 'Custom Flash!',
        name: '   Kilat Emas   ',
        category: 'attack',
        shape: 'triple_combo',
        animationStyle: 'small_to_large',
        primaryColor: '#aabbcc',
        secondaryColor: 'invalid',
        coreColor: '#ffffff',
        durationMs: 99999,
        radius: 5,
        thickness: 999,
        beats: 9,
        sparkCount: -10,
        shockwave: true,
        direction: 'right',
        spriteScale: 9,
      },
    ],
    effectBindings: {
      slash: 'custom_flash_',
      broken_link: 'does_not_exist',
    },
  };

  const clean = sanitizeVfxLibraryConfig(dirty);
  assert.equal(clean.presets.length, 1);
  assert.equal(clean.presets[0].id, 'custom_flash_');
  assert.equal(clean.presets[0].name, 'Kilat Emas');
  assert.equal(clean.presets[0].primaryColor, '#AABBCC');
  assert.equal(clean.presets[0].durationMs, 1600);
  assert.equal(clean.presets[0].radius, 40);
  assert.equal(clean.presets[0].thickness, 64);
  assert.equal(clean.presets[0].beats, 3);
  assert.equal(clean.presets[0].sparkCount, 0);
  assert.equal(clean.presets[0].spriteScale, 2);
  assert.equal(clean.effectBindings.slash, 'custom_flash_');
  assert.equal(clean.effectBindings.broken_link, undefined);
  assert.equal(clean.effectBindings.ultimate, 'custom_flash_');
});

test('resolveVfxPresetFromLibrary follows presetId > effectKey > fallbackPresetId > first', () => {
  const lib = sanitizeVfxLibraryConfig(DEFAULT_VFX_LIBRARY_CONFIG);

  const byId = resolveVfxPresetFromLibrary(lib, {
    presetId: 'vfx_void_banish',
    effectKey: 'slash',
    fallbackPresetId: 'vfx_aegis_hex',
  });
  assert.equal(byId.id, 'vfx_void_banish');

  const byEffect = resolveVfxPresetFromLibrary(lib, {
    presetId: 'nonexistent',
    effectKey: 'scorch_highest',
    fallbackPresetId: 'vfx_aegis_hex',
  });
  assert.equal(byEffect.id, lib.effectBindings.scorch_highest);

  const byFallback = resolveVfxPresetFromLibrary(lib, {
    presetId: 'nonexistent',
    effectKey: 'unknown_effect',
    fallbackPresetId: 'vfx_aegis_hex',
  });
  assert.equal(byFallback.id, 'vfx_aegis_hex');

  const byFirst = resolveVfxPresetFromLibrary(lib, {
    effectKey: 'unknown_effect',
    fallbackPresetId: 'missing',
  });
  assert.equal(byFirst.id, lib.presets[0].id);
});

test('timeline helpers build frames, tween smoothly, and sanitize SFX + sprite-sheet bounds', () => {
  const base = {
    ...DEFAULT_VFX_PRESETS[0],
    useTimeline: true,
    fps: 12,
    spriteSheetCols: 4,
    spriteSheetRows: 2,
    sfxBuiltin: 'heavy_slash' as const,
    sfxVolume: 1.4,
    sfxPitch: 2.5,
  };
  const frames = buildDefaultTimelineForPreset(base, 6);
  assert.equal(frames.length, 6);
  assert.equal(frames[2].flashTarget, 'target');
  assert.equal(frames[2].sfxBuiltin, 'heavy_slash');

  const tweens = interpolateTimelineFrames(frames[0], frames[2], 2);
  assert.equal(tweens.length, 2);
  assert.ok(tweens[0].scale > frames[0].scale && tweens[0].scale < frames[2].scale);

  const sanitized = sanitizeVfxLibraryConfig({
    presets: [
      {
        ...base,
        frames,
      },
    ],
  });
  const p = sanitized.presets[0];
  assert.equal(p.useTimeline, true);
  assert.equal(p.fps, 12);
  assert.equal(p.spriteSheetCols, 4);
  assert.equal(p.spriteSheetRows, 2);
  assert.equal(p.sfxVolume, 1);
  assert.equal(p.sfxPitch, 1.8);
  assert.ok(computePresetTotalDurationMs(p) > 0);

  const badFrameHex = validateVfxLibraryConfig({
    presets: [
      {
        ...DEFAULT_VFX_PRESETS[0],
        frames: [{ ...frames[0], flashColor: 'bad' }],
      },
    ],
  });
  assert.equal(badFrameHex.valid, false);

  const spriteOnly = {
    ...DEFAULT_VFX_PRESETS[0],
    shape: 'sprite_only' as const,
    shockwave: false,
    sparkCount: 0,
  };
  assert.equal(validateVfxLibraryConfig({ presets: [spriteOnly] }).valid, true);
  assert.equal(sanitizeVfxLibraryConfig({ presets: [spriteOnly] }).presets[0].shape, 'sprite_only');
  const pureFrames = buildDefaultTimelineForPreset(spriteOnly, 4);
  assert.equal(pureFrames.every((f) => f.showShape === false), true);
});

test('trajectory timing and projectile sanitization work across straight, arc, meteor_drop, beam, and path timelines', () => {
  const baseImpact = {
    ...DEFAULT_VFX_PRESETS[0],
    durationMs: 600,
  };
  assert.equal(getPresetTravelMs(baseImpact), 0);
  assert.equal(computePresetTotalDurationMs(baseImpact), 600);

  const meteor = {
    ...baseImpact,
    trajectory: 'meteor_drop' as const,
    travelDurationMs: 380,
    arcHeight: 160,
    projectileScale: 5,
    trailCount: 99,
    autoRotateToPath: true,
    stretchOnMove: true,
    spriteAngleOffsetDeg: 999,
    spinSpeedDeg: -5000,
  };
  const sanitized = sanitizeVfxLibraryConfig({ presets: [meteor] }).presets[0];
  assert.equal(sanitized.trajectory, 'meteor_drop');
  assert.equal(sanitized.travelDurationMs, 380);
  assert.equal(sanitized.arcHeight, 160);
  assert.equal(sanitized.projectileScale, 2.5);
  assert.equal(sanitized.trailCount, 6);
  assert.equal(sanitized.spriteAngleOffsetDeg, 180);
  assert.equal(sanitized.spinSpeedDeg, -1080);
  assert.equal(getPresetTravelMs(sanitized), 380);
  assert.equal(computePresetTotalDurationMs(sanitized), 980);

  const beam = { ...baseImpact, trajectory: 'beam' as const, travelDurationMs: 400 };
  assert.equal(getPresetTravelMs(beam), 0);
  assert.equal(computePresetTotalDurationMs(beam), 600);

  const pathFrames = buildDefaultTimelineForPreset(baseImpact, 4).map((f, i) => ({
    ...f,
    anchor: i === 0 ? ('path' as const) : ('target' as const),
    durationMs: 100,
  }));
  const pathTimeline = sanitizeVfxLibraryConfig({
    presets: [
      {
        ...baseImpact,
        useTimeline: true,
        trajectory: 'arc',
        travelDurationMs: 350,
        frames: pathFrames,
      },
    ],
  }).presets[0];
  assert.equal(pathTimeline.frames?.[0]?.anchor, 'path');
  assert.equal(pathTimeline.frames?.[1]?.anchor, undefined);
  assert.equal(getPresetTravelMs(pathTimeline), 0);
  assert.equal(computePresetTotalDurationMs(pathTimeline), 400);

  const badTrajectory = validateVfxLibraryConfig({
    presets: [{ ...DEFAULT_VFX_PRESETS[0], trajectory: 'zigzag' }],
  });
  assert.equal(badTrajectory.valid, false);

  const slashWaveShape = {
    ...DEFAULT_VFX_PRESETS[0],
    shape: 'slash_wave' as const,
    trajectory: 'slash_wave' as const,
  };
  assert.equal(validateVfxLibraryConfig({ presets: [slashWaveShape] }).valid, true);

  const extraTrajectories = [
    ['slash_wave', 340],
    ['zigzag_bolt', 240],
    ['boomerang', 520],
    ['spiral_homing', 440],
    ['ground_eruption', 380],
    ['sky_barrage', 300],
  ] as const;

  for (const [traj, expectedMs] of extraTrajectories) {
    const preset = sanitizeVfxLibraryConfig({
      presets: [{ ...baseImpact, trajectory: traj }],
    }).presets[0];
    assert.equal(preset.trajectory, traj);
    assert.equal(getPresetTravelMs(preset), expectedMs);
    assert.equal(computePresetTotalDurationMs(preset), expectedMs + 600);
  }

  const projSheetPreset = sanitizeVfxLibraryConfig({
    presets: [
      {
        ...baseImpact,
        trajectory: 'arc',
        projectileSpriteUrl: '/uploads/art/proj_sheet.webp',
        projectileSheetCols: 20,
        projectileSheetRows: 4,
        projectileSheetPadTop: 50,
        projectileSheetPadLeft: 4.25,
        projectileCells: [0, 3, -2, 200],
        projectilePureSprite: true,
        frames: [
          {
            ...buildDefaultTimelineForPreset(baseImpact, 2)[0],
            anchor: 'path',
            trajectory: 'boomerang',
          },
          {
            ...buildDefaultTimelineForPreset(baseImpact, 2)[1],
            anchor: 'target',
          },
        ],
      },
    ],
  }).presets[0];
  assert.equal(projSheetPreset.projectileSheetCols, 12);
  assert.equal(projSheetPreset.projectileSheetRows, 4);
  assert.equal(projSheetPreset.projectileSheetPadTop, 30);
  assert.equal(projSheetPreset.projectileSheetPadLeft, 4.3);
  assert.deepEqual(projSheetPreset.projectileCells, [0, 3, 0, 143]);
  assert.equal(projSheetPreset.projectilePureSprite, true);
  assert.equal(projSheetPreset.frames?.[0]?.trajectory, 'boomerang');
});

test('60 FPS clamp, 10ms min duration, frameSmear sanitization, and normalized applySnappySlashCurve work cleanly', () => {
  const basePreset = {
    ...DEFAULT_VFX_PRESETS[0],
    useTimeline: true,
    frameSmear: true,
    fps: 120,
    spriteSheetCols: 5,
    spriteSheetRows: 6,
  };

  const frames10 = buildDefaultTimelineForPreset(basePreset, 10).map((f, idx) => ({
    ...f,
    cellIndex: idx,
    durationMs: idx === 0 ? 5 : undefined,
  }));

  const sanitized = sanitizeVfxLibraryConfig({
    presets: [
      {
        ...basePreset,
        frames: frames10,
      },
    ],
  }).presets[0];

  assert.equal(sanitized.fps, 60);
  assert.equal(sanitized.frameSmear, true);
  assert.equal(sanitized.frames?.[0]?.durationMs, 10);

  // At 60 FPS -> defaultFrameMs = 17ms; 1 frame at 10ms + 9 frames at 17ms = 163ms
  assert.equal(computePresetTotalDurationMs(sanitized), 10 + 9 * 17);

  const snappy10 = applySnappySlashCurve(frames10, {
    direction: 'down_right',
    primaryColor: '#FDE047',
    sfxBuiltin: 'slash',
  });
  assert.equal(snappy10.length, 10);
  assert.deepEqual(
    snappy10.map((f) => f.cellIndex),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
  );
  // Early windup is snappy (< 35ms), small scale (<= 0.4), wide sweep (-50 -> +48)
  assert.ok((snappy10[0].durationMs ?? 999) < 35);
  assert.ok(snappy10[0].scale <= 0.4);
  assert.ok(snappy10[0].offsetX <= -40 && snappy10[0].offsetY < 0);
  // Peak impact at index 5 has hitstop (>= 55ms), target flash, shake, sparks, and scale >= 1.35
  assert.ok((snappy10[5].durationMs ?? 0) >= 55);
  assert.equal(snappy10[5].flashTarget, 'target');
  assert.ok((snappy10[5].shakeIntensity ?? 0) > 0);
  assert.ok((snappy10[5].emitSparks ?? 0) > 0);
  assert.ok(snappy10[5].scale >= 1.35);
  // End of arc sweeps far down-right and fades smoothly, total duration stays crisp (< 520ms)
  assert.ok(snappy10[9].offsetX >= 40 && snappy10[9].offsetY > 0);
  assert.ok(snappy10[9].opacity < 0.5);
  const total10Ms = snappy10.reduce((sum, f) => sum + (f.durationMs ?? 0), 0);
  assert.ok(total10Ms < 520, `Expected < 520ms, got ${total10Ms}ms`);

  // 30-frame single slash (like Slash Excalibur) stays crisp (< 550ms instead of 1190ms)
  const frames30 = Array.from({ length: 30 }, (_, idx) => ({
    id: `f_${idx + 1}`,
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    rotationDeg: 0,
    opacity: 1,
    blendMode: 'add' as const,
    cellIndex: idx,
    showShape: false,
  }));
  const snappy30 = applySnappySlashCurve(frames30, {
    direction: 'down_right',
    primaryColor: '#FDE047',
  });
  assert.equal(snappy30.length, 30);
  const total30Ms = snappy30.reduce((sum, f) => sum + (f.durationMs ?? 0), 0);
  assert.ok(total30Ms < 550, `Expected 30-frame single slash < 550ms, got ${total30Ms}ms`);
  assert.equal(snappy30[15].flashTarget, 'target');
  assert.ok((snappy30[15].durationMs ?? 0) >= 55);

  const combo3 = applySnappySlashCurve(frames30, {
    primaryColor: '#38BDF8',
    comboSplits: 3,
  });
  assert.equal(combo3.length, 30);
  const impacts = combo3
    .map((f, i) => ({ f, i }))
    .filter(({ f }) => Boolean(f.flashTarget));
  assert.equal(impacts.length, 3);
  assert.equal(impacts[0].f.flashTarget, 'target');
  assert.equal(impacts[1].f.flashTarget, 'target');
  assert.equal(impacts[2].f.flashTarget, 'screen');
  assert.equal(impacts[2].f.sfxBuiltin, 'heavy_slash');

  // Supports up to 60 timeline frames (valid & preserved) and rejects/clamps > 60
  const frames60 = buildDefaultTimelineForPreset(basePreset, 60);
  assert.equal(frames60.length, 60);
  assert.equal(
    validateVfxLibraryConfig({
      presets: [{ ...DEFAULT_VFX_PRESETS[0], useTimeline: true, frames: frames60 }],
    }).valid,
    true
  );
  const sanitized60 = sanitizeVfxLibraryConfig({
    presets: [{ ...basePreset, frames: frames60 }],
  }).presets[0];
  assert.equal(sanitized60.frames?.length, 60);

  const frames65 = Array.from({ length: 65 }, (_, idx) => ({
    ...frames60[0],
    id: `f65_${idx}`,
    cellIndex: idx % 48,
  }));
  const overLimit = validateVfxLibraryConfig({
    presets: [{ ...DEFAULT_VFX_PRESETS[0], useTimeline: true, frames: frames65 }],
  });
  assert.equal(overLimit.valid, false);
  assert.ok(overLimit.errors.some((e) => e.includes('Maksimal 60 frame')));

  const clamped60 = sanitizeVfxLibraryConfig({
    presets: [{ ...basePreset, frames: frames65 }],
  }).presets[0];
  assert.equal(clamped60.frames?.length, 60);
});

test('new procedural Pixi/2D shapes (claw_rend, lightning_strike, pierce_thrust, frost_shatter, fang_bite, arcane_sigil, earth_shatter) validate and sanitize cleanly', () => {
  const newShapes = [
    'claw_rend',
    'lightning_strike',
    'pierce_thrust',
    'frost_shatter',
    'fang_bite',
    'arcane_sigil',
    'earth_shatter',
  ] as const;

  const shapeIds = new Set(VFX_SHAPES.map((s) => s.id));
  for (const s of newShapes) {
    assert.ok(shapeIds.has(s), `Missing ${s} in VFX_SHAPES`);
    assert.ok(
      DEFAULT_VFX_PRESETS.some((p) => p.shape === s),
      `Missing default built-in preset for ${s}`
    );
  }

  const testPresets = newShapes.map((shape, i) => ({
    ...DEFAULT_VFX_PRESETS[0],
    id: `custom_${shape}`,
    name: `Test ${shape}`,
    shape,
    builtIn: false,
    beats: (i % 2) + 1,
  }));

  const res = validateVfxLibraryConfig({
    version: 1,
    presets: testPresets,
    effectBindings: {},
  });
  assert.equal(res.valid, true, `Validation failed: ${res.errors.join('; ')}`);

  const clean = sanitizeVfxLibraryConfig({ presets: testPresets });
  assert.deepEqual(
    clean.presets.map((p) => p.shape),
    [...newShapes]
  );
});

