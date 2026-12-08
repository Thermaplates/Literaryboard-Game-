import type { BotDifficulty } from './types.js';

export type CampaignSpeakerPosition = 'left' | 'right' | 'center' | 'narrator';
export type CampaignSpeakerAccent = 'narrator' | 'orchestrator' | 'exy' | 'enemy';
export type CampaignDialogueMode = 'standard' | 'narration_black' | 'cg_focus';
export type CampaignStageBehavior = 'auto' | 'fixed' | 'clear';
export type CampaignLineTransition = 'none' | 'fade_black' | 'dissolve' | 'flash';

export const CAMPAIGN_EXPRESSION_PRESETS: ReadonlyArray<{
  key: string;
  label: string;
}> = [
  { key: 'neutral', label: 'Netral (Bawaan)' },
  { key: 'serious', label: 'Serius' },
  { key: 'annoyed', label: 'Kesal' },
  { key: 'surprised', label: 'Terkejut' },
  { key: 'happy', label: 'Senang' },
  { key: 'sad', label: 'Sedih' },
  { key: 'angry', label: 'Marah' },
  { key: 'smug', label: 'Percaya Diri' },
];

export interface CampaignCharacter {
  id: string;
  name: string;
  role: string;
  accent: CampaignSpeakerAccent;
  defaultSpriteUrl?: string;
  expressions?: Record<string, string>;
  isProtagonist?: boolean;
  nameColor?: string;
  spriteScale?: number;
  spriteOffsetX?: number;
  spriteOffsetY?: number;
  spriteFlipX?: boolean;
}

export interface CampaignDialogueLine {
  id: string;
  characterId?: string;
  speaker: string;
  role: string;
  position: CampaignSpeakerPosition;
  accent: CampaignSpeakerAccent;
  mode?: CampaignDialogueMode;
  stageBehavior?: CampaignStageBehavior;
  transition?: CampaignLineTransition;
  text: string;
  expression?: string;
  spriteUrl?: string;
  voiceUrl?: string;
  bgUrl?: string;
  spriteScale?: number;
  spriteOffsetX?: number;
  spriteOffsetY?: number;
  spriteFlipX?: boolean;
}

export interface CampaignRewardCard {
  id: string;
  name: string;
  title: string;
  element: string;
  power: number;
  skillSummary: string;
  lore: string;
}

export interface CampaignChoiceOption {
  id: string;
  label: string;
  alignment: 'diplomasi' | 'dominasi';
  desc: string;
}

export interface CampaignChapter {
  id: string;
  number: number;
  title: string;
  region: string;
  subtitle: string;
  enemyName: string;
  enemyTitle: string;
  difficultyLabel: string;
  bgUrl?: string;
  bgmUrl?: string;
  enemySpriteUrl?: string;
  orchestratorFactionId?: string;
  botFactionId?: string;
  botName?: string;
  botDifficulty?: BotDifficulty;
  preBattleDialogue: CampaignDialogueLine[];
  postBattleDialogue: CampaignDialogueLine[];
  rewardCard: CampaignRewardCard;
  storyChoice?: {
    choiceKey: string;
    prompt: string;
    options: CampaignChoiceOption[];
  };
}

export interface CampaignConfig {
  title: string;
  orchestratorName: string;
  orchestratorFactionId: string;
  orchestratorSpriteUrl?: string;
  exyName: string;
  exySpriteUrl?: string;
  prologueBgUrl?: string;
  prologueBgmUrl?: string;
  characters: CampaignCharacter[];
  prologue: CampaignDialogueLine[];
  chapters: CampaignChapter[];
}

export const DEFAULT_CAMPAIGN_CHARACTERS: CampaignCharacter[] = [
  {
    id: 'char_orchestrator',
    name: 'Orchestrator',
    role: 'Penyelidik & Pemilik Kontrak — Rondon',
    accent: 'orchestrator',
    isProtagonist: true,
    nameColor: '#E5C07B',
  },
  {
    id: 'char_exy',
    name: 'Exy',
    role: 'Asisten & Pemanggil Unit — Rondon',
    accent: 'exy',
    isProtagonist: false,
    nameColor: '#93C5FD',
  },
  {
    id: 'char_arthur',
    name: 'Raja Arthur',
    role: 'Penguasa Kingdom of Camelot',
    accent: 'enemy',
    isProtagonist: false,
    nameColor: '#FCA5A5',
  },
  {
    id: 'char_luna',
    name: 'Luna',
    role: 'Bintang Kecil Rondon',
    accent: 'orchestrator',
    isProtagonist: false,
    nameColor: '#FDE68A',
  },
  {
    id: 'char_astra',
    name: 'Astra',
    role: 'Bintang Kecil Rondon',
    accent: 'exy',
    isProtagonist: false,
    nameColor: '#C4B5FD',
  },
];

