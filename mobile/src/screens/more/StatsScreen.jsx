// Estadísticas personales. Las gráficas por destino, temporada, proveedores, cadenas
// y tipo de viaje son los MISMOS componentes del CRM (src/components/statistics/*).
import React, { useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Screen, Section, Stat, Card, Chips, Skeleton } from '@m/components/ui';
import { useMySoldTrips, useMyTrips, useMyServices, useMyUserRecord } from '@m/data/queries';
import { availableYears, MONTHS } from '@m/shared/logic/dashboard';
import { money, moneyShort } from '@m/lib/format';
import DestinationsChart from '@/components/statistics/DestinationsChart';
import SeasonalityChart from '@/components/statistics/SeasonalityChart';
import ProvidersChart from '@/components/statistics/ProvidersChart';
import HotelChainsChart from '@/components/statistics/HotelChainsChart';
import TripTypesChart from '@/components/statistics/TripTypesChart';

const EMPTY = [];

export default function StatsScreen() {
  const soldQ = useMySoldTrips();
  const tripsQ = useMyTrips();
  const servicesQ = useMyServices();
  const { data: userRecord } = useMyUserRecord();
  const soldTrips = soldQ.data ?? EMPTY;
  const trips = tripsQ.data ?? EMPTY;
  const services = servicesQ.data ?? EMPTY;
  const years = useMemo(() => availableYears(soldTrips, trips), [soldTrips, trips]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [chart, setChart] = useState('ventas');

  const yearTrips = soldTrips.filter((t) => new Date(t.created_date).getFullYear() === year);
  const yearIds = new Set(yearTrips.map((t) => t.id));
  const yearServices = services.filter((s) => yearIds.has(s.sold_trip_id));

  // Ventas y comisión por mes de venta (created_date), como ProgressHero del CRM
  const monthly = useMemo(() => MONTHS.map((m, i) => {
    const ts = yearTrips.filter((t) => new Date(t.created_date).getMonth() === i);
    return { name: m.slice(0, 3), ventas: ts.reduce((s, t) => s + (t.total_price || 0), 0), comision: ts.reduce((s, t) => s + (t.total_commission || 0), 0), viajes: ts.length };
  }), [yearTrips]);

  const sales = yearTrips.reduce((s, t) => s + (t.total_price || 0), 0);
  const commission = yearTrips.reduce((s, t) => s + (t.total_commission || 0), 0);
  const yearQuotes = trips.filter((t) => new Date(t.created_date).getFullYear() === year);
  const won = yearQuotes.filter((t) => t.stage === 'vendido').length;
  const closed = yearQuotes.filter((t) => ['vendido', 'perdido'].includes(t.stage)).length;
  const conversion = closed ? Math.round((won / closed) * 100) : null;
  const goalSales = Number(userRecord?.metadata?.monthly_sales_goal) || 0;
  const thisMonth = monthly[new Date().getMonth()];
  const loading = soldQ.isLoading || servicesQ.isLoading;

  return (
    <Screen title="Estadísticas" back="/mas">
      <Chips value={year} onChange={setYear} options={years.map((y) => ({ value: y, label: String(y) }))} />
      {loading ? <Skeleton className="h-64 mt-4" /> : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
            <Stat label="Ventas" value={moneyShort(sales)} hint={`${yearTrips.length} viajes vendidos`} />
            <Stat label="Comisiones" value={moneyShort(commission)} hint="Total generado" />
            <Stat label="Ticket promedio" value={moneyShort(yearTrips.length ? sales / yearTrips.length : 0)} />
            <Stat label="Conversión" value={conversion == null ? '—' : `${conversion}%`} hint={`${won} vendidos de ${closed} cerrados`} />
          </div>
          {goalSales && year === new Date().getFullYear() ? (
            <Card className="p-4 mt-3">
              <div className="flex justify-between text-[13px]"><span className="text-ink-2">Meta de ventas del mes</span><span className="font-semibold num">{money(thisMonth.ventas)} / {money(goalSales)}</span></div>
              <div className="mt-2 h-2 rounded-full bg-line overflow-hidden"><div className="h-full bg-nomad" style={{ width: `${Math.min(100, (thisMonth.ventas / goalSales) * 100)}%` }} /></div>
            </Card>
          ) : null}

          <Section title="Por mes">
            <Card className="p-3">
              <Chips value={chart} onChange={setChart} options={[{ value: 'ventas', label: 'Ventas' }, { value: 'comision', label: 'Comisiones' }, { value: 'viajes', label: 'Viajes' }]} />
              <div className="h-56 mt-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthly} margin={{ left: -12, right: 4 }}>
                    <CartesianGrid vertical={false} stroke="#E8EBE6" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9AA097' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#9AA097' }} axisLine={false} tickLine={false} tickFormatter={(v) => (chart === 'viajes' ? v : moneyShort(v))} />
                    <Tooltip formatter={(v) => (chart === 'viajes' ? v : money(v))} cursor={{ fill: '#F3F6F2' }} />
                    <Bar dataKey={chart} fill="#2E442A" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </Section>

          {/* Gráficas del CRM reutilizadas tal cual */}
          <div className="mt-6 space-y-4 [&_.grid]:!grid-cols-1 lg:[&_.grid]:!grid-cols-2">
            <DestinationsChart soldTrips={yearTrips} services={yearServices} />
            <TripTypesChart soldTrips={yearTrips} trips={yearQuotes} services={yearServices} />
            <SeasonalityChart soldTrips={yearTrips} allSoldTrips={soldTrips} services={yearServices} />
            <ProvidersChart services={yearServices} />
            <HotelChainsChart services={yearServices} />
          </div>
        </>
      )}
    </Screen>
  );
}
