// Datos 100% FICTICIOS para el modo demo de Nomad App.
// Ningún nombre, correo, teléfono o reservación corresponde a personas reales.
// Las fechas se generan relativas a "hoy" para que agenda, alertas y dashboard
// siempre tengan contenido al abrir la vista previa.

export const DEMO_AGENT = {
  clerk_id: 'user_demo_agente',
  email: 'demo.agente@nomad.test',
  full_name: 'Valeria Demo',
};

// Otra agente: sus datos NO deben aparecer en la app de la agente demo.
// Sirve para verificar que el filtrado por agente funciona.
export const OTHER_AGENT = { email: 'otra.agente@nomad.test', full_name: 'Agente Externa' };

const fn = (c) => `${c.first_name} ${c.last_name}`;
const iso = (d) => d.toISOString();
const day = (offset) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d;
};
const ymd = (offset) => {
  const d = day(offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

let n = 0;
const id = (p) => `${p}-${String(++n).padStart(4, '0')}`;

export function buildSeed() {
  n = 0;
  const me = DEMO_AGENT.email;

  // ---------- Usuarios (agentes) ----------
  const users = [
    { id: id('usr'), email: me, full_name: DEMO_AGENT.full_name, role: 'user', metadata: { agent_commission_rate: 50, monthly_sales_goal: 60000, monthly_commission_goal: 6000 } },
    { id: id('usr'), email: OTHER_AGENT.email, full_name: OTHER_AGENT.full_name, role: 'user', metadata: { agent_commission_rate: 50 } },
  ];

  // ---------- Clientes ----------
  const mkClient = (first, last, extra = {}, owner = me, createdOffset = -120) => ({
    id: id('cli'),
    first_name: first,
    last_name: last,
    email: `${first}.${last}`.replace(/\s+/g, '.').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') + '@ejemplo.test',
    phone: `+52 55 0000 ${String(1000 + n).slice(-4)}`,
    birth_date: null,
    source: 'referido',
    notes: '',
    companions: [],
    preferences: {},
    is_deleted: false,
    created_by: owner,
    created_date: iso(day(createdOffset)),
    updated_date: iso(day(createdOffset)),
    ...extra,
  });

  const clients = [
    mkClient('Ana', 'Ficticia Robles', {
      birth_date: '1986-04-12', source: 'instagram',
      companions: [
        { first_name: 'Luis', last_name: 'Ficticio Robles', relationship: 'Esposo', birth_date: '1984-09-02', passport_number: 'X0000001', passport_expiry: ymd(400) },
        { first_name: 'Sofía', last_name: 'Ficticia Robles', relationship: 'Hija', birth_date: '2015-01-20' },
      ],
      preferences: { seat_preference: 'Ventana', hotel_style: 'Boutique de lujo', dietary: 'Sin gluten', interests: 'Gastronomía, vino, arte' },
      notes: 'Prefiere vuelos nocturnos para viajes largos.',
    }, me, -300),
    mkClient('Carlos', 'Ejemplo Mendoza', { source: 'referido', preferences: { hotel_style: 'Resorts', interests: 'Golf' } }, me, -200),
    mkClient('Mariana', 'Prueba Torres', { source: 'facebook', companions: [{ first_name: 'Diego', last_name: 'Prueba', relationship: 'Pareja' }] }, me, -90),
    mkClient('Jorge', 'Demo Castillo', {}, me, -60),
    mkClient('Lucía', 'Muestra Herrera', { preferences: { dietary: 'Vegetariana' } }, me, -40),
    mkClient('Roberto', 'Simulado Ortiz', {}, me, -25),
    mkClient('Fernanda', 'Ficticia Vega', { source: 'instagram' }, me, -12),
    mkClient('Patricio', 'Ejemplo Luna', {}, me, -5),
    mkClient('Cliente', 'De Otra Agente', {}, OTHER_AGENT.email, -30),
  ];
  const C = Object.fromEntries(clients.map((c) => [c.first_name, c]));

  // ---------- Viajes en proceso (cotizaciones) ----------
  const mkTrip = (client, extra, owner = me) => ({
    id: id('trp'),
    client_id: client.id,
    client_name: fn(client),
    trip_name: extra.trip_name,
    destination: extra.destination,
    start_date: extra.start_date ?? null,
    end_date: extra.end_date ?? null,
    travelers: extra.travelers ?? 2,
    budget: extra.budget ?? null,
    stage: extra.stage,
    mood: extra.mood ?? null,
    notes: extra.notes ?? '',
    lost_reason: extra.lost_reason ?? null,
    metadata: { clients: [{ id: client.id, name: fn(client) }], client_ids: [client.id] },
    is_deleted: false,
    created_by: owner,
    created_date: iso(day(extra.created ?? -10)),
    updated_date: iso(day(extra.created ?? -10)),
  });

  const trips = [
    mkTrip(C.Jorge, { trip_name: 'Luna de miel', destination: 'Grecia', start_date: ymd(95), end_date: ymd(105), stage: 'cotizando', budget: 18000, created: -8 }),
    mkTrip(C.Lucía, { trip_name: 'Japón en primavera', destination: 'Japón', start_date: ymd(130), end_date: ymd(144), stage: 'propuesta_enviada', budget: 25000, created: -15 }),
    mkTrip(C.Roberto, { trip_name: 'Fin de semana', destination: 'México', start_date: ymd(20), end_date: ymd(23), stage: 'nuevo', travelers: 4, created: -2 }),
    mkTrip(C.Fernanda, { trip_name: 'Safari familiar', destination: 'Sudáfrica', start_date: ymd(200), end_date: ymd(212), stage: 'aceptado', budget: 42000, travelers: 4, created: -6 }),
    mkTrip(C.Patricio, { trip_name: 'Cumpleaños 40', destination: 'Italia', stage: 'nuevo', created: -1 }),
    mkTrip(C.Carlos, { trip_name: 'Golf en Escocia', destination: 'Reino Unido', start_date: ymd(60), end_date: ymd(67), stage: 'perdido', lost_reason: 'Cambió de fechas', created: -45 }),
    mkTrip(C.Cliente, { trip_name: 'Viaje ajeno', destination: 'Francia', stage: 'cotizando' }, OTHER_AGENT.email),
  ];

  // ---------- Viajes vendidos + servicios + pagos ----------
  const sold_trips = [];
  const trip_services = [];
  const client_payments = [];
  const supplier_payments = [];
  const client_payment_plan = [];
  const trip_reminders = [];

  const mkSold = (client, extra, owner = me) => {
    const t = {
      id: id('sld'),
      trip_id: null,
      client_id: client.id,
      client_name: fn(client),
      destination: extra.destination,
      start_date: extra.start,
      end_date: extra.end,
      num_adults: extra.adults ?? 2,
      num_children: extra.children ?? 0,
      travelers: String((extra.adults ?? 2) + (extra.children ?? 0)),
      total_price: 0,
      total_commission: 0,
      total_paid_by_client: 0,
      total_paid_to_suppliers: 0,
      currency: 'USD',
      status: 'pendiente',
      notes: extra.notes ?? '',
      is_group_trip: false,
      metadata: { trip_name: extra.trip_name, clients: [{ id: client.id, name: fn(client) }], client_ids: [client.id] },
      is_deleted: false,
      created_by: owner,
      created_date: iso(day(extra.soldOffset)),
      updated_date: iso(day(extra.soldOffset)),
    };
    sold_trips.push(t);
    return t;
  };

  const svc = (trip, type, name, price, commission, extra = {}) => {
    const { payment_type = 'bruto', status = 'reservado', due, meta = {}, start = null, end = null, flags = {} } = extra;
    const s = {
      id: id('svc'),
      sold_trip_id: trip.id,
      service_type: type,
      service_name: name,
      price,
      commission,
      payment_type,
      notes: '',
      payment_date: null,
      start_date: start,
      end_date: end,
      reservation_status: status,
      amount_paid_to_supplier: 0,
      paid_to_agency: false,
      paid_to_agency_date: null,
      commission_paid: false,
      paid_to_agent: false,
      ...flags,
      metadata: { booked_by: 'iata_nomad', reservation_status: status, payment_due_date: due ?? null, payment_type, local_currency: 'USD', local_amount: price, ytc_fee: 0, ...meta },
      created_by: trip.created_by,
      created_date: trip.created_date,
    };
    trip_services.push(s);
    return s;
  };

  const pay = (trip, amount, offset, extra = {}) =>
    client_payments.push({
      id: id('cpy'), sold_trip_id: trip.id, client_name: trip.client_name, amount, amount_original: amount, amount_usd_fixed: amount,
      currency: 'USD', method: 'transferencia', bank: 'Banco Demo', date: ymd(offset), status: 'confirmado', confirmed: true,
      created_by: trip.created_by, created_date: iso(day(offset)), ...extra,
    });

  const payS = (trip, service, amount, offset, extra = {}) =>
    supplier_payments.push({
      id: id('spy'), sold_trip_id: trip.id, trip_service_id: service.id, supplier: service.service_name, amount, currency: 'USD',
      method: 'transferencia', payment_type: service.payment_type, date: ymd(offset), confirmed: true,
      created_by: trip.created_by, created_date: iso(day(offset)), ...extra,
    });

  // 1) Ana — Italia, viaja en 10 días, pago parcial
  const t1 = mkSold(C.Ana, { destination: 'Italia', start: ymd(10), end: ymd(22), soldOffset: -35, trip_name: 'Toscana & Costa Amalfitana', adults: 2, children: 1 });
  svc(t1, 'hotel', 'Belmond Hotel Caruso', 9800, 980, { start: ymd(10), end: ymd(15), due: ymd(4), meta: { hotel_name: 'Belmond Hotel Caruso', hotel_chain: 'belmond', hotel_city: 'Ravello', check_in: ymd(10), check_out: ymd(15), nights: 5, room_type: 'Junior Suite vista mar', num_rooms: 1, meal_plan: 'desayuno', reserved_by: 'virtuoso', reservation_number: 'DEMO-4471' } });
  const s12 = svc(t1, 'vuelo', 'ITA Airways AZ 673', 4200, 210, { payment_type: 'neto', start: ymd(10), status: 'pagado', meta: { airline: 'ITA Airways', flight_number: 'AZ 673', route: 'MEX – FCO', flight_date: ymd(10), flight_class: 'Business', passengers: 3, departure_time: '20:15', arrival_time: '14:30' } });
  svc(t1, 'traslado', 'Aeropuerto FCO → Hotel', 450, 60, { start: ymd(10), meta: { transfer_type: 'privado', transfer_origin: 'Aeropuerto FCO', transfer_destination: 'Hotel', transfer_datetime: `${ymd(11)}T15:00` } });
  svc(t1, 'tour', 'Cata privada en Chianti', 1200, 180, { start: ymd(17), due: ymd(12), meta: { tour_name: 'Cata privada en Chianti', tour_city: 'Florencia', tour_date: ymd(17), tour_people: 2 } });
  pay(t1, 8000, -30);
  pay(t1, 3000, -5);
  payS(t1, s12, 3990, -20);
  client_payment_plan.push(
    { id: id('cpp'), sold_trip_id: t1.id, due_date: ymd(-30), amount_due: 8000, amount_paid: 8000, status: 'pagado', is_deleted: false, created_by: me, created_date: iso(day(-35)) },
    { id: id('cpp'), sold_trip_id: t1.id, due_date: ymd(3), amount_due: 7650, amount_paid: 3000, status: 'parcial', is_deleted: false, created_by: me, created_date: iso(day(-35)) },
  );

  // 2) Carlos — Los Cabos, terminó hace 10 días (comisiones por cobrar)
  const t2 = mkSold(C.Carlos, { destination: 'México', start: ymd(-18), end: ymd(-10), soldOffset: -70, trip_name: 'Golf en Los Cabos', adults: 2 });
  const s21 = svc(t2, 'hotel', 'One&Only Palmilla', 7600, 1140, { payment_type: 'neto', start: ymd(-18), end: ymd(-10), status: 'pagado', meta: { hotel_name: 'One&Only Palmilla', hotel_chain: 'kerzner', hotel_city: 'Los Cabos', check_in: ymd(-18), check_out: ymd(-10), nights: 8, meal_plan: 'desayuno', reserved_by: 'preferred_partner' } });
  svc(t2, 'vuelo', 'Aeroméxico AM 512', 1300, 65, { status: 'pagado', meta: { airline: 'Aeroméxico', flight_number: 'AM 512', route: 'MEX – SJD', flight_date: ymd(-18), passengers: 2 } });
  svc(t2, 'tour', 'Golf Quivira', 900, 135, { status: 'pagado', flags: { paid_to_agency: true, paid_to_agency_date: ymd(-3) }, meta: { tour_name: 'Golf Quivira', tour_date: ymd(-15) } });
  pay(t2, 9800, -60);
  payS(t2, s21, 6460, -40);

  // 3) Mariana — Crucero en 45 días, booked by Montecito
  const t3 = mkSold(C.Mariana, { destination: 'Grecia', start: ymd(45), end: ymd(53), soldOffset: -14, trip_name: 'Crucero por las islas griegas', adults: 2 });
  svc(t3, 'crucero', 'Explora I', 14500, 2175, { start: ymd(45), end: ymd(53), due: ymd(15), meta: { booked_by: 'montecito', cruise_line: 'explora', cruise_ship: 'Explora I', cruise_departure_date: ymd(45), cruise_arrival_date: ymd(53), cruise_nights: 8, cruise_cabin_type: 'suite', cruise_provider: 'directo' } });
  svc(t3, 'vuelo', 'Iberia IB 6400', 2600, 130, { start: ymd(44), meta: { airline: 'Iberia', flight_number: 'IB 6400', route: 'MEX – MAD – ATH', flight_date: ymd(44), passengers: 2 } });
  pay(t3, 5000, -10);
  client_payment_plan.push({ id: id('cpp'), sold_trip_id: t3.id, due_date: ymd(14), amount_due: 12100, amount_paid: 0, status: 'pendiente', is_deleted: false, created_by: me, created_date: iso(day(-14)) });

  // 4) Ana — Viaje pasado, todo cobrado
  const t4 = mkSold(C.Ana, { destination: 'Francia', start: ymd(-140), end: ymd(-132), soldOffset: -190, trip_name: 'París en otoño', adults: 2 });
  svc(t4, 'hotel', 'Le Bristol Paris', 6800, 680, { status: 'pagado', start: ymd(-140), end: ymd(-132), flags: { paid_to_agency: true, commission_paid: true, paid_to_agent: true }, meta: { hotel_name: 'Le Bristol Paris', hotel_chain: 'otro', hotel_city: 'París', check_in: ymd(-140), check_out: ymd(-132), nights: 8 } });
  svc(t4, 'tour', 'Versalles privado', 800, 120, { status: 'pagado', flags: { paid_to_agency: true, commission_paid: true }, meta: { tour_name: 'Versalles privado', tour_date: ymd(-137) } });
  pay(t4, 7600, -180);

  // 5) Lucía — Nueva York, viaja en 3 semanas, sin pagos de cliente
  const t5 = mkSold(C.Lucía, { destination: 'Estados Unidos', start: ymd(21), end: ymd(26), soldOffset: -3, trip_name: 'Nueva York Navidad', adults: 1 });
  svc(t5, 'hotel', 'The Carlyle', 5200, 520, { start: ymd(21), end: ymd(26), due: ymd(7), meta: { hotel_name: 'The Carlyle', hotel_chain: 'rosewood', hotel_city: 'Nueva York', check_in: ymd(21), check_out: ymd(26), nights: 5, reserved_by: 'virtuoso' } });
  svc(t5, 'otro', 'Boletos Broadway', 600, 0, { start: ymd(23), meta: { other_name: 'Boletos Broadway', other_date: ymd(23) } });

  // 6) Roberto — terminó hace 40 días, comisión confirmada por admin
  const t6 = mkSold(C.Roberto, { destination: 'Perú', start: ymd(-52), end: ymd(-40), soldOffset: -110, trip_name: 'Machu Picchu', adults: 2 });
  svc(t6, 'tren', 'PeruRail Vistadome', 700, 70, { status: 'pagado', flags: { paid_to_agency: true, commission_paid: true }, meta: { train_operator: 'PeruRail', train_route: 'Cusco – Aguas Calientes', train_date: ymd(-49) } });
  svc(t6, 'dmc', 'DMC Andes Demo', 5400, 810, { status: 'pagado', meta: { dmc_name: 'DMC Andes Demo', dmc_destination: 'Cusco' } });
  pay(t6, 6100, -100);

  // 7) De otra agente (no debe verse)
  const t7 = mkSold(C.Cliente, { destination: 'Francia', start: ymd(30), end: ymd(37), soldOffset: -20, trip_name: 'Ajeno' }, OTHER_AGENT.email);
  svc(t7, 'hotel', 'Hotel ajeno', 9999, 999, { meta: { hotel_name: 'Hotel ajeno' } });

  // Totales derivados con la MISMA regla que soldTripRecalculations (servicios no cancelados)
  for (const t of sold_trips) {
    const active = trip_services.filter((s) => s.sold_trip_id === t.id && s.reservation_status !== 'cancelado');
    t.total_price = active.reduce((a, s) => a + (s.price || 0), 0);
    t.total_commission = active.reduce((a, s) => a + (s.commission || 0), 0);
    t.total_paid_by_client = client_payments.filter((p) => p.sold_trip_id === t.id).reduce((a, p) => a + (p.amount_usd_fixed || p.amount || 0), 0);
    t.total_paid_to_suppliers = supplier_payments.filter((p) => p.sold_trip_id === t.id).reduce((a, p) => a + (p.amount || 0), 0);
    t.status = t.total_paid_by_client >= t.total_price && t.total_price > 0 ? 'pagado' : t.total_paid_by_client > 0 ? 'parcial' : 'pendiente';
  }

  // Recordatorios (checklist por viaje, como TripReminder del CRM)
  const rem = (trip, timeline_period, task, completed = false) =>
    trip_reminders.push({ id: id('rem'), sold_trip_id: trip.id, timeline_period, task, completed, is_deleted: false, created_by: trip.created_by, created_date: trip.created_date });
  rem(t1, '1-2_weeks', 'Enviar itinerario final al cliente');
  rem(t1, '1-2_weeks', 'Confirmar traslados');
  rem(t1, '3_weeks', 'Revisar pasaportes de acompañantes', true);
  rem(t5, '3_weeks', 'Solicitar pago del hotel');
  rem(t3, '1.5_months', 'Registrar preferencias de cena en el crucero');

  // ---------- Proveedores ----------
  const supplier = (name, type, extra = {}) => {
    const slug = name.toLowerCase().replace(/[^a-z]/g, '');
    return {
      id: id('sup'), name, type, destinations: extra.destinations || [], services: [],
      contact1_name: 'Contacto Demo', contact1_phone: '+1 000 000 0000', contact1_email: `reservas@${slug}.test`,
      contact2_name: '', contact2_phone: '', contact2_email: '',
      website: `https://example.com/${slug}`, agent_portal: `https://example.com/${slug}/agentes`,
      commission: extra.commission || '', currency: 'USD', response_time: '24 h', business_hours: 'L-V 9:00-18:00',
      policies: 'Política de cancelación ficticia: sin cargo hasta 30 días antes.', rating: extra.rating || 4,
      internal_notes: '', payment_methods: [], is_deleted: false, created_by: me, created_date: iso(day(-400)),
    };
  };
  const suppliers = [
    supplier('Belmond', 'cadena_hotelera', { destinations: ['Italia'], commission: '10%', rating: 5 }),
    supplier('Rosewood', 'cadena_hotelera', { commission: '10%', rating: 5 }),
    supplier('One&Only', 'hotel_directo', { destinations: ['México'], commission: '15% neto' }),
    supplier('Explora Journeys', 'otro', { commission: '15%' }),
    supplier('ITA Airways', 'aerolinea'),
    supplier('DMC Andes Demo', 'dmc', { destinations: ['Perú'], commission: '15%' }),
    supplier('Traslados Roma Demo', 'transporte', { destinations: ['Italia'] }),
    supplier('PeruRail', 'transporte', { destinations: ['Perú'] }),
  ];

  // ---------- Credenciales (ficticias) ----------
  const cred = (name, category, extra = {}) => ({
    id: id('crd'), name, category, website: extra.website || 'https://example.com/login', username: extra.username || 'nomad_demo',
    password: extra.password || 'Demo-' + Math.random().toString(36).slice(2, 10), notes: extra.notes || '', is_deleted: false, created_by: me, created_date: iso(day(-300)),
  });
  const credentials = [
    cred('Virtuoso Portal', 'portal_agente', { notes: 'Acceso de agencia' }),
    cred('Expedia TAAP', 'plataforma'),
    cred('RateHawk', 'plataforma'),
    cred('Explora Journeys Agents', 'portal_agente'),
    cred('Amadeus Selling Platform', 'consolidador'),
  ];

  // Opciones de catálogos administrables (ServiceDropdownOption)
  const service_dropdown_options = [
    { id: id('opt'), category: 'airline', value: 'Aerolínea Demo', label: 'Aerolínea Demo', is_active: true },
    { id: id('opt'), category: 'hotel_reserved_by', value: 'consorcio_demo', label: 'Consorcio Demo', is_active: true },
  ];

  return {
    users, clients, trips, sold_trips, trip_services, client_payments, supplier_payments,
    client_payment_plan, trip_reminders, suppliers, credentials, service_dropdown_options,
    tasks: [], reminders: [], personal_credentials: [], travel_documents: [], group_members: [],
    trip_notes: [], trip_document_files: [], supplier_contacts: suppliers.slice(0, 4).map((sp, i) => ({ id: id('sct'), supplier_id: sp.id, name: `Contacto ${i + 1} Demo`, position: i === 0 ? 'Ventas' : 'Reservaciones', email: `contacto${i + 1}@ejemplo.test`, phone: '+1 000 000 000' + i, priority: i === 0 ? 1 : 2, is_deleted: false, created_date: iso(day(-300)) })), supplier_documents: [],
  };
}