export const DEFAULT_CAMPAIGN_CONFIG: CampaignConfig = {
  title: 'Kronik Benua Vilia — Bab 1: Sesuatu yang Merangkak dari Kabut',
  orchestratorName: 'Orchestrator',
  orchestratorFactionId: 'faction_orchestrator',
  exyName: 'Exy',
  characters: DEFAULT_CAMPAIGN_CHARACTERS,
  prologue: [
    {
      id: 'ad1_01',
      speaker: 'Narator',
      role: 'Adegan I — Ruang Sidang Batu Hitam, Kingdom of Camelot',
      position: 'narrator',
      accent: 'narrator',
      mode: 'narration_black',
      transition: 'fade_black',
      text: "Hujan gerimis menyapu menara-menara kelabu Kingdom of Camelot. Di balik jendela kaca patri yang menjulang tinggi, perairan gelap Natu's Black Sea tampak tenang namun ganjil—kabut tebal berwarna abu-abu pucat merayap dari tengah lautan, menelan garis pantai hingga pelabuhan Camelot nyaris tak terlihat.",
    },
    {
      id: 'ad1_02',
      speaker: 'Narator',
      role: 'Ruang Sidang Batu Hitam',
      position: 'narrator',
      accent: 'narrator',
      mode: 'narration_black',
      transition: 'dissolve',
      text: "Di dalam Ruang Sidang Batu Hitam, Raja Arthur dari Camelot berdiri di depan meja peta dunia Vilia yang terbentang luas. Di atasnya tergambar delapan wilayah kekuasaan besar: Olympian Empire, Kingdom of Khamiet, Kingdom of Camelot, Kingdom of Xibalba, dan Tianlong Dynasty di daratan barat; Kingdom of Asgard di pulau besar selatan; serta Empire of Takamagahara dan Kingdom of Samudraloka di daratan timur jauh. Namun tidak ada satu pun tanda di tengah Natu's Black Sea.",
    },
    {
      id: 'ad1_03',
      speaker: 'Narator',
      role: 'Ruang Sidang Batu Hitam',
      position: 'narrator',
      accent: 'narrator',
      mode: 'standard',
      stageBehavior: 'clear',
      transition: 'fade_black',
      text: 'Pintu kayu ek raksasa terbuka.',
    },
    {
      id: 'ad1_04',
      characterId: 'char_orchestrator',
      speaker: 'Narator',
      role: '',
      position: 'left',
      accent: 'narrator',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'dissolve',
      text: 'Dua sosok melangkah masuk. Di depan, seorang pria bertubuh tegap berjalan dengan aura dingin dan mencekam: mantel trench coat berkerah tinggi dengan topi fedora bertepi lebar yang menenggelamkan kedua matanya dalam bayangan pekat. Dialah Orchestrator dari Rondon.',
    },
    {
      id: 'ad1_05',
      characterId: 'char_exy',
      speaker: 'Narator',
      role: '',
      position: 'right',
      accent: 'narrator',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'none',
      text: 'Di belakangnya berjalan Exy—gadis berambut pirang pendek acak-acakan dengan sweater turtleneck abu-abu gelap longgar. Mata abu-abu pucatnya yang tampak sayu kini menyipit kesal menatap punggung atasannya.',
    },
    {
      id: 'ad1_06',
      characterId: 'char_arthur',
      speaker: 'Raja Arthur',
      role: 'Penguasa Kingdom of Camelot',
      position: 'right',
      accent: 'enemy',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'none',
      text: 'Terima kasih sudah datang, Orchestrator dari Rondon. Dan juga asistennya, Nona Exy.',
    },
    {
      id: 'ad1_07',
      characterId: 'char_orchestrator',
      speaker: 'Orchestrator',
      role: 'Penyelidik & Pemilik Kontrak — Rondon',
      position: 'left',
      accent: 'orchestrator',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'none',
      text: "Jika ini perintah langsung dari Raja Camelot, mana mungkin saya menolak. Nah... ini soal urusan 'itu', kan.",
    },
    {
      id: 'ad1_08',
      characterId: 'char_exy',
      speaker: 'Exy',
      role: 'Berbisik tajam',
      position: 'right',
      accent: 'exy',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'none',
      text: "Sensei... 'itu' maksudnya apa? Jangan bilang Anda lupa lagi isi surat panggilannya?!",
    },
    {
      id: 'ad1_09',
      characterId: 'char_orchestrator',
      speaker: 'Orchestrator',
      role: 'Dengan nada berat dan keren',
      position: 'left',
      accent: 'orchestrator',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'none',
      text: 'Hmm... seingatku, dari arah laut ada sesuatu yang... eh, atau dari hutan ya? Yah, keduanya kurang lebih sama saja.',
    },
    {
      id: 'ad1_10',
      characterId: 'char_exy',
      speaker: 'Exy',
      role: 'Asisten & Pemanggil Unit — Rondon',
      position: 'right',
      accent: 'exy',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'none',
      text: 'Mana mungkin sama! Padahal di dalam kereta kuda tadi sudah kubacakan sampai tiga kali! Astaga, orang ini benar-benar deh...!',
    },
    {
      id: 'ad1_11',
      characterId: 'char_arthur',
      speaker: 'Raja Arthur',
      role: 'Mendorong dua bundel laporan ke depan',
      position: 'right',
      accent: 'enemy',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'none',
      text: 'Ehem... sebenarnya, keduanya benar. Seminggu terakhir ini, di wilayah pesisir Camelot dan di hutan lebat di belakangnya, monster-monster yang belum pernah terlihat sebelumnya terus bermunculan.',
    },
    {
      id: 'ad1_12',
      characterId: 'char_exy',
      speaker: 'Exy',
      role: 'Langsung serius, membuka buku catatan',
      position: 'right',
      accent: 'exy',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'none',
      text: 'Pesisir dan hutan, ya? Apakah mungkin kelinci percobaan serikat penyihir yang kabur, atau senjata dari Khamiet maupun Xibalba...',
    },
    {
      id: 'ad1_13',
      characterId: 'char_arthur',
      speaker: 'Raja Arthur',
      role: 'Penguasa Kingdom of Camelot',
      position: 'right',
      accent: 'enemy',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'none',
      text: "Bukan. Yang dilihat penduduk desa nelayan adalah monster berkaki dua dengan sisik seperti ikan dan mata seperti katak. Katanya mereka merangkak naik dari Natu's Black Sea. Sedangkan di dalam hutan... makhluk menjijikkan seperti sulur daging hidup menyerang para pemburu.",
    },
    {
      id: 'ad1_14',
      characterId: 'char_orchestrator',
      speaker: 'Orchestrator',
      role: 'Suaranya turun setengah oktaf—dingin dan serius',
      position: 'left',
      accent: 'orchestrator',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'none',
      text: "Yang merangkak dari laut bersisik itu 'Deep One'... dan parasit daging di hutan itu, kemungkinan besar 'Crawling Symbiote'.",
    },
    {
      id: 'ad1_15',
      characterId: 'char_arthur',
      speaker: 'Raja Arthur',
      role: 'Membelalakkan mata',
      position: 'right',
      accent: 'enemy',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'flash',
      text: 'Apa katamu?! Kau tahu nama monster-monster itu?!',
    },
    {
      id: 'ad1_16',
      characterId: 'char_exy',
      speaker: 'Exy',
      role: 'Menoleh cepat ke arah Orchestrator',
      position: 'right',
      accent: 'exy',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'none',
      text: "Tunggu sebentar, Sensei! 'Deep One'?! 'Crawling Symbiote'?! Di ensiklopedia satwa maupun kitab mitologi Vilia tidak ada nama-nama itu! Anda tahu dari mana?!",
    },
    {
      id: 'ad1_17',
      characterId: 'char_orchestrator',
      speaker: 'Orchestrator',
      role: 'Berpikir dramatis lalu memiringkan kepala sedikit',
      position: 'left',
      accent: 'orchestrator',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'none',
      text: "...Lho? Aku dengar di mana ya dulu. Yah, seingatku... dulu di dekat semacam 'gerbang'... hmm, tidak ingat.",
    },
    {
      id: 'ad1_18',
      characterId: 'char_exy',
      speaker: 'Exy',
      role: 'Urat halus nyaris muncul di pelipisnya',
      position: 'right',
      accent: 'exy',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'none',
      text: "HAAA?! Itu barusan bagian paling penting, kan! Anda mau mengakhirinya begitu saja dengan 'tidak ingat'?!",
    },
    {
      id: 'ad1_19',
      characterId: 'char_orchestrator',
      speaker: 'Orchestrator',
      role: 'Penyelidik & Pemilik Kontrak — Rondon',
      position: 'left',
      accent: 'orchestrator',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'none',
      text: 'Jangan marah-marah begitu, Exy. Kalau kita lihat langsung di lokasi, pasti aku ingat lagi. ...Mungkin.',
    },
    {
      id: 'ad1_20',
      characterId: 'char_arthur',
      speaker: 'Raja Arthur',
      role: 'Penguasa Kingdom of Camelot',
      position: 'right',
      accent: 'enemy',
      mode: 'standard',
      stageBehavior: 'auto',
      transition: 'none',
      text: 'Pokoknya... jika hal ini bocor ke kerajaan lain, kekacauan yang lebih besar akan terjadi. Orchestrator, Exy. Pertama-tama, selidiki desa nelayan di pesisir timur dan hutan di dekatnya. Cari tahu dari mana mereka berasal... aku ingin kalian mengungkapnya.',
    },
  ],
  chapters: [],
};

