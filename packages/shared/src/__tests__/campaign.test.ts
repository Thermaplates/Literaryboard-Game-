import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultConquestEnding,
  DEFAULT_CAMPAIGN_CONFIG,
  DEFAULT_CONQUEST_SETTINGS,
  STARTER_FACTIONS,
  sanitizeCampaignConfig,
  sanitizeConquestSettings,
} from '../index.js';

test('sanitizeCampaignConfig preserves and clamps sprite transforms on characters and lines', () => {
  const sanitized = sanitizeCampaignConfig({
    ...DEFAULT_CAMPAIGN_CONFIG,
    characters: [
      {
        id: 'char_orchestrator',
        name: 'Orchestrator',
        role: 'Penyelidik — Rondon',
        accent: 'orchestrator',
        isProtagonist: true,
        expressions: {
          serious: '/uploads/art/orch_serious.png',
          bad: 'javascript:alert(1)',
        },
        spriteScale: 1.356,
        spriteOffsetX: -12.44,
        spriteOffsetY: 8.76,
        spriteFlipX: true,
      },
      {
        id: 'char_exy',
        name: 'Exy',
        role: 'Asisten',
        accent: 'exy',
        spriteScale: 99,
        spriteOffsetX: -120,
        spriteOffsetY: 120,
        spriteFlipX: false,
      },
    ],
    prologue: [
      {
        id: 'line_1',
        characterId: 'char_orchestrator',
        speaker: 'Orchestrator',
        role: 'Penyelidik',
        position: 'left',
        accent: 'orchestrator',
        text: 'Halo Vilia.',
        expression: 'serious',
        spriteScale: 0.1,
        spriteOffsetX: 90,
        spriteOffsetY: -99,
        spriteFlipX: true,
      },
    ],
    chapters: [],
  });

  const [orch, exy] = sanitized.characters;
  assert.equal(orch.spriteScale, 1.36);
  assert.equal(orch.spriteOffsetX, -12.4);
  assert.equal(orch.spriteOffsetY, 8.8);
  assert.equal(orch.spriteFlipX, true);
  assert.deepEqual(orch.expressions, { serious: '/uploads/art/orch_serious.png' });

  assert.equal(exy.spriteScale, 2.5);
  assert.equal(exy.spriteOffsetX, -60);
  assert.equal(exy.spriteOffsetY, 60);
  assert.equal(exy.spriteFlipX, false);

  const [line] = sanitized.prologue;
  assert.equal(line.expression, 'serious');
  assert.equal(line.spriteScale, 0.3);
  assert.equal(line.spriteOffsetX, 60);
  assert.equal(line.spriteOffsetY, -50);
  assert.equal(line.spriteFlipX, true);

  assert.deepEqual(sanitized.chapters, []);
});

test('sanitizeConquestSettings preserves and validates factionEndings slides', () => {
  const sanitized = sanitizeConquestSettings({
    ...DEFAULT_CONQUEST_SETTINGS,
    factionEndings: {
      faction_orchestrator: {
        factionId: 'faction_orchestrator',
        title: 'Takhta Rondon',
        subtitle: 'Ending Faksi Orchestrator',
        bgmUrl: '/uploads/audio/ending_theme.mp3',
        bgmVolume: 0.27,
        voiceVolume: 1.4,
        slides: [
          {
            id: 's1',
            artUrl: '/uploads/art/ending_1.jpg',
            captionTitle: 'I. Fajar Baru',
            speaker: 'Orchestrator',
            text: 'Seluruh wilayah kini berada dalam simfoni kontrak Rondon.',
            voiceUrl: '/uploads/audio/vo_1.mp3',
            kenBurns: 'pan_left',
          },
          {
            id: 's2',
            artUrl: 'javascript:alert(1)',
            text: 'Slide kedua dengan URL tidak valid tetap disanitasi.',
            kenBurns: 'invalid_mode',
          },
        ],
      },
    },
  });

  const ending = sanitized.factionEndings?.faction_orchestrator;
  assert.ok(ending);
  assert.equal(ending.title, 'Takhta Rondon');
  assert.equal(ending.bgmUrl, '/uploads/audio/ending_theme.mp3');
  assert.equal(ending.bgmVolume, 0.27);
  assert.equal(ending.voiceVolume, 1);
  assert.equal(ending.slides.length, 2);
  assert.equal(ending.slides[0].kenBurns, 'pan_left');
  assert.equal(ending.slides[0].artUrl, '/uploads/art/ending_1.jpg');
  assert.equal(ending.slides[1].artUrl, undefined);
  assert.equal(ending.slides[1].kenBurns, 'zoom_in');

  const legacyEnding = sanitizeConquestSettings({
    ...DEFAULT_CONQUEST_SETTINGS,
    factionEndings: {
      faction_orchestrator: {
        title: 'Ending Lama',
        slides: [{ id: 'legacy', text: 'Volume bawaan tetap digunakan.' }],
      },
    },
  }).factionEndings?.faction_orchestrator;
  assert.equal(legacyEnding?.bgmVolume, 0.42);
  assert.equal(legacyEnding?.voiceVolume, 0.9);

  const fallback = buildDefaultConquestEnding(null, 'Apri');
  assert.equal(fallback.slides.length, 2);
});

test('buildDefaultConquestEnding returns the authored endings for mythology and cosmic factions', () => {
  const expectedEndings = [
    ['faction_lovecraft', "Ph'nglui Mglw'nafh Cthulhu R'lyeh"],
    ['faction_kosemen', 'All Tomorrows: Kehendak The Qu'],
    ['faction_1795711636775', 'There is No God'],
    ['faction_1795805362447', 'Kembalinya Sang Raja Masa Depan'],
    ['faction_greek', 'Amarah dan Kemuliaan Olympus'],
    ['faction_norse', 'Takhta Odin di Atas Sembilan Alam'],
    ['faction_egypt', 'Kejayaan Bahtra Matahari Ra'],
    ['faction_maya', 'Kebangkitan Dewa-Dewa Xibalba'],
    ['faction_japan', 'Cahaya Abadi Amaterasu'],
    ['faction_china', 'Titah Kaisar Giok & Naga Surgawi'],
    ['faction_cosmic_gods', 'The Null: Akhir dari Segalanya'],
    ['faction_disturbing', 'Pesta Parasit dan Horor Biologis'],
    ['faction_nusantara', 'Sumpah Laut Selatan & Pusaka Nusantara'],
  ] as const;

  for (const [factionId, title] of expectedEndings) {
    const ending = buildDefaultConquestEnding({
      ...STARTER_FACTIONS[0],
      id: factionId,
    });
    assert.equal(ending.factionId, factionId);
    assert.equal(ending.title, title);
    assert.equal(ending.slides.length, 3);
    assert.ok(ending.slides.every((slide) => slide.text.length > 0));
    assert.ok(ending.slides.every((slide) => slide.kenBurns));
  }

  const chinaEnding = buildDefaultConquestEnding({
    ...STARTER_FACTIONS[0],
    id: 'faction_china',
  });
  assert.equal(chinaEnding.slides[2].speaker, 'Kaisar Giok (Jade Emperor)');
  assert.equal(chinaEnding.slides[2].kenBurns, 'zoom_out');
  assert.match(chinaEnding.slides[0].text, /Sun Wukong/);
});

