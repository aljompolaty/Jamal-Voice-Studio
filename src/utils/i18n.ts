import type {
  DialectMode,
  EnergyPreset,
  PacingPreset,
  PersonaPreset,
  VoiceName,
} from './dialectEngine';

export type AppLanguage = 'en' | 'ar';

export function getTextDirection(lang: AppLanguage): 'ltr' | 'rtl' {
  return lang === 'ar' ? 'rtl' : 'ltr';
}

/** A counted phrase per Arabic number class; {n} is the number. */
export interface CountForms {
  one: string;
  two: string;
  /** 3 to 10. */
  few: string;
  /** 11 and up. */
  many: string;
}

export interface Translations {
  brandName: string;
  languageLabel: string;
  switchToEnglish: string;
  switchToArabic: string;
  nav: {
    studio: string;
    rules: string;
    lexicon: string;
    takes: string;
    project: string;
  };
  actions: {
    generate: string;
    synthesizing: string;
    resetDefaultScript: string;
    downloadWav: string;
    retrySynthesis: string;
    switchToFast: string;
    openStudioBooth: string;
    addLexiconRule: string;
    testInStudio: string;
    loadAndPlay: string;
  };
  booth: {
    title: string;
    subtitleKhartoum: string;
    subtitleCondenser: string;
    lexiconMatchSingular: string;
    lexiconMatchPlural: string;
  };
  editor: {
    label: string;
    helper: string;
    insertCue: string;
    placeholder: string;
    words: string;
    chars: string;
    runtimePrefix: string;
    runtimeUnit: string;
    inspectPreview: string;
    hidePreview: string;
    normalizedLabel: string;
    detectedRulesLabel: string;
    speakersLabel: string;
    noSpeakers: string;
    tooManySpeakers: string;
  };
  samples: Record<string, string>;
  cues: Record<string, { label: string; effect: string }>;
  player: {
    title: string;
    wavProfile: string;
    zeroReverb: string;
    estPrefix: string;
    readyTitle: string;
    readyDesc: string;
    errorTitle: string;
    rateLimited: string;
    dailyLimit: string;
    synthesizingMsg: string;
    pcmBadge: string;
    playAria: string;
    pauseAria: string;
    restartAria: string;
    scrubberAria: string;
    speedGroupAria: string;
    liveSpectrum: string;
    dismissError: string;
    exportOpen: string;
    exportTitle: string;
    exportFormat: string;
    exportWavDesc: string;
    exportMp3Desc: string;
    exportLoudness: string;
    exportOriginal: string;
    exportPodcast: string;
    exportYoutube: string;
    exportTrim: string;
    exportButton: string;
    exporting: string;
    exportCancel: string;
    exportDone: string;
    exportPeakLimited: string;
    exportError: string;
    exportSrt: string;
    exportSrtHint: string;
    exportSrtDone: string;
    exportSrtEmpty: string;
    upstreamDailyLimit: string;
    upstreamDailyLimitLite: string;
    /** "{h} and {m}" joiner; both are already-counted phrases. */
    waitHours: string;
    /** Counted forms; Arabic needs one / two / 3–10 / 11+ separately. */
    hourForms: CountForms;
    minuteForms: CountForms;
    waitUnknown: string;
  };
  sidebar: {
    title: string;
    subtitle: string;
    voiceTalent: string;
    speechEngine: string;
    studioDesign: string;
    fastLite: string;
    studioDesignHint: string;
    fastLiteHint: string;
    dialectRuleset: string;
    personaStyle: string;
    energy: string;
    pacing: string;
    strictVerbatim: string;
    strictVerbatimDesc: string;
    colloquialNumbers: string;
    colloquialNumbersDesc: string;
    naturalFillers: string;
    naturalFillersDesc: string;
    recordingType: string;
    singleVoice: string;
    dialogue: string;
    dialogueHint: string;
    firstVoice: string;
    secondVoice: string;
  };
  voices: Record<VoiceName, { profile: string; register: string }>;
  dialects: Record<DialectMode, string>;
  personas: Record<PersonaPreset, string>;
  energies: Record<EnergyPreset, string>;
  pacings: Record<PacingPreset, string>;
  lexicon: {
    title: string;
    subtitle: string;
    activeCountPrefix: string;
    activeCountOf: string;
    activeCountSuffix: string;
    addTitle: string;
    sourceLabel: string;
    sourcePlaceholder: string;
    targetLabel: string;
    targetPlaceholder: string;
    notesLabel: string;
    notesPlaceholder: string;
    validationError: string;
    emptyTitle: string;
    emptyDesc: string;
    colActive: string;
    colSource: string;
    colSpoken: string;
    colNotes: string;
    colActions: string;
    defaultNote: string;
    ioTitle: string;
    ioHint: string;
    exportJson: string;
    exportCsv: string;
    importFile: string;
    importResult: string;
    importError: string;
  };
  rules: {
    title: string;
    subtitle: string;
    card1Title: string;
    card1Body: string;
    card1Footer: string;
    card2Title: string;
    card2Row1Title: string;
    card2Row1Desc: string;
    card2Row2Title: string;
    card2Row2Desc: string;
    card2Row3Title: string;
    card2Row3Desc: string;
    card2Row4Title: string;
    card2Row4Desc: string;
    loadPhoneticsBtn: string;
    card3Title: string;
    card3Body: string;
    card4Title: string;
    card4Body: string;
    loadCueBtn: string;
    editorTitle: string;
    editorHint: string;
    colEnabled: string;
    colWord: string;
    colKind: string;
    colGuidance: string;
    wordPlaceholder: string;
    guidancePlaceholder: string;
    kindQafG: string;
    kindQafFormal: string;
    kindJimSoft: string;
    kindCustom: string;
    addRule: string;
    deleteRule: string;
    resetRules: string;
    resetConfirm: string;
    rulesCount: string;
    rulesLimit: string;
    rulesEmpty: string;
    rulesFilter: string;
  };
  takes: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    searchAria: string;
    allVoices: string;
    emptyTitle: string;
    emptyDesc: string;
    noMatches: string;
    storageWarning: string;
  };
  project: {
    title: string;
    subtitle: string;
    editorLabel: string;
    editorHint: string;
    placeholder: string;
    statsSegments: string;
    statsReady: string;
    statsChars: string;
    statsRuntime: string;
    generateAll: string;
    stop: string;
    join: string;
    joining: string;
    joinHint: string;
    joined: string;
    quotaNote: string;
    segment: string;
    statusPending: string;
    statusGenerating: string;
    statusWaiting: string;
    statusReady: string;
    statusError: string;
    play: string;
    stopPlay: string;
    regenerate: string;
    tooLong: string;
    empty: string;
    dailyStop: string;
    takeTitlePrefix: string;
  };
  convert: {
    button: string;
    working: string;
    suggestCues: string;
    suggestCuesHint: string;
    reviewTitle: string;
    reviewHint: string;
    original: string;
    converted: string;
    apply: string;
    cancel: string;
    missingTags: string;
    modelUsed: string;
    failed: string;
    tooLong: string;
  };
}

