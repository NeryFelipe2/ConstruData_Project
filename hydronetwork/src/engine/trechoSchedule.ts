// ============================================================================
// DEPRECATED — Re-exports from unified projectSchedule engine
// This file is kept for backward compatibility only.
// ============================================================================

export {
  type TrechoScheduleItem,
  type GanttItem,
  type ScheduleConfig,
  type TrechoInput,
  type ScheduleSummary,
  loadScheduleItems,
  saveScheduleItems,
  loadScheduleConfig,
  saveScheduleConfig,
  addBusinessDays,
  calculateDuration,
  generateSchedule,
  updateScheduleItem,
  generateGanttData,
  getScheduleSummary,
} from '@/lib/engines/projectSchedule';
