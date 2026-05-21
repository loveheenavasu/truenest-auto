"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Car, Gauge, DollarSign, FileText } from "lucide-react";
import type { VehicleData } from "./VehicleModal";

type Props = {
  vehicle: VehicleData;
  onViewSummary: (v: VehicleData) => void;
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  processing: "Processing",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
};

const STEP_LABELS: Record<string, string> = {
  normalizing: "Normalizing data…",
  fetching_market_data: "Fetching market data…",
  generating_summary: "Generating summary…",
  done: "Complete",
};

function statusVariant(
  status: string
): "default" | "processing" | "success" | "destructive" | "secondary" {
  if (status === "completed") return "success";
  if (status === "processing") return "processing";
  if (status === "failed") return "destructive";
  if (status === "pending") return "secondary";
  return "default";
}

export function VehicleCard({ vehicle, onViewSummary }: Props) {
  const percent = vehicle.progress?.percent ?? 0;
  const step = vehicle.progress?.step ?? "";
  const vehicleTitle =
    [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" ") ||
    "Vehicle";

  return (
    <Card className="flex flex-col hover:shadow-md transition-shadow">
      {/* Placeholder image */}
      <div className="h-40 bg-gradient-to-br from-slate-100 to-slate-200 rounded-t-lg flex items-center justify-center flex-shrink-0">
        <Car className="h-16 w-16 text-slate-300" />
      </div>

      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base leading-tight">{vehicleTitle}</CardTitle>
          <Badge variant={statusVariant(vehicle.status)} className="shrink-0">
            {STATUS_LABELS[vehicle.status] ?? vehicle.status}
          </Badge>
        </div>
        {vehicle.vin && (
          <p className="text-xs font-mono text-muted-foreground truncate">
            {vehicle.vin}
          </p>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-3 flex-1">
        {/* Stats row */}
        <div className="grid grid-cols-2 gap-2 text-sm">
          {vehicle.mileage != null && (
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Gauge className="h-3.5 w-3.5" />
              <span>{vehicle.mileage.toLocaleString()} mi</span>
            </div>
          )}
          {vehicle.asking_price != null && (
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <DollarSign className="h-3.5 w-3.5" />
              <span>${vehicle.asking_price.toLocaleString()}</span>
            </div>
          )}
          {vehicle.trim && (
            <div className="flex items-center gap-1.5 text-muted-foreground col-span-2">
              <FileText className="h-3.5 w-3.5" />
              <span>{vehicle.trim}</span>
            </div>
          )}
        </div>

        {/* Progress bar */}
        {vehicle.status !== "completed" && vehicle.status !== "failed" && (
          <div className="space-y-1">
            <Progress value={percent} className="h-1.5" />
            {step && (
              <p className="text-xs text-muted-foreground">
                {STEP_LABELS[step] ?? step}
              </p>
            )}
          </div>
        )}

        {/* View Summary button */}
        <div className="mt-auto pt-1">
          <Button
            size="sm"
            variant={vehicle.status === "completed" ? "default" : "outline"}
            className="w-full"
            disabled={vehicle.status !== "completed"}
            onClick={() => onViewSummary(vehicle)}
          >
            {vehicle.status === "completed" ? "View Summary" : "Processing…"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
