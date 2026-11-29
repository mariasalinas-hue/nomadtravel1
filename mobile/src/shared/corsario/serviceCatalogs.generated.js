// ⚠️ ARCHIVO GENERADO — no editar a mano.
// Origen: src/components/soldtrips/ServiceForm.jsx (CRM de escritorio)
// Regenerar con: npm run mobile:sync-shared

export const SERVICE_TYPES = [
  { value: 'hotel', label: 'Hotel' },
  { value: 'vuelo', label: 'Vuelo' },
  { value: 'traslado', label: 'Traslado' },
  { value: 'tour', label: 'Tour' },
  { value: 'crucero', label: 'Crucero' },
  { value: 'tren', label: 'Tren' },
  { value: 'dmc', label: 'DMC' },
  { value: 'otro', label: 'Otro' }
];

export const MEAL_PLANS = [
  { value: 'solo_habitacion', label: 'Solo Habitación' },
  { value: 'desayuno', label: 'Desayuno Incluido' },
  { value: 'all_inclusive', label: 'All Inclusive' }
];

export const BOOKED_BY = [
  { value: 'montecito', label: 'Montecito' },
  { value: 'iata_nomad', label: 'Nomad' }
];

export const PAYMENT_TYPE = [
  { value: 'bruto', label: 'Bruto' },
  { value: 'neto', label: 'Neto' }
];

export const FLIGHT_CONSOLIDATORS = {
  montecito: [{ value: 'ytc', label: 'YTC' }],
  iata_nomad: [
    { value: 'directo', label: 'Directo' },
    { value: 'ez_travel', label: 'EZ Travel' },
    { value: 'lozano_travel', label: 'Lozano Travel' },
    { value: 'consofly', label: 'Consofly' }
  ]
};

export const RESERVED_BY = [
  { value: 'virtuoso', label: 'Virtuoso' },
  { value: 'preferred_partner', label: 'Preferred Partner' },
  { value: 'tbo', label: 'TBO' },
  { value: 'expedia_taap', label: 'Expedia TAAP' },
  { value: 'ratehawk', label: 'RateHawk' },
  { value: 'tablet_hotels', label: 'Tablet Hotels' },
  { value: 'dmc', label: 'DMC' },
  { value: 'otro', label: 'Otro' }
];

export const AIRLINES = [
  'Aer Lingus', 'Aeroflot', 'Aerolineas Argentinas', 'Aeroméxico', 'Air Asia', 'Air Asia X',
  'Air Canada', 'Air Caraïbes', 'Air China', 'Air Europa', 'Air France', 'Air India',
  'Air India Express', 'Air Japan', 'Air Malta', 'Air New Zealand', 'Air Serbia',
  'Air Tahiti Nui', 'Air Transat', 'Alaska Airlines', 'Allegiant Air', 'American Airlines',
  'ANA – All Nippon Airways', 'Asiana Airlines', 'Austrian Airlines', 'Avianca',
  'Azul Brazilian Airlines', 'Batik Air', 'British Airways', 'Brussels Airlines',
  'Bulgaria Air', 'Cabo Verde Airlines', 'Cathay Pacific', 'Cebu Pacific', 'China Airlines',
  'China Eastern', 'China Southern', 'Condor', 'Copa Airlines', 'Corsair', 'Croatia Airlines',
  'Delta Air Lines', 'EasyJet', 'Edelweiss Air', 'EgyptAir', 'El Al', 'Emirates',
  'Ethiopian Airlines', 'Etihad Airways', 'Eurowings', 'EVA Air', 'Fiji Airways', 'Finnair',
  'Flair Airlines', 'FlyDubai', 'Frontier Airlines', 'Garuda Indonesia', 'Gol Linhas Aéreas',
  'Gulf Air', 'Hainan Airlines', 'Hawaiian Airlines', 'Iberia', 'Icelandair', 'IndiGo',
  'ITA Airways', 'Japan Airlines (JAL)', 'Jeju Air', 'JetBlue', 'Jetstar', 'KLM', 'Korean Air',
  'Kuwait Airways', 'La Compagnie', 'LATAM Airlines', 'Lion Air', 'LOT Polish Airlines',
  'Lufthansa', 'Luxair', 'Malaysia Airlines', 'Middle East Airlines (MEA)', 'Norwegian Air',
  'Oman Air', 'Philippine Airlines', 'Porter Airlines', 'Qantas', 'Qatar Airways',
  'Royal Air Maroc', 'Royal Brunei Airlines', 'Royal Jordanian', 'Ryanair', 'S7 Airlines',
  'Saudia', 'Scandinavian Airlines (SAS)', 'Scoot', 'Shenzhen Airlines', 'Singapore Airlines',
  'Sky Airline', 'South African Airways', 'Southwest Airlines', 'SpiceJet', 'Spirit Airlines',
  'SriLankan Airlines', 'Sun Country Airlines', 'Swiss International Air Lines', 'TAP Air Portugal',
  'TAROM', 'Thai Airways', 'Transavia', 'Turkish Airlines', 'United Airlines', 'Uzbekistan Airways',
  'VietJet Air', 'Vietnam Airlines', 'Virgin Atlantic', 'Virgin Australia', 'Viva Aerobus',
  'Volaris', 'Vueling', 'WestJet', 'Wizz Air', 'XiamenAir', 'Otro'
];

