import { useFlowNav } from '@/navigation/useFlowNav';
import type { WizardCheckin } from '@/wizard/types';

/** Opens a saved check-in in the full form; with no record, starts this week's check-in. */
export function useEditCheckin() {
  const nav = useFlowNav();
  return (record: WizardCheckin | null) => nav.editCheckin(record);
}
