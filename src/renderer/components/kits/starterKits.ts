import { ChartBarIcon, MagnifyingGlassIcon, PresentationChartBarIcon } from '@heroicons/react/24/outline';

export const STARTER_KITS = [
  { id: 'research-brief', skillId: 'web-search', nameKey: 'starterKitResearch', descriptionKey: 'starterKitResearchDescription', promptKey: 'starterKitResearchPrompt', icon: MagnifyingGlassIcon },
  { id: 'workbook-review', skillId: 'excel-workbook', nameKey: 'starterKitWorkbook', descriptionKey: 'starterKitWorkbookDescription', promptKey: 'starterKitWorkbookPrompt', icon: ChartBarIcon },
  { id: 'presentation-draft', skillId: 'pptx-deck', nameKey: 'starterKitPresentation', descriptionKey: 'starterKitPresentationDescription', promptKey: 'starterKitPresentationPrompt', icon: PresentationChartBarIcon },
] as const;