function cleanStr(val: unknown, fallback = '', maxLen = 600): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

function cleanUrl(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const t = val.trim();
  if (!t) return undefined;
  if (t.startsWith('/uploads/') || t.startsWith('http://') || t.startsWith('https://')) {
    return t.slice(0, 500);
  }
  return undefined;
}

function cleanNum(
  val: unknown,
  min: number,
  max: number,
  decimals = 2
): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  const clamped = Math.max(min, Math.min(max, val));
  const factor = 10 ** decimals;
  return Math.round(clamped * factor) / factor;
}

function sanitizeCharacter(raw: unknown, idx: number): CampaignCharacter {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const accRaw = o.accent;
  const accent: CampaignSpeakerAccent =
    accRaw === 'narrator' || accRaw === 'orchestrator' || accRaw === 'exy' || accRaw === 'enemy'
      ? accRaw
      : 'exy';
  const colorRaw = typeof o.nameColor === 'string' ? o.nameColor.trim() : '';
  const nameColor = /^#[0-9A-Fa-f]{6}$/.test(colorRaw) ? colorRaw : undefined;
  let expressions: Record<string, string> | undefined;
  if (o.expressions && typeof o.expressions === 'object' && !Array.isArray(o.expressions)) {
    const out: Record<string, string> = {};
    for (const [rawKey, rawUrl] of Object.entries(o.expressions as Record<string, unknown>).slice(0, 12)) {
      const k = rawKey.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
      const u = cleanUrl(rawUrl);
      if (k && u) out[k] = u;
    }
    if (Object.keys(out).length > 0) expressions = out;
  }
  return {
    id: cleanStr(o.id, `char_${idx + 1}`, 64),
    name: cleanStr(o.name, `Karakter ${idx + 1}`, 64),
    role: cleanStr(o.role, '', 100),
    accent,
    defaultSpriteUrl: cleanUrl(o.defaultSpriteUrl),
    ...(expressions ? { expressions } : {}),
    isProtagonist: Boolean(o.isProtagonist),
    nameColor,
    spriteScale: cleanNum(o.spriteScale, 0.3, 2.5, 2),
    spriteOffsetX: cleanNum(o.spriteOffsetX, -60, 60, 1),
    spriteOffsetY: cleanNum(o.spriteOffsetY, -50, 60, 1),
    spriteFlipX: typeof o.spriteFlipX === 'boolean' ? o.spriteFlipX : undefined,
  };
}

