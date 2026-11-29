import { ensureMonitorDemo } from "@/mocks/monitor-seed";

export { applyMonitorDemo as resetMonitorDemo } from "@/mocks/monitor-seed";
export {
  runSimulation,
  type SimulationKind,
  type SimulationOutcome,
  type SimulationTarget,
} from "@/mocks/monitor-sim";

export function bootstrapMonitorMock(): void {
  ensureMonitorDemo();
}