export const HOTEL_CHAINS = [
  { value: 'hilton', label: 'Hilton' },
  { value: 'marriott', label: 'Marriott Bonvoy' },
  { value: 'hyatt', label: 'Hyatt' },
  { value: 'ihg', label: 'IHG' },
  { value: 'accor', label: 'Accor' },
  { value: 'kerzner', label: 'Kerzner International' },
  { value: 'four_seasons', label: 'Four Seasons' },
  { value: 'rosewood', label: 'Rosewood Hotel Group' },
  { value: 'aman', label: 'Aman' },
  { value: 'belmond', label: 'Belmond' },
  { value: 'auberge', label: 'Auberge Resorts Collection' },
  { value: 'slh', label: 'SLH – Small Luxury Hotels of the World' },
  { value: 'design_hotels', label: 'Design Hotels' },
  { value: 'lhw', label: 'The Leading Hotels of the World (LHW)' },
  { value: 'preferred_hotels', label: 'Preferred Hotels' },
  { value: 'rocco_forte', label: 'Rocco Forte' },
  { value: 'dorchester', label: 'Dorchester Collection' },
  { value: 'mandarin_oriental', label: 'Mandarin Oriental' },
  { value: 'otro', label: 'Otro' }
];

export const CRUISE_LINES = [
  { value: 'royal_caribbean', label: 'Royal Caribbean' },
  { value: 'carnival', label: 'Carnival Cruise Line' },
  { value: 'norwegian', label: 'Norwegian Cruise Line' },
  { value: 'msc', label: 'MSC Cruceros' },
  { value: 'princess', label: 'Princess Cruises' },
  { value: 'celebrity', label: 'Celebrity Cruises' },
  { value: 'holland_america', label: 'Holland America Line' },
  { value: 'disney', label: 'Disney Cruise Line' },
  { value: 'virgin_voyages', label: 'Virgin Voyages' },
  { value: 'costa', label: 'Costa Cruceros' },
  { value: 'cunard', label: 'Cunard' },
  { value: 'silversea', label: 'Silversea' },
  { value: 'regent', label: 'Regent Seven Seas' },
  { value: 'oceania', label: 'Oceania Cruises' },
  { value: 'seabourn', label: 'Seabourn' },
  { value: 'viking', label: 'Viking Ocean Cruises' },
  { value: 'azamara', label: 'Azamara' },
  { value: 'explora', label: 'Explora Journeys' },
  { value: 'ritz_carlton_yacht', label: 'Ritz-Carlton Yacht Collection' },
  { value: 'windstar', label: 'Windstar Cruises' },
  { value: 'ponant', label: 'Ponant' },
  { value: 'hurtigruten', label: 'Hurtigruten' },
  { value: 'otro', label: 'Otro' }
];

export const CRUISE_PROVIDERS = [
  { value: 'creative_travel', label: 'Creative Travel' },
  { value: 'directo', label: 'Directo' },
  { value: 'international_cruises', label: 'International Cruises' },
  { value: 'cruceros_57', label: 'Cruceros 57' },
  { value: 'pema', label: 'PeMA' }
];

export const TRAIN_PROVIDERS = [
  { value: 'rail_europe', label: 'Rail Europe' },
  { value: 'omio', label: 'Omio' },
  { value: 'klook', label: 'Klook' }
];

export const CURRENCIES = [
  { value: 'MXN', label: 'MXN – Peso Mexicano' },
  { value: 'ZAR', label: 'ZAR – Rand Sudafricano' },
  { value: 'USD', label: 'USD – Dólar Estadounidense' },
  { value: 'SGD', label: 'SGD – Dólar de Singapur' },
  { value: 'NZD', label: 'NZD – Dólar Neozelandés' },
  { value: 'JPY', label: 'JPY – Yen Japonés' },
  { value: 'THB', label: 'THB – Baht Tailandés' },
  { value: 'ARS', label: 'ARS – Peso Argentino' },
  { value: 'EUR', label: 'EUR – Euro' },
  { value: 'AUD', label: 'AUD – Dólar Australiano' },
  { value: 'IDR', label: 'IDR – Indonesian Rupiah' },
  { value: 'VND', label: 'VND – Dong Vietnamita' },
  { value: 'AED', label: 'AED – Dubai Dólar' },
  { value: 'SAR', label: 'SAR – Saudi Zar' },
  { value: 'CAD', label: 'CAD – Dólar Canadiense' },
  { value: 'ISK', label: 'ISK – Icelandic Krona' },
  { value: 'GBP', label: 'GBP – Libra Esterlina' }
];

export const CABIN_TYPES = [
  { value: 'interior', label: 'Interior' },
  { value: 'ocean_view', label: 'Vista al Mar' },
  { value: 'balcony', label: 'Balcón' },
  { value: 'suite', label: 'Suite' },
  { value: 'haven', label: 'Haven / Exclusivo' }
];

