import type {
  AggregatedTechStats,
  ArenaId,
  BoardCard,
  BoardRowKey,
  BossAttackAbility,
  BossDefinition,
  CardDefinition,
  ClientBoardCard,
  ConquestEndingKenBurns,
  ConquestEndingSlide,
  ConquestFactionEnding,
  ConquestLayoutMode,
  ConquestSettings,
  ConquestState,
  CustomConquestMap,
  CustomConquestTerritory,
  CustomEventDefinition,
  CustomEventEffectKind,
  ElementType,
  EnvironmentEventType,
  FactionDefinition,
  FactionTechNode,
  MechanicsConfig,
  SeatBoardState,
  ShopItemDefinition,
  TechCardId,
  TechChoiceOption,
  TechStatDelta,
  TerritoryPassiveType,
} from './types.js';
import { computeSeatTotal } from './scoring.js';
import { ALL_AUDIO_ELEMENT_IDS } from './audio.js';

export const COSMIC_CONQUEST_MULT = 25;

export const ALL_CONQUEST_LAYOUTS: ConquestLayoutMode[] = [
  'compact_ring',
  'dual_ring',
  'hybrid_ring',
];

export const ALL_ENVIRONMENT_EVENTS: EnvironmentEventType[] = [
  'blizzard',
  'tempest',
  'rally_season',
  'plague_mist',
  'grand_eclipse',
  'goblin_raid',
  'clear_skies',
];

export const ALL_TECH_IDS: TechCardId[] = [
  'steal_enemy_card',
  'wildcard_recruit',
  'royal_armor',
  'extra_supply',
  'resonance_amp',
  'capital_shield',
  'sabotage_strike',
  'goblin_hunter',
];

export const CUSTOM_CONQUEST_MAP_MIN_TERRITORIES = 6;
export const CUSTOM_CONQUEST_MAP_MAX_TERRITORIES = 24;

const VALID_TERRITORY_ARENAS = [
  'neutral',
  'front_boost',
  'back_boost',
  'underdog',
  'abyssal_library',
  'blood_eclipse',
  'clockwork_citadel',
  'celestial_shrine',
] as const;
const VALID_TERRITORY_PASSIVES: TerritoryPassiveType[] = [
  'armor_first',
  'extra_draw',
  'starting_bonus',
  'link_boost',
  'weather_shield',
  'spy_bounty',
];

export const DEFAULT_CONQUEST_SETTINGS: ConquestSettings = {
  defaultMaxRounds: 6,
  neutralTerritoriesCount: 4,
  voteSeconds: 20,
  techDraftSeconds: 15,
  defenderBonus: 2,
  goblinEnabled: true,
  goblinBaseHp: 8,
  goblinThreatBase: 12,
  goblinRaidDamage: 2,
  techTreeEnabled: true,
  enabledEvents: [...ALL_ENVIRONMENT_EVENTS],
  enabledTechs: [...ALL_TECH_IDS],
  enabledLayouts: [...ALL_CONQUEST_LAYOUTS],
  defaultLayout: 'compact_ring',
};

export const DEFAULT_CONQUEST_ENDING_BGM_VOLUME = 0.42;
export const DEFAULT_CONQUEST_ENDING_VOICE_VOLUME = 0.9;

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function clampVolume(v: unknown, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(1, v));
}

function isSafeUploadPath(value: string, directory: 'audio' | 'maps'): boolean {
  return (
    value.startsWith(`/uploads/${directory}/`) &&
    value.length <= 512 &&
    !value.includes('..') &&
    /^[a-zA-Z0-9/_\-.]+$/.test(value)
  );
}

function isSafeMediaUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const t = value.trim();
  if (!t || t.includes('..')) return undefined;
  if (
    t.startsWith('/uploads/') ||
    t.startsWith('http://') ||
    t.startsWith('https://')
  ) {
    return t.slice(0, 512);
  }
  return undefined;
}

const VALID_ENDING_KEN_BURNS: ConquestEndingKenBurns[] = [
  'zoom_in',
  'zoom_out',
  'pan_left',
  'pan_right',
  'static',
];

const DEFAULT_FACTION_ENDINGS: Record<
  string,
  Omit<ConquestFactionEnding, 'factionId' | 'bgmUrl'>