export const TRANSLATIONS: Record<AppLanguage, Translations> = {
  en: {
    brandName: 'Jamal Voice Studio',
    languageLabel: 'Interface language',
    switchToEnglish: 'English',
    switchToArabic: 'العربية',
    nav: {
      studio: 'Studio',
      rules: 'Dialect Rules',
      lexicon: 'Lexicon',
      takes: 'Takes',
      project: "Long Project",
    },
    actions: {
      generate: 'Generate Voiceover',
      synthesizing: 'Synthesizing...',
      resetDefaultScript: 'Reset Default Script',
      downloadWav: 'Download WAV',
      retrySynthesis: 'Retry Synthesis',
      switchToFast: 'Switch to Fast',
      openStudioBooth: 'Open Studio Booth',
      addLexiconRule: 'Add Lexicon Rule',
      testInStudio: 'Test in Studio',
      loadAndPlay: 'Load & Play',
    },
    booth: {
      title: 'Sudanese Arabic Voice Booth',
      subtitleKhartoum: 'Khartoum Central Standard',
      subtitleCondenser: 'Treated Condenser Booth',
      lexiconMatchSingular: 'lexicon match',
      lexiconMatchPlural: 'lexicon matches',
    },
    editor: {
      label: 'Voiceover Script',
      helper:
        'Supports Arabic, Sudanese dialect phrasing, English code-switching, and inline vocal cue tags',
      insertCue: 'Insert cue:',
      placeholder: 'اكتب النص باللهجة السودانية أو العربية الفصحى...',
      words: 'words',
      chars: 'chars',
      runtimePrefix: '~',
      runtimeUnit: 's runtime',
      inspectPreview: 'Inspect Phonetic Director Preview',
      hidePreview: 'Hide Phonetic Director Preview',
      normalizedLabel: 'Normalized Speech Text Sent to Model',
      detectedRulesLabel: 'Detected Khartoum Phonetic Rules',
      speakersLabel: "Speakers",
      noSpeakers: "No speakers found. Start lines with a name and a colon, e.g. جمال: أهلاً",
      tooManySpeakers: "Only two speakers are supported; found {count}.",
    },
    samples: {
      'default-review': 'Tech Deal Review',
      'jamal-intro': 'Jamal Voice Intro',
      'khartoum-phonetics': 'Khartoum Phonetics',
      'lifestyle-promo': 'Lifestyle & Code-Switch',
      'dialogue-podcast': "Two-voice podcast",
    },
    cues: {
      '[وقفة 0.5ث]': { label: 'Pause 0.5s', effect: 'Half-second studio silence' },
      '[تنفس طبيعي]': { label: 'Natural Breath', effect: 'Soft natural studio inhale' },
      '[تأكيد]': { label: 'Emphasis', effect: 'Vocal emphasis on following phrase' },
      '[ضحكة خفيفة]': { label: 'Subtle Chuckle', effect: 'Warm subtle studio chuckle' },
    },
    player: {
      title: 'Master Output',
      wavProfile: '24 kHz Mono WAV',
      zeroReverb: 'Zero Room Reverb',
      estPrefix: 'Est. ~',
      readyTitle: 'Studio booth ready for synthesis',
      readyDesc:
        'Click Generate Voiceover above to synthesize your Sudanese Arabic script into a studio-quality WAV recording.',
      errorTitle: 'Voice generation failed',
      rateLimited: 'Too many takes in a short time. Wait a minute, then try again.',
      dailyLimit: "Today's generation limit has been reached. Try again tomorrow.",
      synthesizingMsg: 'Synthesizing Sudanese studio vocal performance...',
      pcmBadge: '24kHz PCM',
      playAria: 'Play studio audio',
      pauseAria: 'Pause studio audio',
      restartAria: 'Restart playback from beginning',
      scrubberAria: 'Audio waveform scrubber',
      speedGroupAria: 'Playback speed',
      liveSpectrum: 'Live Spectrum',
      dismissError: 'Dismiss',
      exportOpen: "Export",
      exportTitle: "Export take",
      exportFormat: "Format",
      exportWavDesc: "Lossless, for further editing",
      exportMp3Desc: "Small file, for sharing and upload",
      exportLoudness: "Loudness",
      exportOriginal: "Original level",
      exportPodcast: "Podcast (−16 LUFS)",
      exportYoutube: "YouTube & social (−14 LUFS)",
      exportTrim: "Trim silence at start and end",
      exportButton: "Export file",
      exporting: "Preparing file…",
      exportCancel: "Close",
      exportDone: "Saved {file} · {seconds}s · level {from} → {to} LUFS",
      exportPeakLimited: "The target level could not be fully reached without distorting this recording, so it was raised as far as was safe.",
      exportError: "Could not export this take.",
      exportSrt: "Subtitles (SRT)",
      exportSrtHint: "Approximate timings, matched to the trim setting above. Check them in your video editor.",
      exportSrtDone: "Saved {file} with {count} captions.",
      exportSrtEmpty: "No text to subtitle in this take.",
      upstreamDailyLimit: "Gemini's free daily quota for this speech model is used up. It resets in {wait}. Switch the speech engine to “Fast”, or enable billing on your Gemini key.",
      upstreamDailyLimitLite: "Gemini's free daily quota for this speech model is used up. It resets in {wait}. Enable billing on your Gemini key to keep generating today.",
      waitHours: "{h} {m}",
      hourForms: { one: '1 h', two: '2 h', few: '{n} h', many: '{n} h' },
      minuteForms: { one: '1 min', two: '2 min', few: '{n} min', many: '{n} min' },
      waitUnknown: "a few hours",
    },
    sidebar: {
      title: 'Voice & Dialect Direction',
      subtitle: 'Khartoum acoustic profile and studio delivery parameters',
      voiceTalent: 'Studio Voice Talent',
      speechEngine: 'Speech Engine',
      studioDesign: 'Studio Design',
      fastLite: 'Fast Lite',
      studioDesignHint: 'Supports breath and subtle chuckle vocal tags',
      fastLiteHint: 'Low-latency standard speech synthesis',
      dialectRuleset: 'Dialect Ruleset',
      personaStyle: 'Persona & Delivery Style',
      energy: 'Energy',
      pacing: 'Pacing',
      strictVerbatim: 'Strict Verbatim Fidelity',
      strictVerbatimDesc: 'Read word-for-word without adding or paraphrasing',
      colloquialNumbers: 'Colloquial Number Expansion',
      colloquialNumbersDesc: 'Convert 250 / 100% into spoken Sudanese forms',
      naturalFillers: 'Sudanese Conversational Fillers',
      naturalFillersDesc: 'Subtle يا جماعة / أسي / شديد when verbatim is off',
      recordingType: "Recording type",
      singleVoice: "One voice",
      dialogue: "Two-voice dialogue",
      dialogueHint: "Write each line as Name: text. The first name gets the first voice, the second name the second voice.",
      firstVoice: "First speaker's voice",
      secondVoice: "Second speaker's voice",
    },
    voices: {
      Jamal: {
        profile: 'Official studio voice · Warm, calm baritone narrator',
        register: 'Official Voice · Curriculum & Narration',
      },
      Fenrir: {
        profile: 'Crisp Baritone · High presence',
        register: 'Tech & Lifestyle Host',
      },
      Charon: {
        profile: 'Warm Deep Studio · Grounded',
        register: 'Documentary & Narrative',
      },
      Puck: {
        profile: 'Bright Expressive · Energetic',
        register: 'Youth & Promo',
      },
      Kore: {
        profile: 'Clear Articulate · Balanced',
        register: 'Studio Explainer',
      },
      Zephyr: {
        profile: 'Smooth Mid-Range · Conversational',
        register: 'Podcast & Dialogue',
      },
    },
    dialects: {
      'sudanese-khartoum': 'Sudanese Arabic (Khartoum / Central)',
      'bilingual-mix': 'Sudanese + English Code-Switching',
      'msa-standard': 'Modern Standard Arabic (Fusha)',
    },
    personas: {
      'youtuber-tech': 'Charismatic Tech & Lifestyle YouTuber',
      'podcast-host': 'Khartoum Podcast Host',
      'studio-commercial': 'Crisp Studio Commercial',
      'documentary-warm': 'Warm Documentary Narrator',
    },
    energies: {
      dynamic: 'Dynamic High',
      conversational: 'Conversational',
      calm: 'Composed Calm',
    },
    pacings: {
      '0.9x': '0.9x Deliberate',
      '1.0x': '1.0x Natural',
      '1.15x': '1.15x Energetic',
    },
    lexicon: {
      title: 'Custom Pronunciation Lexicon',
      subtitle:
        'Override how brand names, Sudanese idioms, and currency terms are spoken during synthesis.',
      activeCountPrefix: '',
      activeCountOf: 'of',
      activeCountSuffix: 'active rules',
      addTitle: 'Add Pronunciation Override',
      sourceLabel: 'Source Term (Script Text)',
      sourcePlaceholder: 'e.g. جمال فويس',
      targetLabel: 'Target Pronunciation',
      targetPlaceholder: 'e.g. Jamal Voice',
      notesLabel: 'Note (Optional)',
      notesPlaceholder: 'e.g. Brand name in English',
      validationError:
        'Both the source Arabic/brand term and target pronunciation are required.',
      emptyTitle: 'No pronunciation overrides configured',
      emptyDesc:
        'Add a term above to customize how brand names or dialect phrases are spoken.',
      colActive: 'Active',
      colSource: 'Source Term',
      colSpoken: 'Spoken As',
      colNotes: 'Notes',
      colActions: 'Actions',
      defaultNote: 'Custom override',
      ioTitle: "Import & export",
      ioHint: "Back up your lexicon or share it with your team as JSON or CSV (opens in Excel). Importing replaces terms with the same source text and adds new ones.",
      exportJson: "Export JSON",
      exportCsv: "Export CSV",
      importFile: "Import file",
      importResult: "Imported: {added} added, {updated} updated, {skipped} skipped.",
      importError: "Could not read this file. Use a JSON or CSV file exported from the studio.",
    },
    rules: {
      title: 'Sudanese Arabic Dialect Specification',
      subtitle:
        'Khartoum and Central Standard phonetic direction rules baked into every Jamal Voice Studio synthesis call.',
      card1Title: '01. Base Studio Acoustic Profile',
      card1Body:
        'Every take directs the voice talent as a human performer inside an acoustically treated studio booth with a crisp condenser microphone, natural presence boost, and zero room reverb.',
      card1Footer: '24 kHz mono PCM · Natural breath pacing · No robotic cadence',
      card2Title: '02. Khartoum Consonant & Vowel Matrix',
      card2Row1Title: 'Everyday ق → /g/ (Hard G)',
      card2Row1Desc: "قال (Gal) · قاعد (Ga'id) · حقي (Haggi)",
      card2Row2Title: 'Formal ق → /q/ (Retained)',
      card2Row2Desc: 'القرآن · القانون · تقنية',
      card2Row3Title: 'Letter ج → /dʒ/ (Soft J)',
      card2Row3Desc: 'جنيه (Jineh) · جايب · جهاز — never hard G',
      card2Row4Title: 'ث / ذ / ظ Natural Shifts',
      card2Row4Desc: 'ثلاثة ← تلاتة · هذا ← دا · نظيف ← نضيف',
      loadPhoneticsBtn: 'Load Phonetics Example',
      card3Title: '03. Colloquial Numbers, Currency & English',
      card3Body:
        'Digits and percentages automatically normalize into spoken Sudanese forms before synthesis while preserving English product names in the exact same vocal timbre.',
      card4Title: '04. Studio Vocal Cue Directives',
      card4Body:
        'Insert Arabic studio cue tags directly into your script to shape pauses, breaths, emphasis, and subtle warmth.',
      loadCueBtn: 'Load Cue Showcase',
      editorTitle: "Pronunciation rules",
      editorHint: "Rules that match words in your script are sent to the voice as director notes. Separate spellings with / (e.g. يقعد/بتقعد).",
      colEnabled: "On",
      colWord: "Word",
      colKind: "Rule",
      colGuidance: "Hint",
      wordPlaceholder: "e.g. قريب",
      guidancePlaceholder: "e.g. Gareeb",
      kindQafG: "ق as hard g",
      kindQafFormal: "Formal ق (q)",
      kindJimSoft: "Soft ج (dʒ)",
      kindCustom: "Custom note",
      addRule: "Add rule",
      deleteRule: "Delete rule {word}",
      resetRules: "Restore defaults",
      resetConfirm: "Replace all your rules with the default list?",
      rulesCount: "{n} rules · {m} on",
      rulesLimit: "Rule limit reached ({max}).",
      rulesEmpty: "No rules yet. Add one above.",
      rulesFilter: "Filter rules",
    },
    takes: {
      title: 'Recorded Studio Takes',
      subtitle:
        'Recently synthesized takes stored locally in your browser for quick playback, comparison, and WAV export.',
      searchPlaceholder: 'Search takes...',
      searchAria: 'Search recorded takes',
      allVoices: 'All Voices',
      emptyTitle: 'No recorded takes yet',
      emptyDesc:
        'Generate your first Sudanese Arabic voiceover in the Studio to see saved takes here.',
      noMatches: 'No takes match your search filter.',
      storageWarning:
        'Takes could not be saved in this browser (private mode or storage full). New takes will be lost when you reload; download the ones you want to keep.',
    },
    project: {
      title: "Long-form project",
      subtitle: "Paste a full script (video, audiobook chapter, podcast). It is split into segments, each generated on its own, then joined into one take.",
      editorLabel: "Project script",
      editorHint: "Leave an empty line between paragraphs. Each paragraph starts a new segment, and long ones are split at sentence ends.",
      placeholder: "Paste or write the full script here…",
      statsSegments: "segments",
      statsReady: "ready",
      statsChars: "characters",
      statsRuntime: "≈ {minutes} min",
      generateAll: "Generate missing segments",
      stop: "Stop",
      join: "Join into one take",
      joining: "Joining…",
      joinHint: "All segments must be ready before joining.",
      joined: "Joined {count} segments into one take ({duration}). It is now in the player and in Takes.",
      quotaNote: "Free Gemini keys allow about 3 requests per minute, so the studio waits automatically between segments when needed.",
      segment: "Segment",
      statusPending: "Not generated",
      statusGenerating: "Generating…",
      statusWaiting: "Waiting {seconds}s (quota)",
      statusReady: "Ready",
      statusError: "Failed",
      play: "Play segment",
      stopPlay: "Stop segment",
      regenerate: "Regenerate this segment",
      tooLong: "The project is over {max} characters; shorten it or split it into two projects.",
      empty: "Add a script above to see its segments.",
      dailyStop: "Stopped: today's generation limit was reached.",
      takeTitlePrefix: "Project",
    },
    convert: {
      button: "Convert to Khartoum",
      working: "Converting…",
      suggestCues: "Suggest cues",
      suggestCuesHint: "Let the model add up to two cue tags where they sound natural",
      reviewTitle: "Review the Khartoum version",
      reviewHint: "Edit the result if needed, then apply it to replace your script.",
      original: "Original",
      converted: "Khartoum version",
      apply: "Apply",
      cancel: "Cancel",
      missingTags: "These cues were dropped by the model: {tags}",
      modelUsed: "Model: {model}",
      failed: "The text model could not convert this script right now. Try again in a moment.",
      tooLong: "Text is too long to convert at once (6,000 characters max).",
    },
  },
  ar: {
    brandName: 'استوديو جمال للصوت',
    languageLabel: 'لغة الواجهة',
    switchToEnglish: 'English',
    switchToArabic: 'العربية',
    nav: {
      studio: 'الاستوديو',
      rules: 'قواعد اللهجة',
      lexicon: 'القاموس',
      takes: 'التسجيلات',
      project: "مشروع طويل",
    },
    actions: {
      generate: 'توليد الصوت',
      synthesizing: 'جاري التوليد...',
      resetDefaultScript: 'استعادة النص الافتراضي',
      downloadWav: 'تحميل WAV',
      retrySynthesis: 'إعادة المحاولة',
      switchToFast: 'التبديل إلى توليد سريع',
      openStudioBooth: 'فتح الاستوديو',
      addLexiconRule: 'إضافة قاعدة نطق',
      testInStudio: 'تجربة في الاستوديو',
      loadAndPlay: 'تحميل وتشغيل',
    },
    booth: {
      title: 'غرفة تسجيل اللهجة السودانية',
      subtitleKhartoum: 'لهجة الخرطوم والوسط القياسية',
      subtitleCondenser: 'استوديو معزول بميكروفون مكثف',
      lexiconMatchSingular: 'تطابق في القاموس',
      lexiconMatchPlural: 'تطابقات في القاموس',
    },
    editor: {
      label: 'نص التعليق الصوتي',
      helper:
        'يدعم العربية، واللهجة السودانية، والمصطلحات الإنجليزية، وإشارات الأداء الصوتي',
      insertCue: 'إدراج إشارة:',
      placeholder: 'اكتب النص باللهجة السودانية أو العربية الفصحى...',
      words: 'كلمة',
      chars: 'حرف',
      runtimePrefix: '≈',
      runtimeUnit: 'ث تقديرياً',
      inspectPreview: 'معاينة التوجيه الصوتي',
      hidePreview: 'إخفاء التوجيه الصوتي',
      normalizedLabel: 'النص المجهز للإرسال إلى النموذج الصوتي',
      detectedRulesLabel: 'القواعد الصوتية السودانية المكتشفة',
      speakersLabel: "المتحدثون",
      noSpeakers: "لم يُعثر على متحدثين. ابدأ كل سطر باسم ثم نقطتين، مثل: جمال: أهلاً",
      tooManySpeakers: "الحوار يدعم متحدثَين فقط؛ وُجد {count}.",
    },
    samples: {
      'default-review': 'مراجعة تقنية',
      'jamal-intro': 'مقدمة جمال فويس',
      'khartoum-phonetics': 'مخارج الخرطوم',
      'lifestyle-promo': 'إعلان ومصطلحات',
      'dialogue-podcast': "بودكاست بصوتين",
    },
    cues: {
      '[وقفة 0.5ث]': { label: 'نصف ثانية صمت', effect: 'وقفة صمت لنصف ثانية' },
      '[تنفس طبيعي]': { label: 'شهيق خفيف', effect: 'نفس طبيعي هادئ' },
      '[تأكيد]': { label: 'تشديد النبرة', effect: 'تأكيد صوتي على الجملة التالية' },
      '[ضحكة خفيفة]': { label: 'ضحكة دافئة', effect: 'ضحكة استوديو خفيفة وطبيعية' },
    },
    player: {
      title: 'المخرج الصوتي النهائي',
      wavProfile: 'WAV أحادي 24 كيلوهرتز',
      zeroReverb: 'بدون صدى غرفة',
      estPrefix: 'تقديري ≈',
      readyTitle: 'غرفة التسجيل جاهزة للتوليد',
      readyDesc:
        'اضغط على توليد الصوت في الأعلى لتحويل النص السوداني إلى تسجيل استوديو نقي بصيغة WAV.',
      errorTitle: 'تعذر توليد الصوت',
      rateLimited: 'طلبات كثيرة في وقت قصير. انتظر دقيقة ثم حاول مرة أخرى.',
      dailyLimit: 'تم بلوغ حد التوليد لهذا اليوم. حاول مرة أخرى غداً.',
      synthesizingMsg: 'جاري توليد الأداء الصوتي باللهجة السودانية...',
      pcmBadge: '24kHz PCM',
      playAria: 'تشغيل الصوت',
      pauseAria: 'إيقاف مؤقت',
      restartAria: 'إعادة التشغيل من البداية',
      scrubberAria: 'شريط تمرير الموجة الصوتية',
      speedGroupAria: 'سرعة التشغيل',
      liveSpectrum: 'الطيف الحي',
      dismissError: 'إغلاق',
      exportOpen: "تصدير",
      exportTitle: "تصدير التسجيل",
      exportFormat: "الصيغة",
      exportWavDesc: "بلا فقدان، للمونتاج لاحقاً",
      exportMp3Desc: "ملف صغير، للمشاركة والرفع",
      exportLoudness: "مستوى الصوت",
      exportOriginal: "المستوى الأصلي",
      exportPodcast: "بودكاست (−16 LUFS)",
      exportYoutube: "يوتيوب ومنصات التواصل (−14 LUFS)",
      exportTrim: "قص الصمت من البداية والنهاية",
      exportButton: "تصدير الملف",
      exporting: "جارٍ تجهيز الملف…",
      exportCancel: "إغلاق",
      exportDone: "حُفظ {file} · {seconds} ث · المستوى {from} ← {to} LUFS",
      exportPeakLimited: "تعذّر بلوغ المستوى المطلوب كاملاً دون تشويه هذا التسجيل، فرُفع إلى أقصى حد آمن.",
      exportError: "تعذّر تصدير هذا التسجيل.",
      exportSrt: "ترجمة SRT",
      exportSrtHint: "توقيت تقريبي يطابق خيار قص الصمت أعلاه. راجعه في برنامج المونتاج.",
      exportSrtDone: "تم حفظ {file} وفيه {count} سطر ترجمة.",
      exportSrtEmpty: "لا يوجد نص لترجمته في هذا التسجيل.",
      upstreamDailyLimit: "انتهت الحصة اليومية المجانية من Gemini لهذا النموذج، وتتجدد بعد {wait}. جرّب «توليد سريع» من محرك التوليد، أو فعّل الدفع على مفتاح Gemini.",
      upstreamDailyLimitLite: "انتهت الحصة اليومية المجانية من Gemini لهذا النموذج، وتتجدد بعد {wait}. فعّل الدفع على مفتاح Gemini لتكمل التوليد اليوم.",
      waitHours: "{h} و{m}",
      hourForms: { one: 'ساعة', two: 'ساعتين', few: '{n} ساعات', many: '{n} ساعة' },
      minuteForms: { one: 'دقيقة', two: 'دقيقتين', few: '{n} دقائق', many: '{n} دقيقة' },
      waitUnknown: "بضع ساعات",
    },
    sidebar: {
      title: 'توجيه الصوت واللهجة',
      subtitle: 'إعدادات الأداء الصوتي وخصائص لهجة الخرطوم',
      voiceTalent: 'المؤدي الصوتي',
      speechEngine: 'محرك التوليد',
      studioDesign: 'تصميم استوديو',
      fastLite: 'توليد سريع',
      studioDesignHint: 'يدعم إشارات التنفس والضحكة الخفيفة وتصميم النبرة',
      fastLiteHint: 'توليد صوتي قياسي منخفض التأخير',
      dialectRuleset: 'نظام اللهجة',
      personaStyle: 'الشخصية وأسلوب الإلقاء',
      energy: 'الحماس والطاقة',
      pacing: 'سرعة الإلقاء',
      strictVerbatim: 'الالتزام الحرفي بالنص',
      strictVerbatimDesc: 'قراءة النص كلمة بكلمة دون إضافة أو إعادة صياغة',
      colloquialNumbers: 'نطق الأرقام باللهجة السودانية',
      colloquialNumbersDesc: 'تحويل الأرقام مثل 250 و100% إلى نطق دارجي طبيعي',
      naturalFillers: 'لزمات سودانية تلقائية',
      naturalFillersDesc: 'إدراج يا جماعة / أسي / شديد عند إيقاف الالتزام الحرفي',
      recordingType: "نوع التسجيل",
      singleVoice: "صوت واحد",
      dialogue: "حوار بصوتين",
      dialogueHint: "اكتب كل سطر بصيغة الاسم: الكلام. أول اسم يأخذ الصوت الأول، وثاني اسم يأخذ الصوت الثاني.",
      firstVoice: "صوت المتحدث الأول",
      secondVoice: "صوت المتحدث الثاني",
    },
    voices: {
      Jamal: {
        profile: 'الصوت الرسمي للاستوديو · راوٍ دافئ وهادئ',
        register: 'الصوت الرسمي · المناهج والسرد',
      },
      Fenrir: {
        profile: 'باريتون نقي · حضور قوي',
        register: 'مقدم تقنية ولايف ستايل',
      },
      Charon: {
        profile: 'صوت عميق دافئ · رصين',
        register: 'وثائقي وسردي',
      },
      Puck: {
        profile: 'مشرق ومعبّر · حيوي',
        register: 'شبابي وإعلاني',
      },
      Kore: {
        profile: 'واضح المخارج · متزن',
        register: 'شروحات الاستوديو',
      },
      Zephyr: {
        profile: 'سلس ومتوسط · حواري',
        register: 'بودكاست وحوارات',
      },
    },
    dialects: {
      'sudanese-khartoum': 'العربية السودانية (الخرطوم / الوسط)',
      'bilingual-mix': 'سوداني + مصطلحات إنجليزية مدمجة',
      'msa-standard': 'العربية الفصحى القياسية',
    },
    personas: {
      'youtuber-tech': 'يوتيوبر تقنية ولايف ستايل كاريزمي',
      'podcast-host': 'مقدم بودكاست سوداني',
      'studio-commercial': 'تعليق إعلاني احترافي',
      'documentary-warm': 'راوي وثائقي دافئ',
    },
    energies: {
      dynamic: 'حماسي مرتفع',
      conversational: 'حواري طبيعي',
      calm: 'هادئ ومتزن',
    },
    pacings: {
      '0.9x': '0.9x متأنٍ',
      '1.0x': '1.0x طبيعي',
      '1.15x': '1.15x سريع',
    },
    lexicon: {
      title: 'قاموس النطق المخصص',
      subtitle:
        'تحكّم في طريقة نطق أسماء العلامات التجارية والعملات والمفردات السودانية أثناء التوليد.',
      activeCountPrefix: 'مفعّل',
      activeCountOf: 'من',
      activeCountSuffix: 'قواعد',
      addTitle: 'إضافة قاعدة نطق جديدة',
      sourceLabel: 'الكلمة في النص',
      sourcePlaceholder: 'مثال: جمال فويس',
      targetLabel: 'النطق المطلوب',
      targetPlaceholder: 'مثال: Jamal Voice',
      notesLabel: 'ملاحظة (اختياري)',
      notesPlaceholder: 'مثال: نطق اسم العلامة بالإنجليزية',
      validationError: 'يرجى إدخال الكلمة الأصلية والنطق المطلوب معاً.',
      emptyTitle: 'لا توجد قواعد نطق مخصصة حالياً',
      emptyDesc:
        'أضف كلمة في الأعلى لتحديد طريقة نطق الأسماء أو المصطلحات الخاصة.',
      colActive: 'مفعل',
      colSource: 'الكلمة في النص',
      colSpoken: 'النطق المطلوب',
      colNotes: 'ملاحظات',
      colActions: 'إجراءات',
      defaultNote: 'تخصيص نطق',
      ioTitle: "الاستيراد والتصدير",
      ioHint: "احفظ نسخة من القاموس أو شاركه مع فريقك بصيغة JSON أو CSV (يُفتح في Excel). الاستيراد يستبدل الكلمات المتطابقة ويضيف الجديدة.",
      exportJson: "تصدير JSON",
      exportCsv: "تصدير CSV",
      importFile: "استيراد ملف",
      importResult: "تم الاستيراد: أُضيف {added}، وحُدّث {updated}، وتُجوهل {skipped}.",
      importError: "تعذّرت قراءة الملف. استعمل ملف JSON أو CSV مصدَّراً من الاستوديو.",
    },
    rules: {
      title: 'مواصفات اللهجة السودانية القياسية',
      subtitle:
        'قواعد المخارج الصوتية لوسط السودان والخرطوم المدمجة تلقائياً في كل عملية توليد صوتي.',
      card1Title: '٠١. جودة الاستوديو الصوتية',
      card1Body:
        'يتم توجيه الأداء الصوتي كبشر طبيعي داخل غرفة معزولة صوتياً مع ميكروفون مكثف نقي، وتعزيز حضور واضح بدون أي صدى غرفة أو نبرة آلية.',
      card1Footer: 'WAV أحادي 24 كيلوهرتز · تنفس طبيعي · إلقاء بشري متدفق',
      card2Title: '٠٢. مخارج الحروف في لهجة الخرطوم',
      card2Row1Title: 'القاف اليومية ← /g/ (جيم قاهرية)',
      card2Row1Desc: "قال (Gal) · قاعد (Ga'id) · حقي (Haggi)",
      card2Row2Title: 'القاف الفصحى ← /q/ (محفوظة)',
      card2Row2Desc: 'القرآن · القانون · تقنية',
      card2Row3Title: 'حرف الجيم ← /dʒ/ (جيم معطشة دائماً)',
      card2Row3Desc: 'جنيه (Jineh) · جايب · جهاز — لا تُنطق G صلبة أبداً',
      card2Row4Title: 'إبدال ث / ذ / ظ الطبيعي',
      card2Row4Desc: 'ثلاثة ← تلاتة · هذا ← دا · نظيف ← نضيف',
      loadPhoneticsBtn: 'تجربة مثال المخارج',
      card3Title: '٠٣. الأرقام الدارجية والعملة والإنجليزية',
      card3Body:
        'تُحوّل الأرقام والنسب المئوية تلقائياً إلى الصيغة السودانية المنطوقة مع الحفاظ على نطق الكلمات الإنجليزية بسلاسة في نفس الطبقة الصوتية.',
      card4Title: '٠٤. إشارات الأداء الصوتي داخل النص',
      card4Body:
        'أدرج وسوم التوجيه الصوتية مباشرة داخل النص للتحكم في الوقفات والتنفس والتأكيد والضحكة الخفيفة.',
      loadCueBtn: 'تجربة مثال الإشارات',
      editorTitle: "قواعد النطق",
      editorHint: "القواعد التي تطابق كلمات في نصك تُرسل للصوت كملاحظات إخراج. افصل بين أشكال الكلمة بـ / (مثل: يقعد/بتقعد).",
      colEnabled: "مفعّلة",
      colWord: "الكلمة",
      colKind: "القاعدة",
      colGuidance: "التلميح",
      wordPlaceholder: "مثال: قريب",
      guidancePlaceholder: "مثال: Gareeb",
      kindQafG: "ق تُنطق g",
      kindQafFormal: "ق فصحى (q)",
      kindJimSoft: "ج معطّشة (dʒ)",
      kindCustom: "ملاحظة مخصصة",
      addRule: "أضف قاعدة",
      deleteRule: "احذف قاعدة {word}",
      resetRules: "استعادة الافتراضي",
      resetConfirm: "هل تريد استبدال كل قواعدك بالقائمة الافتراضية؟",
      rulesCount: "{n} قاعدة · {m} مفعّلة",
      rulesLimit: "وصلت للحد الأقصى من القواعد ({max}).",
      rulesEmpty: "لا توجد قواعد بعد. أضف واحدة من الأعلى.",
      rulesFilter: "تصفية القواعد",
    },
    takes: {
      title: 'التسجيلات المحفوظة',
      subtitle:
        'التسجيلات الصوتية المولدة حديثاً محفوظة محلياً في متصفحك لإعادة الاستماع والمقارنة وتحميل WAV.',
      searchPlaceholder: 'ابحث في التسجيلات...',
      searchAria: 'البحث في التسجيلات المحفوظة',
      allVoices: 'كل الأصوات',
      emptyTitle: 'لا توجد تسجيلات محفوظة بعد',
      emptyDesc:
        'قم بتوليد أول مقطع صوتي باللهجة السودانية في الاستوديو ليظهر هنا.',
      noMatches: 'لا توجد تسجيلات مطابقة لنتيجة البحث.',
      storageWarning:
        'تعذّر حفظ التسجيلات في هذا المتصفح (وضع التصفح الخاص أو امتلاء التخزين). ستضيع التسجيلات الجديدة عند تحديث الصفحة، فنزّل ما تريد الاحتفاظ به.',
    },
    project: {
      title: "مشروع طويل",
      subtitle: "الصق نصاً كاملاً (فيديو، فصل كتاب صوتي، بودكاست). يُقسَّم إلى مقاطع، ويُولَّد كل مقطع وحده، ثم تُدمج في تسجيل واحد.",
      editorLabel: "نص المشروع",
      editorHint: "اترك سطراً فارغاً بين الفقرات. كل فقرة تبدأ مقطعاً جديداً، والفقرات الطويلة تُقسَّم عند نهايات الجمل.",
      placeholder: "الصق النص الكامل أو اكتبه هنا…",
      statsSegments: "مقطع",
      statsReady: "جاهز",
      statsChars: "حرف",
      statsRuntime: "≈ {minutes} دقيقة",
      generateAll: "توليد المقاطع الناقصة",
      stop: "إيقاف",
      join: "دمج في تسجيل واحد",
      joining: "جارٍ الدمج…",
      joinHint: "يجب أن تكون كل المقاطع جاهزة قبل الدمج.",
      joined: "دُمجت المقاطع ({count}) في تسجيل واحد مدته {duration}، وهو الآن في المشغّل وفي التسجيلات.",
      quotaNote: "مفاتيح Gemini المجانية تسمح بنحو 3 طلبات في الدقيقة، لذلك ينتظر الاستوديو تلقائياً بين المقاطع عند الحاجة.",
      segment: "مقطع",
      statusPending: "لم يُولَّد",
      statusGenerating: "جارٍ التوليد…",
      statusWaiting: "انتظار {seconds} ث (الحصة)",
      statusReady: "جاهز",
      statusError: "فشل",
      play: "تشغيل المقطع",
      stopPlay: "إيقاف المقطع",
      regenerate: "إعادة توليد هذا المقطع",
      tooLong: "المشروع تجاوز {max} حرف؛ اختصره أو قسّمه إلى مشروعين.",
      empty: "أضف نصاً في الأعلى لتظهر مقاطعه.",
      dailyStop: "توقف التوليد: تم بلوغ حد اليوم.",
      takeTitlePrefix: "مشروع",
    },
    convert: {
      button: "حوّل إلى خرطومي",
      working: "جاري التحويل…",
      suggestCues: "اقترح مؤثرات",
      suggestCuesHint: "يسمح للنموذج بإضافة مؤثرَين كحد أقصى حيث يكون ذلك طبيعياً",
      reviewTitle: "راجع النسخة الخرطومية",
      reviewHint: "عدّل النتيجة إن احتجت، ثم اضغط «تطبيق» لتحل محل نصك.",
      original: "النص الأصلي",
      converted: "النسخة الخرطومية",
      apply: "تطبيق",
      cancel: "إلغاء",
      missingTags: "حذف النموذج هذه المؤثرات: {tags}",
      modelUsed: "النموذج: {model}",
      failed: "تعذّر على النموذج تحويل النص الآن. حاول مرة أخرى بعد قليل.",
      tooLong: "النص أطول من أن يُحوَّل دفعة واحدة (الحد 6000 حرف).",
    },
  },
};