function sanitizeLine(raw: unknown, idx: number): CampaignDialogueLine {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const posRaw = o.position;
  const position: CampaignSpeakerPosition =
    posRaw === 'left' || posRaw === 'right' || posRaw === 'center' || posRaw === 'narrator'
      ? posRaw
      : 'narrator';
  const accRaw = o.accent;
  const accent: CampaignSpeakerAccent =
    accRaw === 'narrator' || accRaw === 'orchestrator' || accRaw === 'exy' || accRaw === 'enemy'
      ? accRaw
      : position === 'left'
        ? 'orchestrator'
        : position === 'right'
          ? 'exy'
          : 'narrator';
  const modeRaw = o.mode;
  const mode: CampaignDialogueMode =
    modeRaw === 'narration_black' || modeRaw === 'cg_focus' || modeRaw === 'standard'
      ? modeRaw
      : 'standard';
  const sbRaw = o.stageBehavior;
  const stageBehavior: CampaignStageBehavior =
    sbRaw === 'fixed' || sbRaw === 'clear' || sbRaw === 'auto'
      ? sbRaw
      : 'auto';
  const trRaw = o.transition;
  const transition: CampaignLineTransition =
    trRaw === 'fade_black' || trRaw === 'dissolve' || trRaw === 'flash' || trRaw === 'none'
      ? trRaw
      : 'none';
  return {
    id: cleanStr(o.id, `line_${idx + 1}`, 64),
    characterId: cleanStr(o.characterId, '', 64) || undefined,
    speaker: cleanStr(o.speaker, 'Narator', 80),
    role: cleanStr(o.role, '', 100),
    position,
    accent,
    mode,
    stageBehavior,
    transition,
    text: cleanStr(o.text, '...', 1000),
    expression: cleanStr(o.expression, '', 32) || undefined,
    spriteUrl: cleanUrl(o.spriteUrl),
    voiceUrl: cleanUrl(o.voiceUrl),
    bgUrl: cleanUrl(o.bgUrl),
    spriteScale: cleanNum(o.spriteScale, 0.3, 2.5, 2),
    spriteOffsetX: cleanNum(o.spriteOffsetX, -60, 60, 1),
    spriteOffsetY: cleanNum(o.spriteOffsetY, -50, 60, 1),
    spriteFlipX: typeof o.spriteFlipX === 'boolean' ? o.spriteFlipX : undefined,
  };
}