> = {
  faction_lovecraft: {
    title: "Ph'nglui Mglw'nafh Cthulhu R'lyeh",
    subtitle: 'Ending Faksi • Cthulhu Mythos',
    slides: [
      {
        id: 'lovecraft_ending_1',
        captionTitle: 'I. Panggilan dari Dasar Samudra',
        speaker: 'Narator',
        text: 'Dari pesisir yang disapu pasang surut hitam, para Deep One dan pemuja Esoteric Order of Dagon menyanyikan litani terlarang secara serempak. Di bawah bayangan Nyarlathotep yang tertawa di antara reruntuhan kota, setiap benteng dan akal sehat para penantang hancur bahkan sebelum mereka sempat mengangkat senjata.',
        kenBurns: 'zoom_in',
      },
      {
        id: 'lovecraft_ending_2',
        captionTitle: "II. Bangkitnya R'lyeh",
        speaker: 'Narator',
        text: "Samudra terbelah dengan gemuruh yang memecahkan langit. Batu-batu raksasa bergeometri mustahil dari kota tenggelam R'lyeh menjulang ke permukaan. Ketika gerbang batu kolosal itu terbuka, sosok agung bersayap naga dan berwajah tentakel—Great Cthulhu—melangkah keluar dari tidurnya yang panjang.",
        kenBurns: 'pan_right',
      },
      {
        id: 'lovecraft_ending_3',
        captionTitle: 'III. Mimpi Sang Pendeta Agung',
        speaker: 'Cthulhu / Narator',
        text: "Langit retak di bawah tatapan Yog-Sothoth, sementara alunan seruling gila dari istana Azathoth menggema di kepala setiap makhluk hidup yang tersisa. Dunia kini sepenuhnya milik para Great Old Ones. Ph'nglui mglw'nafh Cthulhu R'lyeh wgah'nagl fhtagn—yang mati bukanlah abadi, dan kini sang pemimpi telah terjaga.",
        kenBurns: 'zoom_out',
      },
    ],
  },
  faction_kosemen: {
    title: 'All Tomorrows: Kehendak The Qu',
    subtitle: 'Ending Faksi • Rekayasa Genetika & Pasca-Manusia',
    slides: [
      {
        id: 'kosemen_ending_1',
        captionTitle: 'I. Datangnya Para Pengubah Wujud',
        speaker: 'Narator',
        text: 'Langit dipenuhi siluet bersayap serangga bermata majemuk yang melayang tanpa suara. The Qu telah memutus perlawanan terakhir seluruh faksi di peta. Bagi mereka, para manusia, ksatria, dan monster bukanlah musuh yang pantas dibunuh—melainkan bahan mentah yang terlalu sombong mempertahankan bentuk aslinya.',
        kenBurns: 'zoom_in',
      },
      {
        id: 'kosemen_ending_2',
        captionTitle: 'II. Hukuman Daging dan Gen',
        speaker: 'Narator',
        text: 'Dalam beberapa generasi yang kejam, anatomi para pecundang dibongkar total. Sebagian dipipihkan menjadi ubin daging hidup seperti para Colonials yang hanya bisa menatap langit dalam diam, sebagian lain diubah menjadi hewan ternak, pemburu buas, atau ornamen bernapas yang melupakan bahasa dan sejarah nenek moyangnya.',
        kenBurns: 'pan_left',
      },
      {
        id: 'kosemen_ending_3',
        captionTitle: 'III. Masa Depan di Luar Manusia',
        speaker: 'Pengamat Sejarah (Author)',
        text: 'Jutaan tahun kemudian, di atas puing peradaban lama yang telah lama dilupakan, hanya makhluk-makhluk pasca-manusia dan para Asteromorph di kehampaan yang masih mengingat bahwa spesies mereka pernah berdiri tegak. Segala kejayaan lama telah punah; yang abadi hanyalah evolusi yang tak kenal ampun.',
        kenBurns: 'zoom_out',
      },
    ],
  },
  faction_1795711636775: {
    title: 'There is No God',
    subtitle: 'Ending Faksi • Eternal Loop & Penyatuan Mutlak',
    slides: [
      {
        id: 'unity_ending_1',
        captionTitle: 'I. Gugurnya Seluruh Pantheon',
        speaker: 'Narator',
        text: 'Satu per satu dewa, raja, dan makhluk kosmik kehilangan wujudnya saat There is No God bergema ke seluruh penjuru wilayah. Doa tidak lagi dijawab, mukjizat berhenti bekerja, dan takhta-takhta suci hancur menjadi debu tanpa pemilik.',
        kenBurns: 'zoom_in',
      },
      {
        id: 'unity_ending_2',
        captionTitle: 'II. Terkuncinya Eternal Loop',
        speaker: 'Narator',
        text: 'Waktu berhenti mengalir maju dan mulai melipat dirinya sendiri. Seluruh wilayah di peta terhisap ke dalam Eternal Loop—sebuah siklus tak berujung di mana tidak ada lagi kemenangan baru, tidak ada kekalahan baru, dan tidak ada satu pun kehendak individu yang tersisa di luar Unity.',
        kenBurns: 'pan_right',
      },
      {
        id: 'unity_ending_3',
        captionTitle: 'III. Hanya Satu, Tanpa Tuhan',
        speaker: 'Unity',
        text: 'Tidak ada surga di atas, tidak ada neraka di bawah, dan tidak ada pencipta yang berhak menghakimi. Seluruh eksistensi telah disatukan ke dalam satu kesadaran sunyi yang berputar selamanya. Di dunia ini, akhirnya terbukti satu kebenaran mutlak: tidak ada Tuhan.',
        kenBurns: 'zoom_out',
      },
    ],
  },
  faction_1795805362447: {
    title: 'Kembalinya Sang Raja Masa Depan',
    subtitle: 'Ending Faksi • Legenda Camelot & Excalibur',
    slides: [
      {
        id: 'camelot_ending_1',
        captionTitle: 'I. Tebasan Cahaya Excalibur',
        speaker: 'Narator',
        text: 'Di puncak pertempuran paling kelam, kilatan emas Excalibur membelah kabut dan kegelapan yang menyelimuti medan perang. Dipimpin Raja Arthur bersama Lancelot, Gawain, dan para Ksatria Meja Bundar, setiap benteng lawan akhirnya berlutut di hadapan panji Naga Merah dan Emas.',
        kenBurns: 'zoom_in',
      },
      {
        id: 'camelot_ending_2',
        captionTitle: 'II. Sihir Merlin dan Benteng Damai',
        speaker: 'Narator',
        text: 'Atas petunjuk Merlin, segel-segel kuno dipasang di seluruh perbatasan untuk menahan kembalinya kekacauan. Dari pesisir laut hingga daratan pedalaman, hukum ksatria ditegakkan kembali, menyatukan seluruh kerajaan yang terpecah di bawah satu mahkota agung Camelot.',
        kenBurns: 'pan_right',
      },
      {
        id: 'camelot_ending_3',
        captionTitle: 'III. Janji Avalon',
        speaker: 'Raja Arthur',
        text: '"Mereka mengira era para ksatria telah berakhir. Namun selama Meja Bundar masih berdiri dan Excalibur masih berpihak pada kebenaran, tidak ada monster maupun dewa kegelapan yang sanggup meruntuhkan tanah ini. Camelot akan berdiri abadi."',
        kenBurns: 'zoom_out',
      },
    ],
  },
  faction_greek: {
    title: 'Amarah dan Kemuliaan Olympus',
    subtitle: 'Ending Faksi • Kekaisaran Dua Belas Dewa',
    slides: [
      {
        id: 'greek_ending_1',
        captionTitle: 'I. Petir Zeus dan Trisula Samudra',
        speaker: 'Narator',
        text: 'Langit terbelah oleh kilatan petir Zeus, sementara gelombang pasang yang dibangkitkan Poseidon menghancurkan armada pertahanan terakhir musuh. Di bawah strategi dingin Athena dan kobaran amarah Ares, seluruh wilayah di peta takluk tanpa mampu membalas satu langkah pun.',
        kenBurns: 'zoom_in',
      },
      {
        id: 'greek_ending_2',
        captionTitle: 'II. Gerbang Tartarus Terbuka',
        speaker: 'Narator',
        text: 'Jiwa para penantang yang sombong diseret turun oleh Hades dan Cerberus menuju kedalaman Tartarus, sementara kuil-kuil marmer putih mulai berdiri megah di setiap wilayah taklukan. Asap kurban dan nyanyian pujian kembali mengalir ke puncak Gunung Olympus.',
        kenBurns: 'pan_left',
      },
      {
        id: 'greek_ending_3',
        captionTitle: 'III. Titah Raja Para Dewa',
        speaker: 'Zeus',
        text: '"Fana maupun monster asing—semuanya sama saja saat berani menantang langit. Benang takdir para Moirai telah ditenun ulang, dan mulai hari ini, setiap jengkal daratan serta lautan hanya bernapas atas izin Olympus."',
        kenBurns: 'zoom_out',
      },
    ],
  },
  faction_norse: {
    title: 'Takhta Odin di Atas Sembilan Alam',
    subtitle: 'Ending Faksi • Kejayaan Asgard & Valhalla',
    slides: [
      {
        id: 'norse_ending_1',
        captionTitle: 'I. Hantaman Mjölnir dan Lembing Gungnir',
        speaker: 'Narator',
        text: 'Guruh menggelegar saat Thor mengayunkan Mjölnir, meruntuhkan tembok benteng terakhir musuh menjadi serpihan batu. Di atas kuda berkaki delapan Sleipnir, Odin melemparkan tombak Gungnir yang tak pernah meleset, mengakhiri perlawanan seluruh faksi di hadapan pasukan Asgard.',
        kenBurns: 'zoom_in',
      },
      {
        id: 'norse_ending_2',
        captionTitle: 'II. Nyanyian Para Valkyrie',
        speaker: 'Narator',
        text: 'Jembatan pelangi Bifröst memancar turun menyentuh medan perang yang tertutup salju dan darah. Para Valkyrie menjemput jiwa para Einherjar yang gugur dengan gagah menuju Valhalla, sementara Fenrir dan Jörmungandr dipaksa kembali ke rantai mereka di bawah akar Yggdrasil.',
        kenBurns: 'pan_right',
      },
      {
        id: 'norse_ending_3',
        captionTitle: 'III. Kebijaksanaan Sang Bapa Segalanya',
        speaker: 'Odin',
        text: '"Ragnarök memang telah diramalkan, namun hari ini bukan hari kejatuhan kita. Huginn dan Muninn telah melaporkan kemenangan dari seluruh penjuru dunia—kini Sembilan Alam berdiri utuh di bawah genggaman Asgard."',
        kenBurns: 'zoom_out',
      },
    ],
  },
  faction_egypt: {
    title: 'Kejayaan Bahtra Matahari Ra',
    subtitle: 'Ending Faksi • Hukum Maat & Keabadian Duat',
    slides: [
      {
        id: 'egypt_ending_1',
        captionTitle: 'I. Api Sang Dewa Matahari',
        speaker: 'Narator',
        text: 'Di langit yang membara keemasan, perahu suci Ra melintas membakar habis bayang-bayang kekacauan yang menyerupai ular purba Apophis. Dipimpin sayap perang Horus dan pasukan penjaga gurun Khamiet, seluruh wilayah penantang jatuh bertekuk lutut di bawah terik surya.',
        kenBurns: 'zoom_in',
      },
      {
        id: 'egypt_ending_2',
        captionTitle: 'II. Timbangan Bulu Maat',
        speaker: 'Narator',
        text: 'Di aula bayangan Duat, Anubis menimbang jantung para penguasa yang kalah melawan bulu kebenaran Maat. Mereka yang dipenuhi keserakahan dan kekacauan dilahap Ammit hingga lenyap dari keabadian, sementara Osiris memulihkan kesuburan tanah-tanah yang telah dibersihkan.',
        kenBurns: 'pan_left',
      },
      {
        id: 'egypt_ending_3',
        captionTitle: 'III. Dinasti Abadi di Bawah Mata Horus',
        speaker: 'Ra / Horus',
        text: 'Piramida dan obelisk emas kini menjulang di seluruh penjuru peta. Tidak ada kegelapan yang sanggup menelan fajar, sebab selama Mata Horus masih terjaga, dunia ini akan abadi dalam tatanan suci Khamiet.',
        kenBurns: 'zoom_out',
      },
    ],
  },
  faction_maya: {
    title: 'Kebangkitan Dewa-Dewa Xibalba',
    subtitle: 'Ending Faksi • Ular Berbulu & Siklus Pengorbanan',
    slides: [
      {
        id: 'maya_ending_1',
        captionTitle: 'I. Sayap Kukulkan dan Teror Camazotz',
        speaker: 'Narator',
        text: 'Angin topan meluncur turun saat sang ular berbulu Kukulkan membelah langit gelap, sementara kawanan kelelawar maut pimpinan Camazotz menyapu bersih pasukan musuh di malam gerhana. Seluruh benteng di peta jatuh tepat saat hitungan kalender suci mencapai akhirnya.',
        kenBurns: 'zoom_in',
      },
      {
        id: 'maya_ending_2',
        captionTitle: 'II. Pesta Para Penguasa Dunia Bawah',
        speaker: 'Narator',
        text: 'Pintu menuju Xibalba terbuka lebar di bawah piramida-piramida batu yang ditumbuhi rimba. Ah Puch, sang dewa kematian, beserta para penguasa dunia bawah mengumpulkan darah para pecundang sebagai persembahan resmi untuk memutar ulang roda zaman.',
        kenBurns: 'pan_right',
      },
      {
        id: 'maya_ending_3',
        captionTitle: 'III. Fajar Siklus Matahari Baru',
        speaker: 'Penguasa Xibalba',
        text: 'Zaman lama telah berakhir dan dibayar lunas dengan darah para penantang. Di puncak tangga piramida yang basah, matahari siklus baru akhirnya terbit—tunduk sepenuhnya pada kehendak Xibalba yang abadi.',
        kenBurns: 'zoom_out',
      },
    ],
  },
  faction_japan: {
    title: 'Cahaya Abadi Amaterasu',
    subtitle: 'Ending Faksi • Kekaisaran Kami & Takamagahara',
    slides: [
      {
        id: 'japan_ending_1',
        captionTitle: 'I. Badai Kusanagi dan Cahaya Langit',
        speaker: 'Narator',
        text: 'Susanoo membelah barisan musuh dengan tebasan pedang legendaris Kusanagi-no-Tsurugi, sementara Tsukuyomi menenangkan malam yang dipenuhi roh liar dan Yokai. Di bawah panji Empire of Takamagahara, seluruh penjuru wilayah akhirnya dibersihkan dari kekacauan.',
        kenBurns: 'zoom_in',
      },
      {
        id: 'japan_ending_2',
        captionTitle: 'II. Berdirinya Kuil dan Gerbang Torii',
        speaker: 'Narator',
        text: 'Gerbang torii merah menjulang megah di setiap tanah dan pelabuhan yang ditaklukkan. Para Kami penjaga turun memulihkan keselarasan alam, sementara roh-roh jahat dan makhluk asing disegel jauh di kedalaman Yomi agar tak lagi mengotori dunia fana.',
        kenBurns: 'pan_left',
      },
      {
        id: 'japan_ending_3',
        captionTitle: 'III. Sinar Dataran Tinggi Langit',
        speaker: 'Amaterasu',
        text: 'Dari balik cermin suci Yata-no-Kagami, sinar emas Amaterasu menyapu seluruh benua tanpa menyisakan satu pun sudut gelap. Fajar telah tiba—dan seluruh dunia kini bernaung dalam kedamaian mutlak Takamagahara.',
        kenBurns: 'zoom_out',
      },
    ],
  },
  faction_china: {
    title: 'Titah Kaisar Giok & Naga Surgawi',
    subtitle: 'Ending Faksi • Mandat Langit Tianlong',
    slides: [
      {
        id: 'china_ending_1',
        captionTitle: 'I. Serbuan Istana Langit',
        speaker: 'Narator',
        text: 'Awan perang tersibak saat Sun Wukong menerjang barisan depan dengan tongkat Ruyi Jingu Bang, diikuti kilatan tombak api Nezha dan gelora banjir naga laut Ao Guang. Tidak ada satu pun benteng yang mampu menahan amarah pasukan surgawi Tianlong Dynasty.',
        kenBurns: 'zoom_in',
      },
      {
        id: 'china_ending_2',
        captionTitle: 'II. Empat Penjaga Penjuru Dunia',
        speaker: 'Narator',
        text: 'Naga Biru di timur, Macan Putih di barat, Burung Vermilion di selatan, dan Kura-kura Hitam di utara mengambil posisi di batas-batas wilayah baru. Di bawah panji Mandat Langit, kekacauan yang merusak keseimbangan Yin dan Yang dibersihkan hingga ke akarnya.',
        kenBurns: 'pan_right',
      },
      {
        id: 'china_ending_3',
        captionTitle: 'III. Dekrit Kaisar Giok',
        speaker: 'Kaisar Giok (Jade Emperor)',
        text: '"Langit dan bumi telah kembali pada porosnya. Seluruh kerajaan dan makhluk di bawah kolong langit kini bersatu dalam satu dinasti abadi—sebab tidak ada kekuatan mana pun yang sanggup menentang titah Tianlong."',
        kenBurns: 'zoom_out',
      },
    ],
  },
  faction_cosmic_gods: {
    title: 'The Null: Akhir dari Segalanya',
    subtitle: 'Ending Faksi • Outer Void Pantheon',
    slides: [
      {
        id: 'null_ending_1',
        captionTitle: 'I. Kehadiran yang Tak Bernama',
        speaker: 'Narator',
        text: 'Tidak ada pasukan yang berbaris, tidak ada terompet perang, dan tidak ada pertumpahan darah. Begitu The Null dan entitas Outer Void Pantheon melangkah masuk ke dalam peta, seluruh hukum kekuatan, elemen, dan sihir seketika kehilangan nilainya.',
        kenBurns: 'zoom_in',
      },
      {
        id: 'null_ending_2',
        captionTitle: 'II. Menghilangnya Wilayah demi Wilayah',
        speaker: 'Narator',
        text: 'Kota-kota, samudra, dewa-dewa, dan monster-monster terkuat tidak dihancurkan—melainkan dihapus seperti tinta yang disapu bersih dari kertas kosong. Tidak ada lagi waktu yang berdetak, tidak ada lagi warna, dan tidak ada lagi ingatan bahwa Vilia pernah ada.',
        kenBurns: 'pan_left',
      },
      {
        id: 'null_ending_3',
        captionTitle: 'III. Nol Absolut',
        speaker: '..',
        text: '...Di luar segala angka, di luar segala cerita, dan di luar setiap dewa yang pernah disembah—hanya kehampaan murni yang tersisa. Semua kembali menjadi The Null.',
        kenBurns: 'zoom_out',
      },
    ],
  },
  faction_disturbing: {
    title: 'Pesta Parasit dan Horor Biologis',
    subtitle: 'Ending Faksi • Evolusi Teror Tanpa Batas',
    slides: [
      {
        id: 'terrifying_ending_1',
        captionTitle: 'I. Wabah Crawling Symbiote',
        speaker: 'Narator',
        text: 'Dari hutan gelap hingga ruang takhta para raja, sulur daging merah menyala milik Crawling Symbiote merayap menelan batu dan baja. Setiap prajurit yang gugur tidak dibiarkan mati tenang—tubuh mereka langsung melebur, membelah diri, dan melahirkan kawanan parasit baru di tengah medan perang.',
        kenBurns: 'zoom_in',
      },
      {
        id: 'terrifying_ending_2',
        captionTitle: 'II. Ekosistem Mimpi Buruk',
        speaker: 'Narator',
        text: 'Langit tertutup kabut spora kehijauan yang berpendar dingin. Makhluk-makhluk mengerikan tanpa mata, predator bermulut banyak, dan sarang daging berdenyut kini menggantikan seluruh kota besar. Tidak ada lagi raja yang memerintah—hanya insting lapar yang terus berburu di balik bayangan.',
        kenBurns: 'pan_right',
      },
      {
        id: 'terrifying_ending_3',
        captionTitle: 'III. Puncak Rantai Makanan',
        speaker: 'Terrifying Creature',
        text: 'Peradaban hanyalah sarang hangat yang terlalu lama menunggu untuk dimangsa. Di dunia yang baru ini, tidak ada diplomasi, tidak ada doa, dan tidak ada tempat bersembunyi—hanya daging, parasit, dan teror yang terus berevolusi selamanya.',
        kenBurns: 'zoom_out',
      },
    ],
  },
  faction_nusantara: {
    title: 'Sumpah Laut Selatan & Pusaka Nusantara',
    subtitle: 'Ending Faksi • Kejayaan Samudraloka',
    slides: [
      {
        id: 'nusantara_ending_1',
        captionTitle: 'I. Gelombang Hijau Nyi Roro Kidul',
        speaker: 'Narator',
        text: 'Ombak hijau raksasa bangkit dari timur saat Nyi Roro Kidul mengerahkan pasukan samudra menyapu bersih armada perang lawan. Di daratan, kepakan sayap emas Garuda dan tarian sakral Barong mematahkan kutukan kegelapan, membuat seluruh wilayah musuh takluk di hadapan Kingdom of Samudraloka.',
        kenBurns: 'zoom_in',
      },
      {
        id: 'nusantara_ending_2',
        captionTitle: 'II. Berdirinya Sumpah Penyatuan',
        speaker: 'Narator',
        text: 'Diiringi gaung gamelan perang dan kilatan pusaka keris bertuah, para pendekar dan roh leluhur menegakkan kembali keseimbangan darat serta lautan. Seluruh pulau dan kerajaan besar yang dulu terpecah kini terikat dalam satu sumpah persatuan yang tak tergoyahkan.',
        kenBurns: 'pan_left',
      },
      {
        id: 'nusantara_ending_3',
        captionTitle: 'III. Kedaulatan Samudraloka',
        speaker: 'Penguasa Samudraloka',
        text: '"Lautan bukan pemisah, melainkan mahkota kita. Dari ujung timur hingga pesisir barat, selama pusaka leluhur masih terjaga dan ombak samudra masih berdebur, tak satu pun kekuatan asing mampu menundukkan Nusantara."',
        kenBurns: 'zoom_out',
      },
    ],
  },
  faction_legion_knights: {
    title: 'Sumpah Baja Kerajaan Bersekutu',
    subtitle: 'Ending Faksi • Oath of the Allied Realms',
    slides: [
      {
        id: 'legion_knights_ending_1',
        captionTitle: 'I. Tembok Perisai yang Tak Pernah Retak',
        speaker: 'Narator',
        text: 'Badai sihir, monster kosmik, hingga serangan terkuat para dewa menghantam barisan depan tanpa henti—namun tembok baja Legion of Knights tidak bergeming sedikit pun. Cathedral Templar mengunci setiap celah medan perang, Sir Magnus menghantam mundur formasi lawan hingga porak-poranda, sementara kereta perang Royal War-Chariot Lancer merobek pertahanan musuh lewat formasi Spatial Link yang tak terbendung.',
        kenBurns: 'zoom_in',
      },
      {
        id: 'legion_knights_ending_2',
        captionTitle: 'II. Api Pengorbanan di Garis Depan',
        speaker: 'Narator',
        text: 'Di saat pertahanan terakhir musuh nyaris membalikkan keadaan, Sir Aldric Ironcrown melangkah sendirian ke jantung barisan lawan dengan zirah yang nyaris hancur. Lewat Pengorbanan Terakhir, ia mengubah luka dan sisa hidupnya menjadi ledakan api suci yang menghanguskan satu garis depan musuh sekaligus—gugur sebagai martir agar panji aliansi dapat berdiri tegak di atas benteng terakhir.',
        kenBurns: 'pan_right',
      },
      {
        id: 'legion_knights_ending_3',
        captionTitle: 'III. Dekrit Sang High Marshal',
        speaker: 'High Marshal Baldwin Greystone',
        text: '"Kami tidak butuh tipu daya sihir terlarang maupun belas kasihan para dewa. Dengan perisai yang saling mengunci dan darah para ksatria yang gugur dengan terhormat, seluruh wilayah ini kini terlindungi di bawah satu sumpah baja yang tak akan pernah tumbang."',
        kenBurns: 'zoom_out',
      },
    ],
  },
  faction_rondina: {
    title: 'Zaman Besi, Jelaga, dan Jarum Jam',
    subtitle: 'Ending Faksi • Iron & Soot Chronicles',
    slides: [
      {
        id: 'rondina_ending_1',
        captionTitle: 'I. Ketika Waktu Berbalik Melawan Musuh',
        speaker: 'Narator',
        text: 'Di tengah kepulan asap batu bara dan deru mesin uap, jarum jam raksasa di langit tiba-tiba berputar mundur. Dimitri Shostakovich memicu Chronobreak—menghapus seluruh kemenangan dan formasi faksi lawan kembali ke titik nol, sementara pasukan Rondina melangkah kebal menembus Temporal Stasis, menyerap gema kekuatan musuh yang membeku dalam waktu.',
        kenBurns: 'zoom_in',
      },
      {
        id: 'rondina_ending_2',
        captionTitle: 'II. Pembersihan dan Transmutasi Kota Baja',
        speaker: 'Narator',
        text: 'Sisa-sisa pertahanan yang masih berdiri disapu bersih tanpa jejak oleh rantai emas Helena Finch, The Demi-God of Chaos bersama para bayangan Syndicate. Di bawah deru Clockwork Overdrive, para Alchemist menjalankan Alchemical Transmute—melebur baja, benteng, dan kejayaan kerajaan lama menjadi energi murni bagi jutaan Automaton yang kini berbaris rapi menguasai setiap sudut peta.',
        kenBurns: 'pan_left',
      },
      {
        id: 'rondina_ending_3',
        captionTitle: 'III. Monolog Penguasa Jelaga',
        speaker: 'Lord Archibald Vance',
        text: '"Dewa, sihir kuno, dan mitologi hanyalah dongeng usang bagi mereka yang takut pada kemajuan. Di bawah asap cerobong, gigi roda, dan kendali mutlak atas waktu, seluruh dunia ini kini berdetak mengikuti satu irama: kehendak Rondina."',
        kenBurns: 'zoom_out',
      },
    ],
  },
};

