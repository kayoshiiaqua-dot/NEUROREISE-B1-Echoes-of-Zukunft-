
export const CITIES = {
  berlin: {
    name: "Berlin · Neo-Brandenburg",
    subtitle: "Hauptstadt der Zukunfts-Sprache",
    skyColor: 0x162b45,
    color: 0x38bdf8,
    boss: {
      name: "Chronos-Archivar",
      title: "Wächter der Berliner Grammatik",
      hp: 100
    },
    npcs: [
      {
        id: "mira",
        name: "Dr. Mira",
        role: "Linguistin",
        pos: [-6.5, 0, 6.5],
        tab: "lesen",
        dialog: "Willkommen in Berlin! Lies die Zukunftsberichte aufmerksam, um das B1-Niveau zu meistern.",
        transId: "Selamat datang di Berlin! Bacalah laporan masa depan dengan saksama untuk menguasai level B1.",
        transEn: "Welcome to Berlin! Read the future reports carefully to master B1 level."
      },
      {
        id: "jonas",
        name: "Jonas",
        role: "Stadtguide",
        pos: [6.5, 0, 6.5],
        tab: "wortschatz",
        dialog: "Im Hauptbahnhof kannst du den Schnellzug in alle sechs deutschen Städte nehmen!",
        transId: "Di Stasiun Utama kamu bisa naik kereta cepat ke seluruh enam kota di Jerman!",
        transEn: "At the Central Station you can take the express train to all six German cities!"
      }
    ]
  },

  frankfurt: {
    name: "Frankfurt · Main-Skyline",
    subtitle: "Zentrum für Wirtschaft & Kommunikation",
    skyColor: 0x1e293b,
    color: 0xf59e0b,
    boss: {
      name: "Syntax-Titan",
      title: "Meister der Nebensätze",
      hp: 110
    },
    npcs: [
      {
        id: "amelie",
        name: "Amelie",
        role: "Bankerin",
        pos: [-6.5, 0, 6.5],
        tab: "grammatik",
        dialog: "In Frankfurt sind präzise Nebensätze mit 'weil', 'obwohl' und 'damit' sehr wichtig.",
        transId: "Di Frankfurt, anak kalimat yang tepat dengan 'weil', 'obwohl', dan 'damit' sangat penting.",
        transEn: "In Frankfurt, precise subordinate clauses with 'weil', 'obwohl', and 'damit' are very important."
      },
      {
        id: "viktor",
        name: "Viktor",
        role: "Analyst",
        pos: [6.5, 0, 6.5],
        tab: "hoeren",
        dialog: "Hör genau hin, wenn wir über Arbeitswelt und Digitalisierung diskutieren!",
        transId: "Dengarkan baik-baik saat kita berdiskusi tentang dunia kerja dan digitalisasi!",
        transEn: "Listen carefully when we discuss the working world and digitalization!"
      }
    ]
  },

  freiburg: {
    name: "Freiburg · Schwarzwald-Solar",
    subtitle: "Grüne Öko-Metropole der Zukunft",
    skyColor: 0x143326,
    color: 0x4ade80,
    boss: {
      name: "Flora-Golem",
      title: "Hüter des Umwelt-Wortschatzes",
      hp: 115
    },
    npcs: [
      {
        id: "emma",
        name: "Emma",
        role: "Ökologin",
        pos: [-6.5, 0, 6.5],
        tab: "lesen",
        dialog: "Freiburg nutzt Solarenergie für alle Gebäude. Umwelt und Klima sind wichtige B1-Themen!",
        transId: "Freiburg menggunakan energi surya untuk semua gedung. Lingkungan dan iklim adalah topik penting B1!",
        transEn: "Freiburg uses solar energy for all buildings. Environment and climate are important B1 topics!"
      },
      {
        id: "noahstein",
        name: "Herr Stein",
        role: "Botaniker",
        pos: [6.5, 0, 6.5],
        tab: "sprechen",
        dialog: "Übe hier, deine eigene Meinung über Nachhaltigkeit klar zu formulieren.",
        transId: "Berlatihlah di sini untuk merumuskan pendapatmu sendiri tentang keberlanjutan dengan jelas.",
        transEn: "Practice here to formulate your own opinion on sustainability clearly."
      }
    ]
  },

  hamburg: {
    name: "Hamburg · Cyber-Hafen",
    subtitle: "Tor zur Welt & Medienzentrum",
    skyColor: 0x0f2942,
    color: 0x60a5fa,
    boss: {
      name: "Leviathan-Korsar",
      title: "Kapitän der Redewendungen",
      hp: 120
    },
    npcs: [
      {
        id: "erik",
        name: "Kapitän Erik",
        role: "Hafenmeister",
        pos: [-6.5, 0, 6.5],
        tab: "hoeren",
        dialog: "Moin! Im Hamburger Hafen kommen Nachrichten aus der ganzen Welt zusammen.",
        transId: "Halo! Di Pelabuhan Hamburg berkumpul berita dari seluruh dunia.",
        transEn: "Ahoy! At the Port of Hamburg, news from all over the world comes together."
      },
      {
        id: "mila",
        name: "Mila",
        role: "Journalistin",
        pos: [6.5, 0, 6.5],
        tab: "schreiben",
        dialog: "Schreibe einen überzeugenden Leserbrief oder eine E-Mail im B1-Stil!",
        transId: "Tulislah surat pembaca atau email yang meyakinkan dengan gaya B1!",
        transEn: "Write a convincing letter to the editor or an email in B1 style!"
      }
    ]
  },

  koeln: {
    name: "Köln · Rhein-Holo-Dom",
    subtitle: "Kultur, Kunst & Rheinische Lebensfreude",
    skyColor: 0x2e1a47,
    color: 0xc084fc,
    boss: {
      name: "Dom-Phantom",
      title: "Illusionist der Konjunktiv-II-Formen",
      hp: 125
    },
    npcs: [
      {
        id: "clara",
        name: "Clara",
        role: "Kuratorin",
        pos: [-6.5, 0, 6.5],
        tab: "grammatik",
        dialog: "Was würdest du tun, wenn du durch die Zeit reisen könntest? Übe den Konjunktiv II!",
        transId: "Apa yang akan kamu lakukan jika kamu bisa menjelajah waktu? Latih Konjunktiv II!",
        transEn: "What would you do if you could travel through time? Practice Subjunctive II!"
      },
      {
        id: "felix",
        name: "Felix",
        role: "Musiker",
        pos: [6.5, 0, 6.5],
        tab: "sprechen",
        dialog: "In Köln sprechen wir offen und freundlich miteinander. Trau dich!",
        transId: "Di Köln kami berbicara secara terbuka dan ramah satu sama lain. Beranikan dirimu!",
        transEn: "In Cologne we speak openly and kindly with one another. Be brave!"
      }
    ]
  },

  muenchen: {
    name: "München · Alpen-Nexus",
    subtitle: "Hightech, Forschung & Tradition",
    skyColor: 0x172554,
    color: 0xfacc15,
    boss: {
      name: "Alpen-Kaiser",
      title: "Endgegner von Neuroreise B1",
      hp: 140
    },
    npcs: [
      {
        id: "leon",
        name: "Prof. Leon",
        role: "Robotiker",
        pos: [-6.5, 0, 6.5],
        tab: "wortschatz",
        dialog: "Servus! Hier in München verbinden wir Tradition mit künstlicher Intelligenz.",
        transId: "Halo! Di sini di München kami menggabungkan tradisi dengan kecerdasan buatan.",
        transEn: "Hello! Here in Munich we combine tradition with artificial intelligence."
      },
      {
        id: "sophie",
        name: "Sophie",
        role: "Prüferin",
        pos: [6.5, 0, 6.5],
        tab: "schreiben",
        dialog: "Du bist bereit für das Finale! Zeige dein bestes Deutsch auf B1-Niveau.",
        transId: "Kamu sudah siap untuk babak final! Tunjukkan bahasa Jerman terbaikmu di level B1.",
        transEn: "You are ready for the finale! Show your best German at B1 level."
      }
    ]
  }
};

