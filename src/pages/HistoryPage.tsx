import { ArrowRight, Clock, Filter, Search, Trash2 } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { EmptyStatePanel } from '../components/ui/EmptyStatePanel';
import { GlassCard } from '../components/ui/GlassCard';
import { GlowButton } from '../components/ui/GlowButton';

export function HistoryPage() {
  return (
    <div className="mx-auto max-w-6xl">
      {/* Header */}
      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-[#DDD6FE]/14 pb-6 sm:flex-row sm:items-end">
        <div>
          <Badge tone="violet" className="mb-3">
            <Clock className="h-3 w-3 text-[#67E8F9]" />
            Device History
          </Badge>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Local Check History
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#DDD6FE]/90">
            Review previous pre-release checks stored privately in your browser. Nothing is synced
            to external servers.
          </p>
        </div>

        <GlowButton to="/check" size="sm">
          New Check
          <ArrowRight className="h-3.5 w-3.5" />
        </GlowButton>
      </div>

      {/* Filter Toolbar Foundation */}
      <GlassCard className="mb-6 flex flex-col items-stretch justify-between gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#DDD6FE]/70" />
          <input
            type="search"
            disabled
            placeholder="Search local check records (available when checks exist)..."
            aria-label="Search local check records"
            className="w-full rounded-xl border border-[#DDD6FE]/20 bg-[#0B0615]/85 py-2 pl-9 pr-4 text-sm text-white placeholder:text-[#DDD6FE]/65 disabled:cursor-not-allowed disabled:opacity-70"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6FE]/20 bg-[#0B0615]/80 px-3 py-2 font-mono text-xs text-white">
            <Filter className="h-3.5 w-3.5 text-[#DDD6FE]" />
            0 Records
          </span>
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6FE]/18 bg-[#0B0615]/80 px-3 py-2 font-mono text-xs text-[#DDD6FE]/75 disabled:cursor-not-allowed disabled:opacity-55"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </GlassCard>

      {/* Meaningful Empty State */}
      <EmptyStatePanel
        icon={<Clock className="h-6 w-6" />}
        eyebrow="Local Storage Empty"
        title="No past checks recorded on this device"
        description="Once you analyze tracks in TUNE TRACE, a chronological log of your pre-release inspections will be stored locally in this browser for quick re-checking and comparison."
        action={
          <GlowButton to="/check" size="md">
            Start Your First Check
            <ArrowRight className="h-4 w-4" />
          </GlowButton>
        }
        secondaryNote="Stored locally in your browser profile · Zero cloud telemetry"
      />
    </div>
  );
}