function sanitizeFactionEndings(
  raw: unknown
): Record<string, ConquestFactionEnding> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 48);
  const out: Record<string, ConquestFactionEnding> = {};

  for (const [rawKey, rawEnding] of entries) {
    const key = rawKey.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!key || !rawEnding || typeof rawEnding !== 'object') continue;
    const obj = rawEnding as Record<string, unknown>;
    const rawSlides = Array.isArray(obj.slides) ? obj.slides.slice(0, 10) : [];
    const slides: ConquestEndingSlide[] = [];
    for (let i = 0; i < rawSlides.length; i++) {
      const s = rawSlides[i] as Record<string, unknown> | null;
      if (!s || typeof s !== 'object') continue;
      const text =
        typeof s.text === 'string' && s.text.trim()
          ? s.text.trim().slice(0, 1000)
          : '';
      if (!text) continue;
      const kb = VALID_ENDING_KEN_BURNS.includes(s.kenBurns as ConquestEndingKenBurns)
        ? (s.kenBurns as ConquestEndingKenBurns)
        : 'zoom_in';
      const artUrl = isSafeMediaUrl(s.artUrl);
      const voiceUrl = isSafeMediaUrl(s.voiceUrl);
      const captionTitle =
        typeof s.captionTitle === 'string' && s.captionTitle.trim()
          ? s.captionTitle.trim().slice(0, 100)
          : undefined;
      const speaker =
        typeof s.speaker === 'string' && s.speaker.trim()
          ? s.speaker.trim().slice(0, 80)
          : undefined;
      slides.push({
        id:
          typeof s.id === 'string' && s.id.trim()
            ? s.id.trim().slice(0, 64)
            : `slide_${i + 1}`,
        ...(artUrl ? { artUrl } : {}),
        ...(captionTitle ? { captionTitle } : {}),
        ...(speaker ? { speaker } : {}),
        text,
        ...(voiceUrl ? { voiceUrl } : {}),
        kenBurns: kb,
      });
    }
    if (slides.length === 0) continue;
    const bgmUrl = isSafeMediaUrl(obj.bgmUrl);
    const bgmVolume = clampVolume(
      obj.bgmVolume,
      DEFAULT_CONQUEST_ENDING_BGM_VOLUME
    );
    const voiceVolume = clampVolume(
      obj.voiceVolume,
      DEFAULT_CONQUEST_ENDING_VOICE_VOLUME
    );
    const subtitle =
      typeof obj.subtitle === 'string' && obj.subtitle.trim()
        ? obj.subtitle.trim().slice(0, 140)
        : undefined;
    out[key] = {
      factionId: key,
      title:
        typeof obj.title === 'string' && obj.title.trim()
          ? obj.title.trim().slice(0, 120)
          : 'Takhta Penguasa Wilayah',
      ...(subtitle ? { subtitle } : {}),
      ...(bgmUrl ? { bgmUrl } : {}),
      bgmVolume,
      voiceVolume,
      slides,
    };
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

