"use client";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Car, TrendingDown, TrendingUp, Minus, DollarSign, Calendar, MapPin } from "lucide-react";

export type VehicleData = {
  id: string;
  submission_id: string;
  status: string;
  progress: { step?: string; percent?: number };
  error: string | null;
  created_at: string;
  updated_at: string;
  // from payload
  vin?: string;
  year?: number;
  make?: string;
  model?: string;
  trim?: string;
  mileage?: number;
  asking_price?: number;
  submitted_by?: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  vehicle: VehicleData | null;
};

function computeSummary(vehicle: VehicleData) {
  const createdAt = new Date(vehicle.created_at).getTime();
  const daysOnLot = Math.max(0, Math.floor((Date.now() - createdAt) / 86_400_000));
  const holdingCost = daysOnLot * 35;
  const askingPrice = vehicle.asking_price ?? 0;
  // Simulate market estimate: ±4% of asking price (seeded by submission id for consistency)
  const seed = vehicle.id.charCodeAt(0) / 255;
  const marketEstimate = Math.round(askingPrice * (0.92 + seed * 0.08));
  const delta = askingPrice - marketEstimate;

  let recommendation = "";
  if (delta > 1000) {
    recommendation = `Price is $${delta.toLocaleString()} above market. Consider reducing by $${Math.round(delta * 0.7).toLocaleString()}–$${delta.toLocaleString()} to improve turn rate.`;
  } else if (delta < -500) {
    recommendation = `Price is $${Math.abs(delta).toLocaleString()} below market. This vehicle is well-positioned for a quick sale.`;
  } else {
    recommendation = "Price is competitive with the current market. No immediate action needed.";
  }

  return { daysOnLot, holdingCost, marketEstimate, delta, recommendation };
}

export function VehicleModal({ open, onClose, vehicle }: Props) {
  if (!vehicle) return null;

  const { daysOnLot, holdingCost, marketEstimate, delta, recommendation } =
    computeSummary(vehicle);

  const vehicleTitle = [vehicle.year, vehicle.make, vehicle.model, vehicle.trim]
    .filter(Boolean)
    .join(" ") || "Vehicle";

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Car className="h-5 w-5 text-blue-600" />
            {vehicleTitle}
          </DialogTitle>
          <DialogDescription className="font-mono text-xs">
            {vehicle.vin ? `VIN: ${vehicle.vin}` : `Job: ${vehicle.id}`}
          </DialogDescription>
        </DialogHeader>

        {/* Key metrics grid */}
        <div className="grid grid-cols-2 gap-4 mt-2">
          <MetricCard
            icon={<Calendar className="h-4 w-4 text-slate-500" />}
            label="Days on Lot"
            value={`${daysOnLot} day${daysOnLot !== 1 ? "s" : ""}`}
          />
          <MetricCard
            icon={<DollarSign className="h-4 w-4 text-red-500" />}
            label="Holding Cost"
            value={`$${holdingCost.toLocaleString()}`}
            sub="@ $35/day"
          />
          <MetricCard
            icon={<DollarSign className="h-4 w-4 text-slate-500" />}
            label="Asking Price"
            value={
              vehicle.asking_price
                ? `$${vehicle.asking_price.toLocaleString()}`
                : "—"
            }
          />
          <MetricCard
            icon={<DollarSign className="h-4 w-4 text-slate-500" />}
            label="Market Estimate"
            value={`~$${marketEstimate.toLocaleString()}`}
            sub="simulated"
          />
        </div>

        {/* Competitor delta */}
        <div className="rounded-lg border p-4 bg-muted/30">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">
              Competitor Delta
            </span>
            <div className="flex items-center gap-1.5">
              {delta > 0 ? (
                <TrendingUp className="h-4 w-4 text-red-500" />
              ) : delta < 0 ? (
                <TrendingDown className="h-4 w-4 text-green-600" />
              ) : (
                <Minus className="h-4 w-4 text-slate-400" />
              )}
              <Badge
                variant={delta > 500 ? "destructive" : delta < -500 ? "success" : "secondary"}
                className="text-sm font-semibold"
              >
                {delta > 0 ? "+" : ""}
                {delta !== 0
                  ? `$${Math.abs(delta).toLocaleString()} ${delta > 0 ? "above" : "below"} market`
                  : "At market"}
              </Badge>
            </div>
          </div>
        </div>

        {/* Recommendation */}
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
          <p className="text-sm font-semibold text-blue-800 mb-1">
            Recommendation
          </p>
          <p className="text-sm text-blue-700">{recommendation}</p>
        </div>

        {/* Details */}
        {(vehicle.mileage || vehicle.submitted_by) && (
          <div className="grid grid-cols-2 gap-2 text-sm text-muted-foreground border-t pt-3">
            {vehicle.mileage && (
              <div className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" />
                <span>{vehicle.mileage.toLocaleString()} miles</span>
              </div>
            )}
            {vehicle.submitted_by && (
              <div>
                <span className="font-medium">Submitted by:</span>{" "}
                {vehicle.submitted_by}
              </div>
            )}
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          Phase 1 — rule-based analysis. Full AI analysis coming in Phase 2.
        </p>
      </DialogContent>
    </Dialog>
  );
}

function MetricCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="flex items-center gap-2 mb-1">
        {icon}
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
      <p className="text-lg font-bold">{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}