const RAW_TABS = {
  lesen: {
    title: "📖 Lesen (Membaca)",
    article: "Leben und Arbeiten in der Zukunftsstadt (B1)\n\nImmer mehr Menschen in Deutschland entscheiden sich dafür, in modernen Zukunftsstädten wie Berlin oder Freiburg zu leben. Obwohl viele Arbeitnehmer heute im Homeoffice arbeiten, bleiben persönliche Begegnungen im Büro und im Café wichtig. Öffentliche Verkehrsmittel wie Schnellzüge verbinden die Regionen umweltfreundlich, sodass immer weniger Bewohner ein eigenes Auto benötigen.",
    topics: [
      [
        "Warum brauchen viele Bewohner in der Zukunftsstadt kein eigenes Auto mehr?",
        [
          "Weil öffentliche Verkehrsmittel die Regionen gut verbinden.",
          "Weil Autos in Deutschland verboten sind.",
          "Weil niemand mehr reisen möchte."
        ],
        0,
        "Im Text steht: 'sodass immer weniger Bewohner ein eigenes Auto benötigen'."
      ],
      [
        "Was bleibt laut dem Text trotz Homeoffice wichtig?",
        [
          "Persönliche Begegnungen im Büro und im Café.",
          "Jeden Tag acht Stunden im Stau zu stehen.",
          "Nur noch online einzukaufen."
        ],
        0,
        "Der Text betont persönliche Begegnungen trotz Homeoffice."
      ],
      [
        "Welche Städte werden im Text als Beispiele genannt?",
        ["Berlin und Freiburg", "Wien und Zürich", "Madrid und Rom"],
        0,
        "Im ersten Satz werden Berlin und Freiburg erwähnt."
      ],
      [
        "Welcher Konnektor drückt im Text einen Gegensatz aus?",
        ["Obwohl", "Sodass", "Wie"],
        0,
        "'Obwohl' leitet einen konzessiven Nebensatz (Gegensatz) ein."
      ],
      [
        "Wie werden die öffentlichen Verkehrsmittel beschrieben?",
        ["Als umweltfreundlich", "Als sehr langsam", "Als extrem teuer"],
        0,
        "Im Text heißt es: 'verbinden die Regionen umweltfreundlich'."
      ]
    ]
  },

  hoeren: {
    title: "🎧 Hören (Mendengarkan)",
    article: "Durchsage am Hauptbahnhof Berlin (B1)\n\n„Meine Damen und Herren, bitte beachten Sie: Der ICE 574 nach Frankfurt am Main und München fährt heute nicht von Gleis 4, sondern von Gleis 9 ab. Außerdem hat der Zug wegen einer Baustelle voraussichtlich 15 Minuten Verspätung. Wir bitten um Ihr Verständnis.“",
    topics: [
      [
        "Von welchem Gleis fährt der ICE 574 heute ab?",
        ["Von Gleis 9", "Von Gleis 4", "Von Gleis 15"],
        0,
        "Der Zug fährt heute von Gleis 9 statt Gleis 4 ab."
      ],
      [
        "Warum hat der Zug Verspätung?",
        ["Wegen einer Baustelle", "Wegen eines Unwetters", "Wegen eines Streiks"],
        0,
        "Grund ist eine Baustelle."
      ],
      [
        "Wie groß ist die voraussichtliche Verspätung?",
        ["15 Minuten", "4 Minuten", "50 Minuten"],
        0,
        "Es werden 15 Minuten Verspätung angekündigt."
      ],
      [
        "Wohin fährt der ICE 574?",
        [
          "Nach Frankfurt am Main und München",
          "Nach Hamburg und Kiel",
          "Nach Dresden und Leipzig"
        ],
        0,
        "Die Zielorte sind Frankfurt am Main und München."
      ],
      [
        "Was bedeutet 'voraussichtlich' in diesem Kontext?",
        [
          "Wahrscheinlich / nach aktueller Planung",
          "Auf keinen Fall",
          "Gestern Abend"
        ],
        0,
        "'Voraussichtlich' bedeutet wahrscheinlich."
      ]
    ]
  },

  grammatik: {
    title: "⚙ Grammatik (Tata Bahasa)",
    article: "B1-Grammatikfokus: Nebensätze, Passiv & Konjunktiv II\n\n1. Kausal (weil / da): Verb steht am Ende.\n2. Konzessiv (obwohl): drückt einen Widerspruch aus.\n3. Final (um ... zu / damit): drückt ein Ziel aus.\n4. Konjunktiv II (würde / hätte / wäre): höfliche Bitten und irreale Wünsche.",
    topics: [
      [
        "Ich lerne intensiv Deutsch, ___ ich in Deutschland studieren möchte.",
        ["weil", "denn", "aber"],
        0,
        "Nach 'weil' steht das konjugierte Verb 'möchte' am Satzende."
      ],
      [
        "___ es stark regnet, gehen wir im Stadtpark spazieren.",
        ["Obwohl", "Deshalb", "Trotzdem"],
        0,
        "'Obwohl' leitet einen Nebensatz mit Verb am Ende ein."
      ],
      [
        "Sie fährt nach München, ___ ihre Großeltern zu besuchen.",
        ["um", "damit", "weil"],
        0,
        "Bei gleichem Subjekt verwendet man die Infinitivkonstruktion 'um ... zu'."
      ],
      [
        "Wenn ich mehr Zeit ___, würde ich alle sechs Städte besuchen.",
        ["hätte", "habe", "hatte"],
        0,
        "Für irreale Bedingungen in der Gegenwart nutzt man den Konjunktiv II ('hätte')."
      ],
      [
        "Der Brief ___ gestern von der Sekretärin geschrieben.",
        ["wurde", "wird", "worden"],
        0,
        "Präteritum Passiv von 'schreiben' lautet 'wurde geschrieben'."
      ]
    ]
  },

  wortschatz: {
    title: "💎 Wortschatz (Kosakata)",
    article: "Wichtiger B1-Wortschatz: Beruf, Umwelt & Alltag\n\n• die Bewerbung (lamaran kerja) • die Erfahrung (pengalaman)\n• die Umweltfreundlichkeit (ramah lingkungan) • die Voraussetzung (persyaratan)\n• vereinbaren (menyepakati) • sich bewerben um (melamar untuk)",
    topics: [
      [
        "Welches Wort passt? 'Ich möchte einen Termin beim Arzt ___.'",
        ["vereinbaren", "verlieren", "verbieten"],
        0,
        "'Einen Termin vereinbaren' ist eine feste Nomen-Verb-Verbindung."
      ],
      [
        "Was bedeutet 'die Voraussetzung'?",
        ["Eine notwendige Bedingung", "Ein Urlaubsort", "Ein Fahrschein"],
        0,
        "Voraussetzung = syarat / kondisi yang diperlukan."
      ],
      [
        "Welche Präposition gehört zu 'sich bewerben ___ eine Stelle'?",
        ["um", "auf", "mit"],
        0,
        "Die korrekte Wendung lautet: 'sich um eine Stelle bewerben'."
      ],
      [
        "Was ist das Gegenteil von 'Vorteil'?",
        ["Nachteil", "Auftrag", "Beitrag"],
        0,
        "Vorteil (keuntungan) ↔ Nachteil (kerugian)."
      ],
      [
        "Welches Adjektiv beschreibt einen Zug, der wenig CO2 verursacht?",
        ["umweltfreundlich", "unpünktlich", "gefährlich"],
        0,
        "Umweltfreundlich bedeutet schonend für die Natur."
      ]
    ]
  },

  sprechen: {
    title: "🗣 Sprechen (Berbicara)",
    article: "Redemittel für die B1-Prüfung (Meinung äußern & Planen)\n\n• Meiner Meinung nach ist es sehr wichtig, dass...\n• Ich bin davon überzeugt, dass...\n• Einerseits..., andererseits...\n• Was hältst du davon, wenn wir zusammen lernen?",
    topics: [
      [
        "Wie leitet man höflich seine eigene Meinung ein?",
        [
          "Meiner Meinung nach...",
          "Du musst sofort...",
          "Das ist völlig egal..."
        ],
        0,
        "'Meiner Meinung nach' ist ein klassisches B1-Redemittel."
      ],
      [
        "Wie reagiert man positiv auf einen Vorschlag?",
        [
          "Das ist eine ausgezeichnete Idee!",
          "Nein, niemals!",
          "Ich verstehe kein Wort."
        ],
        0,
        "Damit stimmt man einem Vorschlag höflich zu."
      ],
      [
        "Welches Redemittel zeigt Vor- und Nachteile gleichzeitig?",
        [
          "Einerseits..., andererseits...",
          "Entweder..., oder...",
          "Weder..., noch..."
        ],
        0,
        "'Einerseits..., andererseits...' wägt zwei Aspekte ab."
      ],
      [
        "Wie bittet man einen Gesprächspartner um seine Meinung?",
        [
          "Wie denkst du darüber?",
          "Gib mir das Buch!",
          "Warum bist du hier?"
        ],
        0,
        "Eine offene, höfliche Frage nach der Meinung."
      ],
      [
        "Wie beendet man eine Präsentation auf B1-Niveau?",
        [
          "Vielen Dank für Ihre Aufmerksamkeit!",
          "Fertig, tschüss.",
          "Ich weiß nichts mehr."
        ],
        0,
        "Standardformel am Ende eines Vortrags."
      ]
    ]
  },

  schreiben: {
    title: "✍ Schreiben (Menulis)",
    article: "B1-Schreibtraining: E-Mail & Meinungsäußerung\n\nAchte beim Schreiben auf:\n1. Passende Anrede ('Sehr geehrte Damen und Herren,' oder 'Liebe/r ...')\n2. Logische Struktur mit Konnektoren (weil, obwohl, deshalb, außerdem)\n3. Passenden Schlussgruß ('Mit freundlichen Grüßen').",
    topics: [
      [
        "Welche Anrede passt in einer formellen E-Mail?",
        [
          "Sehr geehrte Damen und Herren,",
          "Hey Leute,",
          "Hallo du,"
        ],
        0,
        "Formelle Anrede im Beruf und bei Behörden."
      ],
      [
        "Welcher Schlussgruß passt zu einer formellen E-Mail?",
        [
          "Mit freundlichen Grüßen",
          "Bis später Kumpel",
          "Dein bester Freund"
        ],
        0,
        "Formeller Abschiedsgruß."
      ]
    ]
  }
};