function sanitizeChapter(raw: unknown, idx: number): CampaignChapter {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rewardRaw = (o.rewardCard && typeof o.rewardCard === 'object'
    ? o.rewardCard
    : {}) as Record<string, unknown>;
  const choiceRaw =
    o.storyChoice && typeof o.storyChoice === 'object'
      ? (o.storyChoice as Record<string, unknown>)
      : null;

  const preLines = Array.isArray(o.preBattleDialogue)
    ? o.preBattleDialogue.map((l, i) => sanitizeLine(l, i))
    : [];
  const postLines = Array.isArray(o.postBattleDialogue)
    ? o.postBattleDialogue.map((l, i) => sanitizeLine(l, i))
    : [];

  return {
    id: cleanStr(o.id, `ch_${idx + 1}`, 64),
    number: idx + 1,
    title: cleanStr(o.title, `Babak ${idx + 1}`, 100),
    region: cleanStr(o.region, 'Benua Vilia', 120),
    subtitle: cleanStr(o.subtitle, '', 240),
    enemyName: cleanStr(o.enemyName, 'Musuh Vilia', 80),
    enemyTitle: cleanStr(o.enemyTitle, 'Lawan Babak', 100),
    difficultyLabel: cleanStr(o.difficultyLabel, `Babak ${idx + 1}`, 60),
    bgUrl: cleanUrl(o.bgUrl),
    bgmUrl: cleanUrl(o.bgmUrl),
    enemySpriteUrl: cleanUrl(o.enemySpriteUrl),
    orchestratorFactionId: cleanStr(o.orchestratorFactionId, '', 80) || undefined,
    botFactionId: cleanStr(o.botFactionId, '', 80) || undefined,
    botName: cleanStr(o.botName, '', 48) || undefined,
    botDifficulty: o.botDifficulty === 'casual' ? 'casual' : 'tactical',
    preBattleDialogue:
      preLines.length > 0
        ? preLines
        : [
            sanitizeLine(
              {
                speaker: 'Exy',
                position: 'right',
                accent: 'exy',
                text: 'Bersiap menghadapi pertempuran!',
              },
              0
            ),
          ],
    postBattleDialogue:
      postLines.length > 0
        ? postLines
        : [
            sanitizeLine(
              {
                speaker: 'Exy',
                position: 'right',
                accent: 'exy',
                text: 'Pertempuran selesai!',
              },
              0
            ),
          ],
    rewardCard: {
      id: cleanStr(rewardRaw.id, `camp_card_${idx + 1}`, 64),
      name: cleanStr(rewardRaw.name, `Sekutu Kontrak #${idx + 1}`, 80),
      title: cleanStr(rewardRaw.title, 'Kartu Karakter', 80),
      element: cleanStr(rewardRaw.element, 'Kosmik', 40),
      power: Math.max(1, Math.min(9999, Math.round(Number(rewardRaw.power) || 250))),
      skillSummary: cleanStr(rewardRaw.skillSummary, 'Kartu sekutu khusus Campaign.', 240),
      lore: cleanStr(rewardRaw.lore, '', 300),
    },
    storyChoice:
      choiceRaw && Array.isArray(choiceRaw.options) && choiceRaw.options.length >= 2
        ? {
            choiceKey: cleanStr(choiceRaw.choiceKey, `choice_${idx + 1}`, 64),
            prompt: cleanStr(choiceRaw.prompt, 'Pilih keputusanmu:', 240),
            options: choiceRaw.options.slice(0, 4).map((opt, oi) => {
              const oo = (opt && typeof opt === 'object' ? opt : {}) as Record<string, unknown>;
              return {
                id: cleanStr(oo.id, `opt_${oi + 1}`, 40),
                label: cleanStr(oo.label, `Pilihan ${oi + 1}`, 120),
                alignment: oo.alignment === 'dominasi' ? 'dominasi' : 'diplomasi',
                desc: cleanStr(oo.desc, '', 240),
              };
            }),
          }
        : undefined,
  };
}