export function buildDefaultConquestEnding(
  faction?: FactionDefinition | null,
  winnerName?: string
): ConquestFactionEnding {
  const factionName = faction?.authorName || 'Penguasa Wilayah';
  const universe = faction?.universeTitle || 'Benua Vilia';
  const leaderName = faction?.leader?.name || winnerName || factionName;
  const leaderTitle = faction?.leader?.skillName || 'Penguasa Tertinggi';
  const art1 = faction?.bannerImageUrl || faction?.leader?.artImageUrl;
  const art2 = faction?.leader?.artImageUrl || faction?.bannerImageUrl;
  const factionEnding = faction?.id
    ? DEFAULT_FACTION_ENDINGS[faction.id]
    : undefined;

  if (factionEnding) {
    return {
      factionId: faction?.id || 'default',
      title: factionEnding.title,
      subtitle: factionEnding.subtitle,
      ...(faction?.bgmUrl ? { bgmUrl: faction.bgmUrl } : {}),
      slides: factionEnding.slides.map((slide, index) => {
        const artUrl = slide.artUrl || (index === 0 ? art1 : art2);
        return {
          ...slide,
          ...(artUrl ? { artUrl } : {}),
        };
      }),
    };
  }

  return {
    factionId: faction?.id || 'default',
    title: `Kejayaan ${factionName}`,
    subtitle: `Ending Faksi • ${universe}`,
    ...(faction?.bgmUrl ? { bgmUrl: faction.bgmUrl } : {}),
    slides: [
      {
        id: 'default_slide_1',
        ...(art1 ? { artUrl: art1 } : {}),
        captionTitle: 'I. Runtuhnya Para Pesaing',
        speaker: 'Narator',
        text: `Asap peperangan perlahan mereda di seluruh penjuru peta. Di bawah panji ${factionName}, setiap benteng dan wilayah strategis akhirnya tunduk pada kehendak ${winnerName || leaderName}.`,
        kenBurns: 'zoom_in',
      },
      {
        id: 'default_slide_2',
        ...(art2 ? { artUrl: art2 } : {}),
        captionTitle: `II. Era Baru ${factionName}`,
        speaker: leaderName,
        text:
          faction?.description?.trim() ||
          `Sebagai ${leaderTitle}, era baru kini dimulai di bawah naungan ${universe}. Sejarah akan selalu mengingat siapa yang berdiri paling akhir di medan Perang Lord.`,
        kenBurns: 'pan_right',
      },
    ],
  };
}

function sanitizeCustomConquestMap(raw: unknown): CustomConquestMap | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const ids = new Set<string>();
  const territories: CustomConquestTerritory[] = [];

  if (Array.isArray(obj.territories)) {
    for (const [index, rawTerritory] of obj.territories
      .slice(0, CUSTOM_CONQUEST_MAP_MAX_TERRITORIES)
      .entries()) {
      if (!rawTerritory || typeof rawTerritory !== 'object') continue;
      const item = rawTerritory as Record<string, unknown>;
      const kind =
        item.kind === 'capital' || item.kind === 'neutral' || item.kind === 'auto'
          ? item.kind
          : 'auto';
      const factionId =
        kind === 'capital' &&
        typeof item.factionId === 'string' &&
        /^[a-zA-Z0-9_-]{1,64}$/.test(item.factionId)
          ? item.factionId
          : undefined;
      const rawId =
        typeof item.id === 'string'
          ? item.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
          : '';
      let id = rawId || `custom_territory_${index + 1}`;
      let suffix = 1;
      while (ids.has(id)) {
        id = `${rawId || `custom_territory_${index + 1}`}_${suffix++}`.slice(0, 48);
      }
      ids.add(id);

      const arena = VALID_TERRITORY_ARENAS.includes(
        item.arena as (typeof VALID_TERRITORY_ARENAS)[number]
      )
        ? (item.arena as CustomConquestTerritory['arena'])
        : 'neutral';
      const passive = VALID_TERRITORY_PASSIVES.includes(
        item.passive as TerritoryPassiveType
      )
        ? (item.passive as TerritoryPassiveType)
        : 'armor_first';
      const bgmUrl =
        typeof item.bgmUrl === 'string' &&
        isSafeUploadPath(item.bgmUrl, 'audio')
          ? item.bgmUrl
          : undefined;

      territories.push({
        id,
        kind,
        ...(factionId ? { factionId } : {}),
        name:
          typeof item.name === 'string' && item.name.trim()
            ? item.name.trim().slice(0, 48)
            : `Wilayah ${index + 1}`,
        regionLabel:
          typeof item.regionLabel === 'string' && item.regionLabel.trim()
            ? item.regionLabel.trim().slice(0, 32)
            : `Region ${index + 1}`,
        x: clampNum(item.x, 4, 96, 50),
        y: clampNum(item.y, 5, 95, 50),
        arena,
        passive,
        passiveLabel:
          typeof item.passiveLabel === 'string' && item.passiveLabel.trim()
            ? item.passiveLabel.trim().slice(0, 60)
            : 'Pasif Wilayah',
        passiveDesc:
          typeof item.passiveDesc === 'string' && item.passiveDesc.trim()
            ? item.passiveDesc.trim().slice(0, 200)
            : 'Efek pasif wilayah.',
        colorHint:
          typeof item.colorHint === 'string' && /^#[0-9a-fA-F]{6}$/.test(item.colorHint)
            ? item.colorHint
            : '#D4A351',
        ...(bgmUrl ? { bgmUrl } : {}),
      });
    }
  }

  const backgroundImageUrl =
    typeof obj.backgroundImageUrl === 'string' &&
    isSafeUploadPath(obj.backgroundImageUrl, 'maps')
      ? obj.backgroundImageUrl
      : '';

  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : false,
    backgroundImageUrl,
    showTerritoryLabels:
      typeof obj.showTerritoryLabels === 'boolean'
        ? obj.showTerritoryLabels
        : false,
    territories,
  };
}

export const BOSS_ATTACK_ABILITY_LABELS: Record<BossAttackAbility, string> = {
  damage_strongest: 'Hantam Unit Terkuat (+Sisip NPC jika kosong)',
  infiltrate_npc: 'Sisipkan Unit Pengganggu NPC ke Baris Depan',
  corrosion_front: 'Sebar Korosi di Baris Depan (-1/giliran)',
  drain_all: 'Gelombang Serangan ke Semua Lord (-1 Terkuat)',
};

export const CUSTOM_EVENT_EFFECT_LABELS: Record<CustomEventEffectKind, string> = {
  none: 'Netral (Tanpa Efek Cuaca/Boss)',
  weather_front_frost: 'Cuaca Frost (-2) di Baris Depan',
  weather_back_storm: 'Cuaca Badai Petir (2 giliran) di Baris Belakang',
  weather_front_rally: 'Cuaca Rally (+2) di Baris Depan',
  weather_front_corrosion: 'Cuaca Korosi (-1/giliran) di Baris Depan',
  weather_back_eclipse: 'Cuaca Gerhana (+2 Bayangan/Hampa/Darah/Psikis)',
  weather_front_bloodmoon: 'Cuaca Bloodmoon (Overload >14) di Baris Depan',
  boss_raid: 'Panggil Boss Serbuan di Tengah Arena',
  global_buff: 'Berkah Global (Unit Pertama Semua Lord +N Poin)',
  global_damage: 'Kutukan Global (Unit Pertama Semua Lord -N Poin)',
  extra_draw_all: 'Pasokan Acak (Semua Lord Tarik +N Kartu)',
  spawn_npc_all: 'Invasi NPC (Sisip 1 NPC ke Baris Depan Semua Lord)',
};

const BUILTIN_EVENT_EFFECT_MAP: Record<EnvironmentEventType, CustomEventEffectKind> = {
  clear_skies: 'none',
  blizzard: 'weather_front_frost',
  tempest: 'weather_back_storm',
  rally_season: 'weather_front_rally',
  plague_mist: 'weather_front_corrosion',
  grand_eclipse: 'weather_back_eclipse',
  goblin_raid: 'boss_raid',
};

const VALID_BOSS_ABILITIES: BossAttackAbility[] = [
  'damage_strongest',
  'infiltrate_npc',
  'corrosion_front',
  'drain_all',
];

const VALID_EVENT_EFFECTS: CustomEventEffectKind[] = [
  'none',
  'weather_front_frost',
  'weather_back_storm',
  'weather_front_rally',
  'weather_front_corrosion',
  'weather_back_eclipse',
  'weather_front_bloodmoon',
  'boss_raid',
  'global_buff',
  'global_damage',
  'extra_draw_all',
  'spawn_npc_all',
];

