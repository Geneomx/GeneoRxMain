import { useMemo } from 'react';
import { useNavigation } from '@react-navigation/native';
import { useFlow, type EditStep } from '@/store/FlowContext';
import { useCheckinDrafts } from '@/store/CheckinDraftContext';
import type { WizardCheckin } from '@/wizard/types';

/** Opens a numbered flow, a single edit screen, or one of the tabs, from anywhere inside the Medication app. */
export function useFlowNav() {
  const navigation = useNavigation();
  const flow = useFlow();
  const { open } = useCheckinDrafts();
  return useMemo(() => {
    const show = (name: string) => navigation.navigate(name as never);
    const first = () => { flow.startFirst(); show('Guided'); };
    const weekly = () => { flow.startWeekly(); show('Guided'); };
    const edit = (step: EditStep) => { flow.edit(step); show('Guided'); };
    /** A new account does its first visit before any weekly check-in. */
    const checkin = () => { if (flow.firstPending) first(); else weekly(); };
    return {
      first, weekly, edit, checkin,
      /** Change a saved check-in in the full form. With no record, a new weekly visit starts. */
      editCheckin: (record: WizardCheckin | null) => { if (!record) { checkin(); return; } open(record); edit('checkin'); },
      /** The step numbers older screens still use: 1 medicines, 2 symptoms, 3 wellbeing, 4 insights, 5 check-in, 6 progress, 8 report. */
      step: (number: number) => {
        if (number === 1) edit('meds');
        else if (number === 2) edit('symptoms');
        else if (number === 3) edit('wellbeing');
        else if (number === 4) edit('insights');
        else if (number === 5) checkin();
        else if (number === 6 || number === 7) show('Progress');
        else if (number === 8) show('Report');
        else show('Home');
      },
    };
  }, [navigation, flow.startFirst, flow.startWeekly, flow.edit, flow.firstPending, open]);
}