export function sanitizeCampaignConfig(raw: unknown): CampaignConfig {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_CAMPAIGN_CONFIG);
  }
  const o = raw as Record<string, unknown>;
  const prologue = Array.isArray(o.prologue)
    ? o.prologue.map((l, i) => sanitizeLine(l, i))
    : structuredClone(DEFAULT_CAMPAIGN_CONFIG.prologue);
  const chapters = Array.isArray(o.chapters)
    ? o.chapters.map((c, i) => sanitizeChapter(c, i))
    : structuredClone(DEFAULT_CAMPAIGN_CONFIG.chapters);

  const orchestratorSpriteUrl = cleanUrl(o.orchestratorSpriteUrl);
  const exySpriteUrl = cleanUrl(o.exySpriteUrl);
  const orchestratorName = cleanStr(o.orchestratorName, 'Orchestrator', 40);
  const exyName = cleanStr(o.exyName, 'Exy', 40);

  const characters: CampaignCharacter[] =
    Array.isArray(o.characters) && o.characters.length > 0
      ? o.characters.map((c, i) => sanitizeCharacter(c, i))
      : structuredClone(DEFAULT_CAMPAIGN_CHARACTERS).map((ch) => {
          if (ch.id === 'char_orchestrator') {
            return {
              ...ch,
              name: orchestratorName,
              defaultSpriteUrl: orchestratorSpriteUrl ?? ch.defaultSpriteUrl,
            };
          }
          if (ch.id === 'char_exy') {
            return {
              ...ch,
              name: exyName,
              defaultSpriteUrl: exySpriteUrl ?? ch.defaultSpriteUrl,
            };
          }
          return ch;
        });

  return {
    title: cleanStr(o.title, DEFAULT_CAMPAIGN_CONFIG.title, 100),
    orchestratorName,
    orchestratorFactionId: cleanStr(
      o.orchestratorFactionId,
      DEFAULT_CAMPAIGN_CONFIG.orchestratorFactionId,
      80
    ),
    orchestratorSpriteUrl,
    exyName,
    exySpriteUrl,
    prologueBgUrl: cleanUrl(o.prologueBgUrl),
    prologueBgmUrl: cleanUrl(o.prologueBgmUrl),
    characters,
    prologue,
    chapters,
  };
}