function sanitizeReward(
  raw: unknown,
  fallback: { title: string; summary: string; stats: TechStatDelta }
): { title: string; summary: string; stats: TechStatDelta } {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const st = obj.stats && typeof obj.stats === 'object' ? (obj.stats as Record<string, unknown>) : {};
  const stats: TechStatDelta = {};
  if (typeof st.flatRoundBonus === 'number' && st.flatRoundBonus !== 0) stats.flatRoundBonus = clampNum(st.flatRoundBonus, -5, 10, 0);
  if (typeof st.firstUnitPower === 'number' && st.firstUnitPower !== 0) stats.firstUnitPower = clampNum(st.firstUnitPower, -5, 10, 0);
  if (typeof st.firstFrontPower === 'number' && st.firstFrontPower !== 0) stats.firstFrontPower = clampNum(st.firstFrontPower, -5, 10, 0);
  if (typeof st.firstBackPower === 'number' && st.firstBackPower !== 0) stats.firstBackPower = clampNum(st.firstBackPower, -5, 10, 0);
  if (typeof st.firstUnitArmor === 'number' && st.firstUnitArmor !== 0) stats.firstUnitArmor = clampNum(st.firstUnitArmor, 0, 10, 0);
  if (typeof st.goblinBonusDmg === 'number' && st.goblinBonusDmg !== 0) stats.goblinBonusDmg = clampNum(st.goblinBonusDmg, 0, 10, 0);
  if (typeof st.linkExtra === 'number' && st.linkExtra !== 0) stats.linkExtra = clampNum(st.linkExtra, 0, 5, 0);
  if (typeof st.extraRoundDraw === 'number' && st.extraRoundDraw !== 0) stats.extraRoundDraw = clampNum(st.extraRoundDraw, 0, 3, 0);
  if (typeof st.defenderExtra === 'number' && st.defenderExtra !== 0) stats.defenderExtra = clampNum(st.defenderExtra, 0, 5, 0);
  if (typeof st.bonusTechPoints === 'number' && st.bonusTechPoints !== 0) stats.bonusTechPoints = clampNum(st.bonusTechPoints, 0, 3, 0);
  if (st.firstUnitShield) stats.firstUnitShield = true;
  if (st.firstBackOverloadImmune) stats.firstBackOverloadImmune = true;
  if (st.weatherImmunity) stats.weatherImmunity = true;

  return {
    title:
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim().slice(0, 60)
        : fallback.title,
    summary:
      typeof obj.summary === 'string' && obj.summary.trim()
        ? obj.summary.trim().slice(0, 120)
        : fallback.summary,
    stats: Object.keys(stats).length > 0 ? stats : { ...fallback.stats },
  };
}

export function sanitizeConquestSettings(raw: unknown): ConquestSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawEvents = Array.isArray(obj.enabledEvents)
    ? obj.enabledEvents.filter((e): e is EnvironmentEventType =>
        ALL_ENVIRONMENT_EVENTS.includes(e as EnvironmentEventType)
      )
    : [];
  const enabledEvents =
    rawEvents.length > 0 ? Array.from(new Set(rawEvents)) : [...ALL_ENVIRONMENT_EVENTS];

  const rawTechs = Array.isArray(obj.enabledTechs)
    ? obj.enabledTechs.filter((t): t is TechCardId =>
        ALL_TECH_IDS.includes(t as TechCardId)
      )
    : [];
  const enabledTechs =
    rawTechs.length > 0 ? Array.from(new Set(rawTechs)) : [...ALL_TECH_IDS];

  const rawLayouts = Array.isArray(obj.enabledLayouts)
    ? obj.enabledLayouts.filter((l): l is ConquestLayoutMode =>
        ALL_CONQUEST_LAYOUTS.includes(l as ConquestLayoutMode)
      )
    : [];
  const enabledLayouts =
    rawLayouts.length > 0 ? Array.from(new Set(rawLayouts)) : [...ALL_CONQUEST_LAYOUTS];

  const defaultLayout = enabledLayouts.includes(obj.defaultLayout as ConquestLayoutMode)
    ? (obj.defaultLayout as ConquestLayoutMode)
    : enabledLayouts[0];

  const goblinBaseHp = clampNum(obj.goblinBaseHp, 4, 40, DEFAULT_CONQUEST_SETTINGS.goblinBaseHp);
  const goblinThreatBase = clampNum(
    obj.goblinThreatBase,
    6,
    40,
    DEFAULT_CONQUEST_SETTINGS.goblinThreatBase
  );
  const goblinRaidDamage = clampNum(
    obj.goblinRaidDamage,
    1,
    8,
    DEFAULT_CONQUEST_SETTINGS.goblinRaidDamage
  );

  const sanitizeNpcList = (rawList: unknown): CardDefinition[] => {
    if (!Array.isArray(rawList) || rawList.length === 0) {
      return DEFAULT_CUSTOM_NPCS.map((c) => ({ ...c, tags: [...(c.tags ?? [])] }));
    }
    const out: CardDefinition[] = [];
    for (let i = 0; i < rawList.length; i++) {
      const item = rawList[i] as Record<string, unknown> | null;
      if (!item || typeof item !== 'object') continue;
      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim().slice(0, 48)
          : `npc_custom_${i + 1}`;
      const el = ALL_AUDIO_ELEMENT_IDS.includes(item.element as ElementType)
        ? (item.element as ElementType)
        : 'venom';
      out.push({
        id,
        name:
          typeof item.name === 'string' && item.name.trim()
            ? item.name.trim().slice(0, 48)
            : `NPC ${i + 1}`,
        type: 'unit',
        row: item.row === 'back' || item.row === 'any' ? item.row : 'front',
        power: clampNum(item.power, -5, 15, -1),
        element: el,
        effect: 'none',
        effectValue: 0,
        rarity:
          item.rarity === 'rare' ||
          item.rarity === 'epic' ||
          item.rarity === 'legendary' ||
          item.rarity === 'mythic'
            ? item.rarity
            : 'common',
        armor: clampNum(item.armor, 0, 10, 0),
        shield: Boolean(item.shield),
        overloadImmune: Boolean(item.overloadImmune),
        tags: Array.isArray(item.tags)
          ? item.tags.filter((t): t is string => typeof t === 'string').slice(0, 5)
          : ['NPC'],
        artImageUrl: typeof item.artImageUrl === 'string' ? item.artImageUrl.trim() : '',
        borderImageUrl: typeof item.borderImageUrl === 'string' ? item.borderImageUrl.trim() : '',
        playSfxUrl: typeof item.playSfxUrl === 'string' ? item.playSfxUrl.trim() : undefined,
        description:
          typeof item.description === 'string'
            ? item.description.trim().slice(0, 180)
            : 'Unit NPC liar dari event arena.',
      });
    }
    return out.length > 0
      ? out
      : DEFAULT_CUSTOM_NPCS.map((c) => ({ ...c, tags: [...(c.tags ?? [])] }));
  };

  const customNpcs = sanitizeNpcList(obj.customNpcs);

  const sanitizeBossList = (rawList: unknown): BossDefinition[] => {
    if (!Array.isArray(rawList) || rawList.length === 0) {
      return DEFAULT_CUSTOM_BOSSES.map((b, idx) =>
        idx === 0
          ? {
              ...b,
              baseHp: goblinBaseHp,
              threatBase: goblinThreatBase,
              raidDamage: goblinRaidDamage,
            }
          : { ...b }
      );
    }
    const out: BossDefinition[] = [];
    for (let i = 0; i < rawList.length; i++) {
      const b = rawList[i] as Record<string, unknown> | null;
      if (!b || typeof b !== 'object') continue;
      const el = ALL_AUDIO_ELEMENT_IDS.includes(b.element as ElementType)
        ? (b.element as ElementType)
        : 'venom';
      const ability = VALID_BOSS_ABILITIES.includes(b.attackAbility as BossAttackAbility)
        ? (b.attackAbility as BossAttackAbility)
        : 'damage_strongest';
      out.push({
        id:
          typeof b.id === 'string' && b.id.trim()
            ? b.id.trim().slice(0, 48)
            : `boss_custom_${i + 1}`,
        name:
          typeof b.name === 'string' && b.name.trim()
            ? b.name.trim().slice(0, 48)
            : `Boss ${i + 1}`,
        title:
          typeof b.title === 'string' && b.title.trim()
            ? b.title.trim().slice(0, 48)
            : 'Musuh Bersama',
        element: el,
        artImageUrl: typeof b.artImageUrl === 'string' ? b.artImageUrl.trim() : undefined,
        sfxUrl: typeof b.sfxUrl === 'string' ? b.sfxUrl.trim() : undefined,
        baseHp: clampNum(b.baseHp, 4, 40, goblinBaseHp),
        threatBase: clampNum(b.threatBase, 4, 40, goblinThreatBase),
        threatPerCycle: clampNum(b.threatPerCycle, 0, 6, 2),
        raidDamage: clampNum(b.raidDamage, 1, 8, goblinRaidDamage),
        attackAbility: ability,
        spoilsBuff: clampNum(b.spoilsBuff, 1, 10, 3),
        spawnNpcId:
          typeof b.spawnNpcId === 'string' && b.spawnNpcId.trim()
            ? b.spawnNpcId.trim()
            : customNpcs[0]?.id,
        description:
          typeof b.description === 'string'
            ? b.description.trim().slice(0, 200)
            : 'Boss acak yang menyerang para Lord tiap putaran penuh.',
        enabled: typeof b.enabled === 'boolean' ? b.enabled : true,
      });
    }
    return out.length > 0 ? out : DEFAULT_CUSTOM_BOSSES.map((b) => ({ ...b }));
  };

  const customBosses = sanitizeBossList(obj.customBosses);

  const sanitizeEventList = (rawList: unknown): CustomEventDefinition[] => {
    if (!Array.isArray(rawList) || rawList.length === 0) {
      return DEFAULT_CUSTOM_EVENTS.map((ev) => ({
        ...ev,
        enabled: enabledEvents.includes(ev.id as EnvironmentEventType),
        baseReward: { ...ev.baseReward, stats: { ...ev.baseReward.stats } },
        enhancedReward: { ...ev.enhancedReward, stats: { ...ev.enhancedReward.stats } },
      }));
    }
    const out: CustomEventDefinition[] = [];
    for (let i = 0; i < rawList.length; i++) {
      const ev = rawList[i] as Record<string, unknown> | null;
      if (!ev || typeof ev !== 'object') continue;
      const id =
        typeof ev.id === 'string' && ev.id.trim()
          ? ev.id.trim().slice(0, 48)
          : `evt_custom_${i + 1}`;
      const defMatch = DEFAULT_CUSTOM_EVENTS.find((d) => d.id === id);
      const kind = VALID_EVENT_EFFECTS.includes(ev.effectKind as CustomEventEffectKind)
        ? (ev.effectKind as CustomEventEffectKind)
        : defMatch?.effectKind ?? 'none';
      out.push({
        id,
        name:
          typeof ev.name === 'string' && ev.name.trim()
            ? ev.name.trim().slice(0, 60)
            : defMatch?.name ?? `Event ${i + 1}`,
        description:
          typeof ev.description === 'string' && ev.description.trim()
            ? ev.description.trim().slice(0, 220)
            : defMatch?.description ?? 'Event acak baru.',
        enabled: typeof ev.enabled === 'boolean' ? ev.enabled : true,
        weight: clampNum(ev.weight, 1, 10, 1),
        effectKind: kind,
        effectValue: clampNum(ev.effectValue, 1, 10, defMatch?.effectValue ?? 2),
        bossId: typeof ev.bossId === 'string' && ev.bossId.trim() ? ev.bossId.trim() : undefined,
        npcId: typeof ev.npcId === 'string' && ev.npcId.trim() ? ev.npcId.trim() : undefined,
        sfxUrl: typeof ev.sfxUrl === 'string' && ev.sfxUrl.trim() ? ev.sfxUrl.trim() : undefined,
        baseReward: sanitizeReward(
          ev.baseReward,
          defMatch?.baseReward ?? EVENT_TECH_STAT_REWARDS.clear_skies.base
        ),
        enhancedReward: sanitizeReward(
          ev.enhancedReward,
          defMatch?.enhancedReward ?? EVENT_TECH_STAT_REWARDS.clear_skies.enhanced
        ),
      });
    }
    return out.length > 0 ? out : DEFAULT_CUSTOM_EVENTS;
  };

  const customEvents = sanitizeEventList(obj.customEvents);
  const customMap = sanitizeCustomConquestMap(obj.customMap);
  const factionEndings = sanitizeFactionEndings(obj.factionEndings);

  return {
    defaultMaxRounds: clampNum(obj.defaultMaxRounds, 5, 10, DEFAULT_CONQUEST_SETTINGS.defaultMaxRounds),
    neutralTerritoriesCount: clampNum(
      obj.neutralTerritoriesCount,
      2,
      6,
      DEFAULT_CONQUEST_SETTINGS.neutralTerritoriesCount
    ),
    voteSeconds: clampNum(obj.voteSeconds, 10, 45, DEFAULT_CONQUEST_SETTINGS.voteSeconds),
    techDraftSeconds: clampNum(
      obj.techDraftSeconds,
      10,
      30,
      DEFAULT_CONQUEST_SETTINGS.techDraftSeconds
    ),
    defenderBonus: clampNum(obj.defenderBonus, 0, 5, DEFAULT_CONQUEST_SETTINGS.defenderBonus),
    goblinEnabled:
      typeof obj.goblinEnabled === 'boolean'
        ? obj.goblinEnabled
        : DEFAULT_CONQUEST_SETTINGS.goblinEnabled,
    goblinBaseHp,
    goblinThreatBase,
    goblinRaidDamage,
    techTreeEnabled:
      typeof obj.techTreeEnabled === 'boolean'
        ? obj.techTreeEnabled
        : DEFAULT_CONQUEST_SETTINGS.techTreeEnabled,
    enabledEvents,
    enabledTechs,
    enabledLayouts,
    defaultLayout,
    customBosses,
    customNpcs,
    customEvents,
    ...(customMap ? { customMap } : {}),
    ...(factionEndings ? { factionEndings } : {}),
  };
}

