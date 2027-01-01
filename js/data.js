/**
 * Railent Dataset — Train metadata & station-centric route data keyed by station_code.
 */
(function (global) {
  'use strict';

  const STATIONS_12343 = {
    SDAH: {
      code: 'SDAH',
      name: 'Sealdah',
      state: 'West Bengal',
      km: 0,
      lat: 22.5649,
      lng: 88.3709,
      isHalt: true,
      platform: '14',
      arrival: 'Origin',
      departure: '22:15',
      haltDay: 1,
      badgeTitle: 'Eastern Terminus Seal',
      badgeColor: '#2E9E5B',
      tagline: 'Sealdah Terminus',
      trivia: {
        question: 'Which historic railway originally opened Sealdah station in 1862 to link Kolkata with Kushtia?',
        options: [
          'Eastern Bengal Railway',
          'Great Indian Peninsula Railway',
          'Assam Bengal Railway',
          'Oudh and Rohilkhand Railway'
        ],
        correctIndex: 0,
        factBlurb: 'Sealdah was inaugurated in 1862 as the Calcutta terminus of the Eastern Bengal Railway and remains one of India’s busiest terminals.'
      }
    },
    BWN: {
      code: 'BWN',
      name: 'Barddhaman Jn',
      state: 'West Bengal',
      km: 102,
      lat: 23.2519,
      lng: 87.8706,
      isHalt: true,
      platform: '1',
      arrival: '23:25',
      departure: '23:27',
      haltDay: 1,
      badgeTitle: 'Royal Sweet Seal',
      badgeColor: '#F59E0B',
      tagline: 'Sweet Capital (GI Mihidana & Sitabhog)',
      trivia: {
        question: 'Barddhaman holds GI tags for two iconic Bengali sweets crafted over a century ago. Which pair are they?',
        options: [
          'Rasmalai & Chamcham',
          'Mihidana & Sitabhog',
          'Langcha & Pantua',
          'Sandesh & Mishti Doi'
        ],
        correctIndex: 1,
        factBlurb: 'Mihidana and Sitabhog were perfected in Barddhaman in 1904 by Bhairab Chandra Nag and earned GI status in 2017.'
      }
    },
    BHP: {
      code: 'BHP',
      name: 'Bolpur Shantiniketan',
      state: 'West Bengal',
      km: 154,
      lat: 23.6694,
      lng: 87.6844,
      isHalt: true,
      platform: '1',
      arrival: '00:20',
      departure: '00:23',
      haltDay: 2,
      badgeTitle: 'Tagore Heritage Seal',
      badgeColor: '#60A5FA',
      tagline: 'Land of Tagore (UNESCO Heritage)',
      trivia: {
        question: 'Which university founded by Rabindranath Tagore in Shantiniketan earned UNESCO World Heritage status in 2023?',
        options: [
          'Nalanda Mahavihara',
          'Visva-Bharati University',
          'Presidency College',
          'Jadavpur University'
        ],
        correctIndex: 1,
        factBlurb: 'Shantiniketan, home to Rabindranath Tagore’s open-air ashram school and Visva-Bharati, was inscribed as a UNESCO World Heritage Site in 2023.'
      }
    },
    RPH: {
      code: 'RPH',
      name: 'Rampur Hat',
      state: 'West Bengal',
      km: 215,
      lat: 24.1695,
      lng: 87.7810,
      isHalt: false,
      platform: null,
      arrival: '01:28',
      departure: '01:28',
      haltDay: 2,
      badgeTitle: 'Terracotta Trail Seal',
      badgeColor: '#94A3B8',
      tagline: 'Terracotta & Tarapith',
      trivia: {
        question: 'Rampurhat in Birbhum district is the primary rail gateway to which renowned Shakti Peetha temple town?',
        options: [
          'Kalighat',
          'Tarapith',
          'Kamakhya',
          'Dakshineswar'
        ],
        correctIndex: 1,
        factBlurb: 'Located along the Dwarka River near Rampurhat, Tarapith is famous for its terracotta-adorned temple and Tantric heritage.'
      }
    },
    NFK: {
      code: 'NFK',
      name: 'New Farakka Jn',
      state: 'West Bengal',
      km: 301,
      lat: 24.8035,
      lng: 87.9108,
      isHalt: false,
      platform: null,
      arrival: '03:02',
      departure: '03:02',
      haltDay: 2,
      badgeTitle: 'Ganga Barrage Seal',
      badgeColor: '#38BDF8',
      tagline: 'Farakka Barrage',
      trivia: {
        question: 'Trains crossing just past New Farakka Jn traverse a 2.2 km rail-cum-road barrage over which major river?',
        options: [
          'Brahmaputra River',
          'Teesta River',
          'Ganga River',
          'Damodar River'
        ],
        correctIndex: 2,
        factBlurb: 'Opened in the 1970s, the Farakka Barrage carries rail and road traffic across the Ganga, linking South Bengal with North Bengal.'
      }
    },
    MLDT: {
      code: 'MLDT',
      name: 'Malda Town',
      state: 'West Bengal',
      km: 338,
      lat: 25.0029,
      lng: 88.1333,
      isHalt: true,
      platform: '4',
      arrival: '04:05',
      departure: '04:15',
      haltDay: 2,
      badgeTitle: 'Fazli Mango Seal',
      badgeColor: '#F59E0B',
      tagline: 'Mango Capital (GI Fazli Mango)',
      trivia: {
        question: 'Malda is celebrated across India for which GI-tagged summer fruit cultivar?',
        options: [
          'Fazli Mango',
          'Alphonso Mango',
          'Darjeeling Mandarin',
          'Nagpur Orange'
        ],
        correctIndex: 0,
        factBlurb: 'Malda’s giant Fazli mangoes—alongside Lakshmanbhog and Himsagar—carry official Geographical Indication protection.'
      }
    },
    BOE: {
      code: 'BOE',
      name: 'Barsoi Jn',
      state: 'Bihar',
      km: 426,
      lat: 25.6309,
      lng: 87.9347,
      isHalt: false,
      platform: null,
      arrival: '05:28',
      departure: '05:28',
      haltDay: 2,
      badgeTitle: 'Seemanchal Junction Seal',
      badgeColor: '#94A3B8',
      tagline: 'Seemanchal Gateway',
      trivia: {
        question: 'Barsoi Junction sits in Katihar district in eastern Bihar, a cultural corridor commonly known as what?',
        options: [
          'Magadh',
          'Seemanchal',
          'Bhojpur',
          'Bundelkhand'
        ],
        correctIndex: 1,
        factBlurb: 'Barsoi lies in Bihar’s Seemanchal region, connecting trunk routes toward Katihar, Radhikapur, and New Jalpaiguri.'
      }
    },
    KNE: {
      code: 'KNE',
      name: 'Kishanganj',
      state: 'Bihar',
      km: 486,
      lat: 26.0977,
      lng: 87.9437,
      isHalt: true,
      platform: '1',
      arrival: '06:20',
      departure: '06:22',
      haltDay: 2,
      badgeTitle: 'Bihar Tea Belt Seal',
      badgeColor: '#22C55E',
      tagline: "Bihar's Tea Belt",
      trivia: {
        question: 'Kishanganj stands out in Bihar as the state’s primary producer of which plantation crop?',
        options: [
          'Coffee',
          'Tea',
          'Cardamom',
          'Rubber'
        ],
        correctIndex: 1,
        factBlurb: 'Thanks to high rainfall and proximity to the Terai foothills, Kishanganj is Bihar’s thriving tea-growing hub.'
      }
    },
    NJP: {
      code: 'NJP',
      name: 'New Jalpaiguri Jn',
      state: 'West Bengal',
      km: 573,
      lat: 26.6836,
      lng: 88.4437,
      isHalt: true,
      platform: '—',
      arrival: '07:45',
      departure: '08:00',
      haltDay: 2,
      badgeTitle: 'Toy Train Gateway Seal',
      badgeColor: '#3B82F6',
      tagline: 'Gateway to Northeast (DHR Toy Train)',
      trivia: {
        question: 'Which narrow-gauge UNESCO World Heritage mountain railway originates right from New Jalpaiguri (NJP)?',
        options: [
          'Kalka–Shimla Railway',
          'Nilgiri Mountain Railway',
          'Darjeeling Himalayan Railway',
          'Matheran Hill Railway'
        ],
        correctIndex: 2,
        factBlurb: 'The 2-ft gauge Darjeeling Himalayan Railway climbs from NJP in the plains up to 2,258 m at Ghum and onward to Darjeeling.'
      }
    },
    JPG: {
      code: 'JPG',
      name: 'Jalpaiguri',
      state: 'West Bengal',
      km: 608,
      lat: 26.5240,
      lng: 88.7267,
      isHalt: true,
      platform: '1',
      arrival: '08:45',
      departure: '08:47',
      haltDay: 2,
      badgeTitle: 'Dooars Gateway Seal',
      badgeColor: '#2E9E5B',
      tagline: 'Dooars Gateway',
      trivia: {
        question: 'Jalpaiguri Town lies along the banks of which fast-flowing Himalayan river of North Bengal?',
        options: [
          'Teesta River',
          'Mahanadi River',
          'Kaveri River',
          'Subarnarekha River'
        ],
        correctIndex: 0,
        factBlurb: 'Set beside the Teesta River, Jalpaiguri is the historic administrative heart of the lush Dooars tea and forest belt.'
      }
    },
    HDB: {
      code: 'HDB',
      name: 'Haldibari',
      state: 'West Bengal',
      km: 630,
      lat: 26.3324,
      lng: 88.7697,
      isHalt: true,
      platform: '1',
      arrival: '09:40',
      departure: 'Destination',
      haltDay: 2,
      badgeTitle: 'Border Terminus Seal',
      badgeColor: '#EF4444',
      tagline: 'Border Terminus',
      trivia: {
        question: 'The historic cross-border rail link revived from Haldibari connects India directly with which station in Bangladesh?',
        options: [
          'Benapole',
          'Chilahati',
          'Akhaura',
          'Gede'
        ],
        correctIndex: 1,
        factBlurb: 'Re-opened after 55 years in 2020, the Haldibari–Chilahati rail link restores the pre-1965 Siliguri–Kolkata broad-gauge corridor.'
      }
    }
  };

  const STATIONS_12377 = {
    SDAH: { ...STATIONS_12343.SDAH },
    BWN: { ...STATIONS_12343.BWN, arrival: '00:25', departure: '00:27', haltDay: 2 },
    MLDT: { ...STATIONS_12343.MLDT, arrival: '04:25', departure: '04:35', haltDay: 2 },
    NJP: { ...STATIONS_12343.NJP, arrival: '08:15', departure: '08:25', haltDay: 2 },
    JPE: {
      code: 'JPE',
      name: 'Jalpaiguri Road',
      state: 'West Bengal',
      km: 606,
      lat: 26.5554,
      lng: 88.7115,
      isHalt: true,
      platform: '1',
      arrival: '09:05',
      departure: '09:07',
      haltDay: 2,
      badgeTitle: 'Dooars Express Seal',
      badgeColor: '#2E9E5B',
      tagline: 'New Jalpaiguri–Alipurduar Corridor',
      trivia: {
        question: 'Padatik Express continues beyond New Jalpaiguri along the Dooars foothills toward which terminal district?',
        options: ['Alipurduar', 'Cooch Behar', 'Malda', 'Purulia'],
        correctIndex: 0,
        factBlurb: 'Padatik Express serves North Bengal’s Dooars corridor through Jalpaiguri Road up to New Alipurduar.'
      }
    }
  };

  const STATIONS_12041 = {
    HWH: {
      code: 'HWH',
      name: 'Howrah Jn',
      state: 'West Bengal',
      km: 0,
      lat: 22.5839,
      lng: 88.3426,
      isHalt: true,
      platform: '9',
      arrival: 'Origin',
      departure: '14:25',
      haltDay: 1,
      badgeTitle: 'Howrah Terminus Seal',
      badgeColor: '#3B82F6',
      tagline: 'Oldest & Largest Rail Complex',
      trivia: {
        question: 'With 23 platforms, Howrah Junction sits on the west bank of which river?',
        options: ['Hooghly River', 'Rupnarayan River', 'Subarnarekha', 'Torsa River'],
        correctIndex: 0,
        factBlurb: 'Opened in 1854, Howrah Junction across the Hooghly River from Kolkata handles over a million passengers daily.'
      }
    },
    BWN: { ...STATIONS_12343.BWN, km: 95, arrival: '15:32', departure: '15:34', haltDay: 1 },
    MLDT: { ...STATIONS_12343.MLDT, km: 330, arrival: '18:55', departure: '19:00', haltDay: 1 },
    KNE: { ...STATIONS_12343.KNE, km: 478, arrival: '20:55', departure: '20:57', haltDay: 1 },
    NJP: {
      ...STATIONS_12343.NJP,
      km: 565,
      arrival: '22:35',
      departure: 'Destination',
      haltDay: 1
    }
  };

  const TRAINS = {
    '12343': {
      number: '12343',
      name: 'Darjeeling Mail',
      shortRoute: 'SDAH - JPG / HDB',
      originCode: 'SDAH',
      destCode: 'HDB',
      originDep: '22:15',
      totalKm: 630,
      isFeaturedDemo: true,
      stationOrder: ['SDAH', 'BWN', 'BHP', 'RPH', 'NFK', 'MLDT', 'BOE', 'KNE', 'NJP', 'JPG', 'HDB'],
      stationsByCode: STATIONS_12343
    },
    '12377': {
      number: '12377',
      name: 'Padatik Express',
      shortRoute: 'SDAH - JPE',
      originCode: 'SDAH',
      destCode: 'JPE',
      originDep: '23:20',
      totalKm: 606,
      isFeaturedDemo: false,
      stationOrder: ['SDAH', 'BWN', 'MLDT', 'NJP', 'JPE'],
      stationsByCode: STATIONS_12377
    },
    '12041': {
      number: '12041',
      name: 'Shatabdi Express',
      shortRoute: 'HWH - NJP',
      originCode: 'HWH',
      destCode: 'NJP',
      originDep: '14:25',
      totalKm: 565,
      isFeaturedDemo: false,
      stationOrder: ['HWH', 'BWN', 'MLDT', 'KNE', 'NJP'],
      stationsByCode: STATIONS_12041
    }
  };

  const QUICK_TRAIN_IDS = ['12343', '12377', '12041'];

  function getOrderedStations(trainNumber) {
    const train = TRAINS[trainNumber] || TRAINS['12343'];
    return train.stationOrder.map((code) => train.stationsByCode[code]);
  }

  global.RailentData = {
    TRAINS,
    QUICK_TRAIN_IDS,
    STATIONS_12343,
    getOrderedStations
  };
})(window);