export const HOTEL_BRANDS = {
  hilton: [
    { value: 'waldorf_astoria', label: 'Waldorf Astoria' },
    { value: 'conrad', label: 'Conrad' },
    { value: 'lxr', label: 'LXR' },
    { value: 'curio', label: 'Curio Collection' },
    { value: 'tapestry', label: 'Tapestry Collection' },
    { value: 'hilton_hotels', label: 'Hilton Hotels & Resorts' },
    { value: 'doubletree', label: 'DoubleTree' },
    { value: 'otro', label: 'Otro' }
  ],
  marriott: [
    { value: 'ritz_carlton', label: 'Ritz-Carlton' },
    { value: 'st_regis', label: 'St. Regis' },
    { value: 'jw_marriott', label: 'JW Marriott' },
    { value: 'w_hotels', label: 'W Hotels' },
    { value: 'edition', label: 'Edition' },
    { value: 'luxury_collection', label: 'Luxury Collection' },
    { value: 'autograph', label: 'Autograph Collection' },
    { value: 'westin', label: 'Westin' },
    { value: 'sheraton', label: 'Sheraton' },
    { value: 'delta', label: 'Delta' },
    { value: 'otro', label: 'Otro' }
  ],
  hyatt: [
    { value: 'park_hyatt', label: 'Park Hyatt' },
    { value: 'grand_hyatt', label: 'Grand Hyatt' },
    { value: 'hyatt_regency', label: 'Hyatt Regency' },
    { value: 'andaz', label: 'Andaz' },
    { value: 'thompson', label: 'Thompson Hotels' },
    { value: 'alila', label: 'Alila' },
    { value: 'unbound', label: 'Unbound Collection' },
    { value: 'otro', label: 'Otro' }
  ],
  ihg: [
    { value: 'intercontinental', label: 'InterContinental' },
    { value: 'six_senses', label: 'Six Senses' },
    { value: 'regent', label: 'Regent' },
    { value: 'kimpton', label: 'Kimpton' },
    { value: 'vignette', label: 'Vignette Collection' },
    { value: 'hotel_indigo', label: 'Hotel Indigo' },
    { value: 'otro', label: 'Otro' }
  ],
  accor: [
    { value: 'fairmont', label: 'Fairmont' },
    { value: 'raffles', label: 'Raffles' },
    { value: 'sofitel', label: 'Sofitel' },
    { value: 'mgallery', label: 'MGallery' },
    { value: 'mondrian', label: 'Mondrian' },
    { value: 'ennismore', label: 'Ennismore Collection' },
    { value: 'banyan_tree', label: 'Banyan Tree' },
    { value: 'otro', label: 'Otro' }
  ],
  kerzner: [
    { value: 'one_and_only', label: 'One&Only' },
    { value: 'siro', label: 'SIRO' },
    { value: 'atlantis', label: 'Atlantis' },
    { value: 'otro', label: 'Otro' }
  ],
  four_seasons: [
    { value: 'four_seasons', label: 'Four Seasons' },
    { value: 'otro', label: 'Otro' }
  ],
  rosewood: [
    { value: 'rosewood_hotels', label: 'Rosewood Hotels' },
    { value: 'khos', label: 'KHOS' },
    { value: 'new_world', label: 'New World Hotels' },
    { value: 'otro', label: 'Otro' }
  ],
  aman: [
    { value: 'aman_resorts', label: 'Aman Resorts' },
    { value: 'otro', label: 'Otro' }
  ],
  belmond: [
    { value: 'belmond_hotels', label: 'Belmond Hotels & Trains' },
    { value: 'otro', label: 'Otro' }
  ],
  auberge: [
    { value: 'auberge', label: 'Auberge' },
    { value: 'otro', label: 'Otro' }
  ],
  slh: [
    { value: 'slh', label: 'SLH' },
    { value: 'otro', label: 'Otro' }
  ],
  design_hotels: [
    { value: 'design_hotels', label: 'Design Hotels' },
    { value: 'otro', label: 'Otro' }
  ],
  lhw: [
    { value: 'lhw', label: 'LHW' },
    { value: 'otro', label: 'Otro' }
  ],
  preferred_hotels: [
    { value: 'otro', label: 'Otro' }
  ],
  rocco_forte: [
    { value: 'otro', label: 'Otro' }
  ],
  dorchester: [
    { value: 'otro', label: 'Otro' }
  ],
  mandarin_oriental: [
    { value: 'otro', label: 'Otro' }
  ],
  otro: [
    { value: 'otro', label: 'Otro' }
  ]
};

// Merge static options with custom dynamic options from Supabase.
// Dynamic options are appended after static ones, deduplicating by value.
export function mergeOptions(staticList, dynamicList, mapFn = (o) => ({ value: o.value, label: o.label })) {
  const staticValues = new Set(staticList.map(o => (typeof o === 'string' ? o : o.value)));
  const extras = dynamicList
    .filter(o => o.is_active && !staticValues.has(o.value))
    .map(mapFn);
  return [...staticList, ...extras];
}