export interface TerritoryTemplate {
  id: string;
  name: string;
  regionLabel: string;
  arena: ArenaId;
  passive: TerritoryPassiveType;
  passiveLabel: string;
  passiveDesc: string;
  colorHint: string;
}

export const CONQUEST_TERRITORY_TEMPLATES: TerritoryTemplate[] = [
  {
    id: 'ter_citadel',
    name: 'Benteng Besi Timur',
    regionLabel: 'Timur',
    arena: 'front_boost',
    passive: 'armor_first',
    passiveLabel: '+1 Armor Awal',
    passiveDesc: 'Unit pertama Anda tiap ronde mendapat +1 Armor.',
    colorHint: '#94A3B8',
  },
  {
    id: 'ter_library',
    name: 'Perpustakaan Abadi',
    regionLabel: 'Utara',
    arena: 'neutral',
    passive: 'extra_draw',
    passiveLabel: '+1 Kartu/Ronde',
    passiveDesc: 'Tarik +1 kartu ekstra di awal fase pertempuran.',
    colorHint: '#D4A351',
  },
  {
    id: 'ter_spire',
    name: 'Menara Badai Barat',
    regionLabel: 'Barat',
    arena: 'back_boost',
    passive: 'link_boost',
    passiveLabel: '+1 Rantai',
    passiveDesc: 'Unit yang memiliki Rantai/Reaksi mendapat +1 poin ekstra.',
    colorHint: '#38BDF8',
  },
  {
    id: 'ter_mine',
    name: 'Tambang Aether',
    regionLabel: 'Selatan',
    arena: 'underdog',
    passive: 'starting_bonus',
    passiveLabel: '+2 Skor Wilayah',
    passiveDesc: 'Menambah +2 poin dasar ke total wilayah Anda saat pertempuran.',
    colorHint: '#FDE68A',
  },
  {
    id: 'ter_cathedral',
    name: 'Katedral Kabut',
    regionLabel: 'Tengah',
    arena: 'neutral',
    passive: 'weather_shield',
    passiveLabel: 'Kebal Cuaca',
    passiveDesc: 'Baris Anda kebal terhadap cuaca negatif di awal ronde.',
    colorHint: '#A78BFA',
  },
  {
    id: 'ter_harbor',
    name: 'Pelabuhan Bayangan',
    regionLabel: 'Tenggara',
    arena: 'front_boost',
    passive: 'spy_bounty',
    passiveLabel: '+2 Unit Taktis',
    passiveDesc: 'Unit dengan Order/Deathwish/Spy pertama mendapat +2.',
    colorHint: '#E06D6B',
  },
  {
    id: 'ter_grove',
    name: 'Hutan Akar Purba',
    regionLabel: 'Barat Daya',
    arena: 'underdog',
    passive: 'armor_first',
    passiveLabel: '+1 Armor Alam',
    passiveDesc: 'Unit pertama Anda tiap ronde mendapat +1 Armor.',
    colorHint: '#22C55E',
  },
  {
    id: 'ter_foundry',
    name: 'Pabrik Waktu',
    regionLabel: 'Barat Laut',
    arena: 'back_boost',
    passive: 'extra_draw',
    passiveLabel: '+1 Kartu Taktik',
    passiveDesc: 'Tarik +1 kartu ekstra di awal fase pertempuran.',
    colorHint: '#FB923C',
  },
  {
    id: 'ter_crimson',
    name: 'Altar Bulan Merah',
    regionLabel: 'Timur Laut',
    arena: 'front_boost',
    passive: 'starting_bonus',
    passiveLabel: '+2 Skor Altar',
    passiveDesc: 'Menambah +2 poin wilayah di akhir perhitungan ronde.',
    colorHint: '#EF4444',
  },
  {
    id: 'ter_abyss',
    name: 'Jurang R’lyeh',
    regionLabel: 'Kedalaman',
    arena: 'neutral',
    passive: 'link_boost',
    passiveLabel: '+1 Rantai Hampa',
    passiveDesc: 'Unit yang memiliki Rantai/Reaksi mendapat +1 poin ekstra.',
    colorHint: '#67E8F9',
  },
  {
    id: 'ter_sanctum',
    name: 'Suaka Psikis',
    regionLabel: 'Puncak',
    arena: 'back_boost',
    passive: 'weather_shield',
    passiveLabel: 'Perisai Badai',
    passiveDesc: 'Baris Anda kebal terhadap cuaca negatif di awal ronde.',
    colorHint: '#E879F9',
  },
  {
    id: 'ter_vault',
    name: 'Gudang Relik Kuno',
    regionLabel: 'Inti Peta',
    arena: 'underdog',
    passive: 'spy_bounty',
    passiveLabel: '+2 Relik',
    passiveDesc: 'Unit dengan Order/Deathwish/Spy pertama mendapat +2.',
    colorHint: '#A3E635',
  },
];

export const ENVIRONMENT_EVENT_CATALOG: Record<
  EnvironmentEventType,
  { name: string; description: string }
> = {
  clear_skies: {
    name: 'Langit Cerah',
    description: 'Tidak ada gangguan alam; pertempuran murni antar faksi.',
  },
  blizzard: {
    name: 'Badai Salju Global',
    description: 'Frost (-2) menyelimuti Baris Depan seluruh Lord di awal ronde.',
  },
  tempest: {
    name: 'Hujan Badai Petir',
    description: 'Badai Petir menyambar Baris Belakang seluruh Lord selama 2 giliran.',
  },
  rally_season: {
    name: 'Musim Rally Membara',
    description: 'Semangat perang! Rally (+2) menyala di Baris Depan seluruh Lord.',
  },
  plague_mist: {
    name: 'Kabut Korosi',
    description: 'Asam beracun menyerang Baris Depan seluruh Lord (-1/giliran).',
  },
  grand_eclipse: {
    name: 'Gerhana Agung',
    description: 'Gerhana (Bayangan/Hampa/Darah/Psikis +2) aktif di Baris Belakang.',
  },
  goblin_raid: {
    name: 'Serbuan Gerombolan Goblin!',
    description:
      'Goblin menjadi musuh bersama di tengah meja! Menyerang Lord acak tiap putaran penuh & merebut wilayah jika tidak dihentikan.',
  },
};

export const TECH_CATALOG: Record<TechCardId, TechChoiceOption> = {
  steal_enemy_card: {
    id: 'steal_enemy_card',
    name: 'Spionase Faksi',
    description: 'Salin 1 kartu unit acak dari faksi lawan langsung ke tangan Anda!',
    badge: 'Kartu Lawan',
  },
  wildcard_recruit: {
    id: 'wildcard_recruit',
    name: 'Rekrutmen Liar',
    description: 'Dapatkan 1 kartu acak lintas faksi ke tangan untuk ronde berikutnya.',
    badge: 'Kartu Acak',
  },
  royal_armor: {
    id: 'royal_armor',
    name: 'Zirah Kerajaan',
    description: 'Unit pertama yang Anda turunkan ronde depan mendapat +2 Armor & Shield 1x.',
    badge: 'Pertahanan',
  },
  extra_supply: {
    id: 'extra_supply',
    name: 'Pasokan Karavan',
    description: 'Tarik +2 kartu ekstra dari deck (otomatis kocok kuburan bila habis).',
    badge: '+2 Kartu',
  },
  resonance_amp: {
    id: 'resonance_amp',
    name: 'Amplifier Rantai',
    description: 'Semua kartu Rantai/Reaksi Anda mendapat tambahan +1 poin ekstra ronde depan.',
    badge: 'Sinergi',
  },
  capital_shield: {
    id: 'capital_shield',
    name: 'Benteng Tuan Rumah',
    description: 'Jika wilayah Anda diserang ronde depan, unit pertama Anda mendapat +3 permanen.',
    badge: 'Bertahan',
  },
  sabotage_strike: {
    id: 'sabotage_strike',
    name: 'Sabotase Terbuka',
    description: 'Unit pertama yang Anda turunkan memberi -2 poin ke unit terkuat lawan.',
    badge: 'Serangan',
  },
  goblin_hunter: {
    id: 'goblin_hunter',
    name: 'Pemburu Goblin',
    description: 'Serangan Anda ke Goblin Boss memberi +2 damage ekstra & +2 poin bila Goblin kabur.',
    badge: 'Anti-Goblin',
  },
};