const STAGES = [
  ["Stufe 1 · Grundlagen", "Im Basiskontext des Alltags: "],
  ["Stufe 1 · Basiswissen", "Für das grundlegende Sprachverständnis: "],
  ["Stufe 2 · Alltag & Beruf", "In einer Situation im Beruf oder Studium: "],
  ["Stufe 2 · Kommunikation", "Im Gespräch mit Kollegen oder Lernpartnern: "],
  ["Stufe 2 · Praxisbezug", "Bei der praktischen Anwendung im Alltag: "],
  ["Stufe 3 · Analyse", "Bei genauer Betrachtung der Sprachstruktur: "],
  ["Stufe 3 · Argumentation", "In einer Diskussion auf B1-Niveau: "],
  ["Stufe 3 · Prüfungsfokus", "In einer typischen B1-Prüfungsaufgabe: "],
  ["Stufe 3 · Experten-Check", "Für fortgeschrittene B1-Lernende: "],
  ["Stufe 3 · Meisterprüfung", "Als abschließende Vertiefungsfrage: "]
];

export const CURRICULUM = {};

for (const [k, tab] of Object.entries(RAW_TABS)) {
  const questions = [];
  let id = 1;

  for (const [tag, prefix] of STAGES) {
    for (const [q, ans, corr, expl] of tab.topics) {
      questions.push({
        id: id++,
        tag,
        question: `[${tag}]${prefix}${q}`,
        answers: ans,
        correct: corr,
        explanation: `Erklärung (B1): ${expl} (${tag}, Frage${id - 1}).`
      });
    }
  }

  CURRICULUM[k] = {
    ...tab,
    wordCount: tab.article.split(/\s+/).length,
    questions
  };
}

export const MAIN_QUESTS = [
  {
    id: 1,
    title: "Mission I: Das Erwachen in Berlin",
    desc: "Löse mindestens 5 B1-Fragen und besiege den Boss in Berlin.",
    reqQuizzes: 5,
    reqBosses: 1,
    rewardXp: 120
  },
  {
    id: 2,
    title: "Mission II: Stimmen der Zukunft",
    desc: "Erreiche 15 gelöste B1-Fragen und besiege 2 Stadt-Bosse.",
    reqQuizzes: 15,
    reqBosses: 2,
    rewardXp: 180
  },
  {
    id: 3,
    title: "Mission III: Die Kunst der eigenen Worte",
    desc: "Bestehe die Schreibprüfung, löse 25 Fragen & besiege 4 Bosse.",
    reqQuizzes: 25,
    reqBosses: 4,
    rewardXp: 250
  },
  {
    id: 4,
    title: "Mission IV: Meister von Neuroreise B1",
    desc: "Löse 35+ B1-Fragen und besiege alle 6 Stadt-Bosse!",
    reqQuizzes: 35,
    reqBosses: 6,
    rewardXp: 500
  }
];