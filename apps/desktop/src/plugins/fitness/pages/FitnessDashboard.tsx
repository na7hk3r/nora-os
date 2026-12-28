import { useNavigate } from 'react-router-dom'
import { Ruler, SquarePen } from 'lucide-react'
import { BrandIcon } from '@core/ui/components/BrandIcon'
import { KpiCards } from '../components/KpiCards'
import { WeightChart } from '../components/WeightChart'
import { MealChart } from '../components/MealChart'
import { SmokingChart } from '../components/SmokingChart'
import { MonthlySummary } from '../components/MonthlySummary'
import { SleepChart } from '../components/SleepChart'
import { useFitnessStore } from '../store'
import { useFitnessSettings } from '../settings'

export function FitnessDashboard() {
  const navigate = useNavigate()
  const measurements = useFitnessStore((s) => s.measurements)
  const { settings } = useFitnessSettings()
  const lastMeasurement = measurements.at(-1)?.date ?? null

  return (
    <div className="plugin-shell plugin-shell-fitness space-y-4">
      <header className="flex flex-col gap-3 rounded-xl border border-border bg-surface-light/75 p-4 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <BrandIcon name="Magic" size={36} />
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-white">Fitness</h1>
            <p className="text-xs text-muted">Peso, entrenos, comida y sueño.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <NavChip icon={<SquarePen size={13} />} label="Registrar" primary onClick={() => navigate('/fitness/tracking')} />
          <NavChip icon={<Ruler size={13} />} label="Medidas" onClick={() => navigate('/fitness/measurements')} />
        </div>
      </header>

      <KpiCards settingsOverride={settings} density="compact" />
      <MonthlySummary />

      <section className="workspace-auto-grid-lg gap-4">
        <div className="plugin-panel p-4">
          <PanelHeader title="Tendencia de peso" subtitle="Últimos registros con peso" />
          <WeightChart />
        </div>
        <div className="plugin-panel p-4">
          <PanelHeader title="Comidas 14 días" subtitle="Barras por día y objetivo" />
          <MealChart />
        </div>
      </section>

      <section className="workspace-auto-grid-lg gap-4">
        <div className="plugin-panel p-4">
          <PanelHeader title="Recuperación" subtitle="Horas de sueño registradas" />
          <SleepChart />
        </div>
        <div className="plugin-panel p-4">
          <PanelHeader title="Mediciones" subtitle={lastMeasurement ? `Última: ${lastMeasurement}` : 'Sin mediciones aún'} />
          <div className="workspace-auto-grid-sm min-h-[220px] gap-3">
            {[
              ['Peso', measurements.at(-1)?.weight, 'kg'],
              ['Cintura', measurements.at(-1)?.waist, 'cm'],
              ['Pecho', measurements.at(-1)?.chest, 'cm'],
              ['Pierna', measurements.at(-1)?.leg, 'cm'],
              ['Brazo R', measurements.at(-1)?.armRelaxed, 'cm'],
              ['Brazo F', measurements.at(-1)?.armFlexed, 'cm'],
            ].map(([label, value, unit]) => (
              <div key={String(label)} className="rounded-xl border border-border bg-surface px-3 py-3">
                <p className="text-caption uppercase tracking-wider text-muted">{label}</p>
                <p className="mt-2 text-xl font-semibold text-white tabular-nums">
                  {typeof value === 'number' ? `${value}${unit}` : '--'}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {settings.smokingCessationEnabled && <SmokingChart />}
    </div>
  )
}

function PanelHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      <span className="text-caption text-muted">{subtitle}</span>
    </div>
  )
}

function NavChip({
  icon,
  label,
  primary = false,
  onClick,
}: {
  icon: React.ReactNode
  label: string
  primary?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 transition-colors ${
        primary
          ? 'border-accent bg-accent/15 text-accent-light hover:bg-accent/25'
          : 'border-border bg-surface text-muted hover:text-white'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  )
}