export const GOBLIN_RAIDER_CARD: CardDefinition = {
  id: 'npc_goblin_raider',
  name: 'Goblin Perampok',
  type: 'unit',
  row: 'front',
  power: -1,
  element: 'venom',
  effect: 'none',
  effectValue: 0,
  rarity: 'common',
  tags: ['Goblin', 'NPC'],
  artImageUrl: '',
  borderImageUrl: '',
  description: 'Pengganggu liar dari event Serbuan Goblin yang menempati slot baris Anda.',
};

export const BASE_FACTION_TECH_NODES: FactionTechNode[] = [
  {
    id: 'mil_1',
    branch: 'military',
    tier: 1,
    cost: 1,
    name: 'Barisan Serbu Awal',
    description: 'Unit pertama di Baris Depan tiap ronde mendapat +1 poin permanen.',
    stats: { firstFrontPower: 1 },
  },
  {
    id: 'mil_2',
    branch: 'military',
    tier: 2,
    cost: 2,
    requires: 'mil_1',
    name: 'Pemburu Medan & Boss',
    description: 'Unit pertama tiap ronde +1 poin & serangan ke Goblin Boss +1 damage.',
    stats: { firstUnitPower: 1, goblinBonusDmg: 1 },
  },
  {
    id: 'mil_3',
    branch: 'military',
    tier: 3,
    cost: 3,
    requires: 'mil_2',
    name: 'Doktrin Supremasi Total',
    description: '+3 skor dasar wilayah tiap ronde & +1 bonus untuk tiap kartu Rantai/Reaksi.',
    stats: { flatRoundBonus: 3, linkExtra: 1 },
  },
  {
    id: 'def_1',
    branch: 'defense',
    tier: 1,
    cost: 1,
    name: 'Tempaan Pelindung',
    description: 'Unit pertama tiap ronde langsung memakai +1 Armor.',
    stats: { firstUnitArmor: 1 },
  },
  {
    id: 'def_2',
    branch: 'defense',
    tier: 2,
    cost: 2,
    requires: 'def_1',
    name: 'Perisai Kedaulatan',
    description: 'Unit pertama mendapat Shield 1x & pertahanan wilayah +1 bonus tambahan.',
    stats: { firstUnitShield: true, defenderExtra: 1 },
  },
  {
    id: 'def_3',
    branch: 'defense',
    tier: 3,
    cost: 3,
    requires: 'def_2',
    name: 'Kubah Kebal Bencana',
    description: 'Baris Anda kebal cuaca negatif awal ronde & +2 Armor ekstra unit awal.',
    stats: { weatherImmunity: true, firstUnitArmor: 2 },
  },
  {
    id: 'arc_1',
    branch: 'arcana',
    tier: 1,
    cost: 1,
    name: 'Harmoni Rantai Elemen',
    description: 'Semua unit yang membentuk Rantai/Reaksi mendapat +1 poin ekstra.',
    stats: { linkExtra: 1 },
  },
  {
    id: 'arc_2',
    branch: 'arcana',
    tier: 2,
    cost: 2,
    requires: 'arc_1',
    name: 'Arsip Logistik Aether',
    description: 'Tarik +1 kartu tambahan di awal setiap fase pertempuran.',
    stats: { extraRoundDraw: 1 },
  },
  {
    id: 'arc_3',
    branch: 'arcana',
    tier: 3,
    cost: 3,
    requires: 'arc_2',
    name: 'Otoritas Baris Belakang',
    description: 'Unit pertama di Baris Belakang mendapat +3 poin & Kebal Overload.',
    stats: { firstBackPower: 3, firstBackOverloadImmune: true },
  },
];

const FACTION_TECH_FLAVOR: Record<
  string,
  Record<string, { name: string; description: string }>
> = {
  faction_lovecraft: {
    mil_1: {
      name: 'Vanguard R’lyeh',
      description: 'Unit pertama di Baris Depan mendapat +1 poin permanen dari panggilan laut dalam.',
    },
    mil_2: {
      name: 'Tombak Pemburu Bintang',
      description: 'Unit pertama +1 poin & +1 damage ekstra ke Goblin Boss.',
    },
    mil_3: {
      name: 'Kebangkitan Eldritch',
      description: '+3 skor dasar tiap ronde & +1 bonus Rantai/Reaksi.',
    },
    def_1: {
      name: 'Sisik Shoggoth',
      description: 'Unit pertama tiap ronde langsung berbalut +1 Armor.',
    },
    def_2: {
      name: 'Selubung Non-Euclidean',
      description: 'Unit pertama mendapat Shield 1x & +1 bonus saat mempertahankan wilayah.',
    },
    def_3: {
      name: 'Sanctum Mimpi Purba',
      description: 'Baris Anda kebal cuaca negatif awal ronde & +2 Armor ekstra unit awal.',
    },
    arc_1: {
      name: 'Bisikan Kosmos',
      description: 'Setiap unit yang terhubung Rantai/Reaksi mendapat +1 poin ekstra.',
    },
    arc_2: {
      name: 'Kitab Necronomicon',
      description: 'Tarik +1 kartu ekstra di awal fase pertempuran tiap ronde.',
    },
    arc_3: {
      name: 'Gerbang Yog-Sothoth',
      description: 'Unit pertama di Baris Belakang +3 poin & Kebal Overload.',
    },
  },
  faction_kosemen: {
    mil_1: {
      name: 'Rahang Predator Spesies',
      description: 'Unit pertama di Baris Depan beradaptasi +1 poin permanen.',
    },
    mil_2: {
      name: 'Insting Pemburu Apex',
      description: 'Unit pertama +1 poin & +1 damage ekstra menembus Goblin Boss.',
    },
    mil_3: {
      name: 'Dominasi Ekosistem',
      description: '+3 skor dasar tiap ronde & +1 bonus Rantai/Reaksi.',
    },
    def_1: {
      name: 'Karapas Kitin Tebal',
      description: 'Unit pertama tiap ronde menumbuhkan +1 Armor.',
    },
    def_2: {
      name: 'Cangkang Simbiosis',
      description: 'Unit pertama beroleh Shield 1x & +1 bonus bertahan di wilayah sendiri.',
    },
    def_3: {
      name: 'Homeostasis Iklim',
      description: 'Kebal cuaca negatif awal ronde & +2 Armor ekstra untuk unit awal.',
    },
    arc_1: {
      name: 'Jejaring Evolusi',
      description: 'Unit dengan Rantai/Reaksi mendapat +1 poin simbiosis tambahan.',
    },
    arc_2: {
      name: 'Mutasi Cepat Generasi',
      description: 'Tarik +1 kartu tambahan di awal fase pertempuran tiap ronde.',
    },
    arc_3: {
      name: 'Puncak Post-Human',
      description: 'Unit pertama di Baris Belakang +3 poin & Kebal Overload.',
    },
  },
};

export function getFactionTechTree(
  faction?: Pick<FactionDefinition, 'id' | 'authorName'>
): FactionTechNode[] {
  const flavorMap = faction?.id ? FACTION_TECH_FLAVOR[faction.id] : undefined;
  const label = faction?.authorName?.trim();
  return BASE_FACTION_TECH_NODES.map((node) => {
    const custom = flavorMap?.[node.id];
    if (custom) {
      return { ...node, name: custom.name, description: custom.description };
    }
    if (label) {
      return {
        ...node,
        name: `${node.name} (${label})`,
      };
    }
    return { ...node };
  });
}

export const EVENT_TECH_STAT_REWARDS: Record<
  EnvironmentEventType,
  {
    base: { title: string; summary: string; stats: TechStatDelta };
    enhanced: { title: string; summary: string; stats: TechStatDelta };
  }
> = {
  clear_skies: {
    base: {
      title: 'Disiplin Langit Cerah',
      summary: '+1 Poin Riset & +1 Bonus Rantai',
      stats: { linkExtra: 1, bonusTechPoints: 1 },
    },
    enhanced: {
      title: 'Kemenangan Taktik Murni',
      summary: '+2 Skor Dasar/Ronde & +1 Rantai',
      stats: { flatRoundBonus: 2, linkExtra: 1 },
    },
  },
  blizzard: {
    base: {
      title: 'Adaptasi Lapisan Es',
      summary: '+1 Armor Unit Pertama',
      stats: { firstUnitArmor: 1 },
    },
    enhanced: {
      title: 'Jantung Badai Salju',
      summary: '+2 Armor Awal & +1 Unit Pertama',
      stats: { firstUnitArmor: 2, firstUnitPower: 1 },
    },
  },
  tempest: {
    base: {
      title: 'Konduktor Petir',
      summary: '+1 Unit Baris Belakang',
      stats: { firstBackPower: 1 },
    },
    enhanced: {
      title: 'Penguasa Halilitar',
      summary: '+2 Baris Belakang & Baris Belakang Kebal Overload',
      stats: { firstBackPower: 2, firstBackOverloadImmune: true },
    },
  },
  rally_season: {
    base: {
      title: 'Gema Seruan Perang',
      summary: '+1 Unit Baris Depan',
      stats: { firstFrontPower: 1 },
    },
    enhanced: {
      title: 'Panji Penakluk Abadi',
      summary: '+2 Baris Depan & +1 Skor Dasar',
      stats: { firstFrontPower: 2, flatRoundBonus: 1 },
    },
  },
  plague_mist: {
    base: {
      title: 'Antibodi Kabut Asam',
      summary: '+1 Armor Awal & +1 Unit Pertama',
      stats: { firstUnitArmor: 1, firstUnitPower: 1 },
    },
    enhanced: {
      title: 'Imunitas Alkimia',
      summary: 'Kebal Cuaca Negatif Awal & +1 Armor Awal',
      stats: { weatherImmunity: true, firstUnitArmor: 1 },
    },
  },
  grand_eclipse: {
    base: {
      title: 'Resonansi Gerhana',
      summary: '+1 Bonus Rantai/Reaksi',
      stats: { linkExtra: 1 },
    },
    enhanced: {
      title: 'Relik Gerhana Agung',
      summary: '+1 Tarik Kartu Awal & +1 Bonus Rantai',
      stats: { extraRoundDraw: 1, linkExtra: 1 },
    },
  },
  goblin_raid: {
    base: {
      title: 'Taktik Anti-Goblin',
      summary: '+1 Damage Goblin Boss & +1 Unit Pertama',
      stats: { goblinBonusDmg: 1, firstUnitPower: 1 },
    },
    enhanced: {
      title: 'Mahkota Pembantai Goblin',
      summary: '+2 Damage Goblin Boss & +2 Skor Dasar/Ronde',
      stats: { goblinBonusDmg: 2, flatRoundBonus: 2 },
    },
  },
};

