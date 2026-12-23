import {
  BriefcaseBusiness,
  CalendarClock,
  ChartNoAxesCombined,
  ClipboardList,
  Compass,
  FileSearch,
  FileSpreadsheet,
  FileText,
  Landmark,
  Layers,
  Presentation,
  Scale,
  TableProperties,
  Workflow,
  type LucideProps,
} from 'lucide-react';
import type { UseCaseIconName } from '@/lib/useCasesData';

const ICON_MAP = {
  FileSpreadsheet,
  Presentation,
  FileSearch,
  FileText,
  TableProperties,
  CalendarClock,
  Landmark,
  Workflow,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  ClipboardList,
  Scale,
  Layers,
  Compass,
};

export function UseCaseIcon({
  name,
  ...props
}: { name: UseCaseIconName } & LucideProps) {
  const Icon = ICON_MAP[name];
  return <Icon {...props} />;
}