export const DEFAULT_CUSTOM_NPCS: CardDefinition[] = [
  GOBLIN_RAIDER_CARD,
  {
    id: 'npc_void_parasite',
    name: 'Parasit Jurang',
    type: 'unit',
    row: 'front',
    power: -2,
    element: 'void',
    effect: 'none',
    effectValue: 0,
    rarity: 'rare',
    tags: ['Void', 'NPC'],
    artImageUrl: '',
    borderImageUrl: '',
    description: 'Entitas parasit dari dimensi hampa yang menguras poin baris depan.',
  },
];

export const DEFAULT_CUSTOM_BOSSES: BossDefinition[] = [
  {
    id: 'boss_goblin_king',
    name: 'Goblin Boss',
    title: 'Musuh Bersama',
    element: 'venom',
    baseHp: 8,
    threatBase: 12,
    threatPerCycle: 2,
    raidDamage: 2,
    attackAbility: 'damage_strongest',
    spoilsBuff: 3,
    spawnNpcId: 'npc_goblin_raider',
    description:
      'Menyerang Lord acak tiap 1 putaran penuh & merebut wilayah jika ancaman melebihi semua Lord.',
    enabled: true,
  },
  {
    id: 'boss_void_leviathan',
    name: 'Leviathan Hampa',
    title: 'Ancaman Kosmik',
    element: 'void',
    baseHp: 12,
    threatBase: 14,
    threatPerCycle: 2,
    raidDamage: 2,
    attackAbility: 'drain_all',
    spoilsBuff: 4,
    spawnNpcId: 'npc_void_parasite',
    description:
      'Mengirim gelombang serangan -1 ke seluruh Lord tiap putaran penuh. Jarahan lebih besar!',
    enabled: false,
  },
];

export const DEFAULT_CUSTOM_EVENTS: CustomEventDefinition[] =
  ALL_ENVIRONMENT_EVENTS.map((evId) => ({
    id: evId,
    name: ENVIRONMENT_EVENT_CATALOG[evId].name,
    description: ENVIRONMENT_EVENT_CATALOG[evId].description,
    enabled: true,
    weight: 1,
    effectKind: BUILTIN_EVENT_EFFECT_MAP[evId],
    effectValue: 2,
    bossId: evId === 'goblin_raid' ? 'boss_goblin_king' : undefined,
    npcId: 'npc_goblin_raider',
    baseReward: EVENT_TECH_STAT_REWARDS[evId].base,
    enhancedReward: EVENT_TECH_STAT_REWARDS[evId].enhanced,
  }));

export function getEffectiveCustomNpcs(settings: ConquestSettings): CardDefinition[] {
  return settings.customNpcs && settings.customNpcs.length > 0
    ? settings.customNpcs
    : DEFAULT_CUSTOM_NPCS;
}

export function getEffectiveCustomBosses(settings: ConquestSettings): BossDefinition[] {
  if (settings.customBosses && settings.customBosses.length > 0) {
    return settings.customBosses;
  }
  return DEFAULT_CUSTOM_BOSSES.map((b, idx) =>
    idx === 0
      ? {
          ...b,
          baseHp: settings.goblinBaseHp,
          threatBase: settings.goblinThreatBase,
          raidDamage: settings.goblinRaidDamage,
        }
      : b
  );
}

export function getEffectiveCustomEvents(settings: ConquestSettings): CustomEventDefinition[] {
  if (settings.customEvents && settings.customEvents.length > 0) {
    return settings.customEvents;
  }
  return DEFAULT_CUSTOM_EVENTS.map((ev) => ({
    ...ev,
    enabled: settings.enabledEvents.includes(ev.id as EnvironmentEventType),
  }));
}

export function computeSeatTechStats(
  conquest:
    | Partial<Pick<ConquestState, 'unlockedTechNodes' | 'eventTechStats'>>
    | undefined,
  seatId: string
): AggregatedTechStats {
  const agg: AggregatedTechStats = {
    flatRoundBonus: 0,
    firstUnitPower: 0,
    firstFrontPower: 0,
    firstBackPower: 0,
    firstUnitArmor: 0,
    firstUnitShield: false,
    firstBackOverloadImmune: false,
    defenderExtra: 0,
    linkExtra: 0,
    extraRoundDraw: 0,
    goblinBonusDmg: 0,
    weatherImmunity: false,
  };
  if (!conquest) return agg;

  const applyDelta = (d?: TechStatDelta) => {
    if (!d) return;
    agg.flatRoundBonus += d.flatRoundBonus ?? 0;
    agg.firstUnitPower += d.firstUnitPower ?? 0;
    agg.firstFrontPower += d.firstFrontPower ?? 0;
    agg.firstBackPower += d.firstBackPower ?? 0;
    agg.firstUnitArmor += d.firstUnitArmor ?? 0;
    if (d.firstUnitShield) agg.firstUnitShield = true;
    if (d.firstBackOverloadImmune) agg.firstBackOverloadImmune = true;
    agg.defenderExtra += d.defenderExtra ?? 0;
    agg.linkExtra += d.linkExtra ?? 0;
    agg.extraRoundDraw += d.extraRoundDraw ?? 0;
    agg.goblinBonusDmg += d.goblinBonusDmg ?? 0;
    if (d.weatherImmunity) agg.weatherImmunity = true;
  };

  const unlocked = conquest.unlockedTechNodes?.[seatId] ?? [];
  for (const nid of unlocked) {
    const node = BASE_FACTION_TECH_NODES.find((n) => n.id === nid);
    if (node) applyDelta(node.stats);
  }

  const events = conquest.eventTechStats?.[seatId] ?? [];
  for (const ev of events) {
    applyDelta(ev.stats);
  }

  return agg;
}

export const SHOP_STARTING_GOLD = 10;

export const SHOP_CATALOG: ShopItemDefinition[] = [
  {
    id: 'supply_draw',
    name: 'Pasokan Darurat',
    cost: 3,
    badge: 'Kartu +2',
    description: 'Tarik +2 kartu dari deck (otomatis daur ulang kuburan bila habis).',
  },
  {
    id: 'mercenary_recruit',
    name: 'Rekrut Bayaran Elit',
    cost: 4,
    badge: 'Lintas Faksi',
    description:
      'Rekrut 1 kartu unit kuat acak (prioritas Epik/Legendaris/Mitos) dari seluruh faksi ke tangan.',
  },
  {
    id: 'war_banner',
    name: 'Panji Perang',
    cost: 3,
    badge: 'Skor +3',
    description:
      'Tambah +3 bonus skor perang untuk ronde ini (berlaku di papan, reset di ronde berikutnya).',
  },
  {
    id: 'iron_fortress',
    name: 'Benteng Zirah',
    cost: 3,
    badge: 'Pertahanan',
    description:
      'Beri +3 Armor & Shield 1x ke unit terkuat Anda di papan (atau otomatis ke unit berikutnya yang diturunkan).',
  },
  {
    id: 'tech_tome',
    name: 'Kitab Riset Kuno',
    cost: 4,
    badge: 'Riset +1 TP',
    description:
      'Tambah +1 Poin Teknologi (TP) langsung untuk Pohon Teknologi Faksi (maks. 1x per ronde).',
    oncePerRound: true,
  },
  {
    id: 'refresh_share',
    name: 'Surat Kurir Rahasia',
    cost: 2,
    badge: 'Diplomasi',
    description:
      'Tambah +1 kuota Berbagi Kartu di ronde ini agar dapat mengirim kartu ekstra ke Lord lain.',
  },
  {
    id: 'goblin_bomb',
    name: 'Bom Alkimia',
    cost: 4,
    badge: 'Serangan',
    description:
      'Beri -6 HP ke Boss Raid (menurunkan Ancaman) atau -3 damage ke unit terkuat lawan jika Boss tidak aktif.',
    battleOnly: true,
  },
  {
    id: 'weather_ward',
    name: 'Jimat Penolak Badai',
    cost: 2,
    badge: 'Cuaca',
    description:
      'Bersihkan seluruh cuaca negatif (Frost/Korosi/Badai) di kedua baris papan Anda.',
    battleOnly: true,
  },
];

export function computeConquestSeatBreakdown<
  TCard extends BoardCard | ClientBoardCard,
>(
  seatBoard: SeatBoardState<TCard>,
  arena: ArenaId,
  mechanics: MechanicsConfig,
  conquest:
    | (Pick<ConquestState, 'territories' | 'activeTechBuffs'> &
        Partial<
          Pick<
            ConquestState,
            'unlockedTechNodes' | 'eventTechStats' | 'shopRoundBonus'
          >
        >)
    | undefined,
  seatId: string,
  forceCosmic = false
) {
  const base = computeSeatTotal(seatBoard, arena, mechanics, forceCosmic);
  const cosmic = forceCosmic || base.isCosmic;
  const mult = cosmic ? COSMIC_CONQUEST_MULT : 1;
  if (!conquest) {
    return {
      ...base,
      baseTotal: base.total,
      startingBonus: 0,
      linkBonus: 0,
      techBonus: 0,
      shopBonus: 0,
    };
  }

  const owned = conquest.territories.filter((t) => t.ownerSeatId === seatId);
  const startingBonus =
    owned.filter((t) => t.passive === 'starting_bonus').length * 2 * mult;
  const hasLinkPassive = owned.some((t) => t.passive === 'link_boost');
  const hasLinkTech = (conquest.activeTechBuffs[seatId] ?? []).includes(
    'resonance_amp'
  );
  const techStats = computeSeatTechStats(conquest, seatId);
  const techBonus = techStats.flatRoundBonus * mult;
  const shopBonus = conquest.shopRoundBonus?.[seatId] ?? 0;

  let linkBonus = 0;
  const linkUnitsMult =
    (hasLinkPassive ? 1 : 0) + (hasLinkTech ? 1 : 0) + techStats.linkExtra;
  if (linkUnitsMult > 0) {
    for (const rk of ['front', 'back'] as BoardRowKey[]) {
      for (const u of Object.values(base[rk].units)) {
        if (!u.isHidden && (u.isLinked || u.isResonant)) {
          linkBonus += linkUnitsMult * mult;
        }
      }
    }
  }

  return {
    ...base,
    baseTotal: base.total,
    startingBonus,
    linkBonus,
    techBonus,
    shopBonus,
    total: base.hasInfinite
      ? 999999
      : base.total + startingBonus + linkBonus + techBonus + shopBonus,
    hasInfinite: base.hasInfinite,
  };
}
