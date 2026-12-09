/**
 * Weekly pregnancy and postpartum content for GeneoRx Maternal.
 * General education only, grouped by stage. The client's clinician must review this text before release;
 * keep it in one place so it can be swapped for approved or licensed content without touching screens.
 */

export interface StageContent {
  from: number;
  to: number;
  /** "the size of a lemon" style comparison, shown on the week card. */
  size: string;
  baby: string;
  symptoms: string[];
  carePlan: string[];
  learnTitle: string;
  learn: string;
  focus: string[];
}

export const PREGNANCY_STAGES: StageContent[] = [
  {
    from: 0, to: 7, size: 'a blueberry',
    baby: 'Your baby is very small but growing fast. The heart begins to beat and the brain and spinal cord start to form.',
    symptoms: ['Tiredness', 'Nausea or vomiting', 'Tender breasts', 'Needing to pee more often'],
    carePlan: ['Book your first prenatal visit', 'Take a daily prenatal vitamin with folic acid', 'Review every medicine and supplement with your doctor'],
    learnTitle: 'Early pregnancy: what is normal',
    learn: 'Mild cramps and spotting can happen early on. Heavy bleeding, strong one-sided pain or feeling faint need a call to your care team the same day.',
    focus: ['Take your prenatal vitamin', 'Book your first visit', 'Drink water regularly', 'Rest when you feel tired'],
  },
  {
    from: 8, to: 13, size: 'a lime',
    baby: 'All the major organs are forming. Fingers and toes appear, and your baby starts to move, though you cannot feel it yet.',
    symptoms: ['Nausea may be at its strongest', 'Mood changes', 'Bloating', 'Food likes and dislikes'],
    carePlan: ['First-trimester blood tests', 'Dating ultrasound', 'Ask about first-trimester screening options'],
    learnTitle: 'Managing morning sickness',
    learn: 'Small, frequent meals and plenty of fluids help many people. If you cannot keep fluids down for a day, tell your care team.',
    focus: ['Eat small meals often', 'Keep fluids up', 'Note questions for your visit', 'Take your prenatal vitamin'],
  },
  {
    from: 14, to: 17, size: 'a lemon',
    baby: 'Your baby can make faces, squint and suck a thumb. Bones are getting harder.',
    symptoms: ['More energy for many people', 'Stuffy nose', 'Aches low in the belly as it grows'],
    carePlan: ['Ask about second-trimester screening', 'Keep up regular visits', 'Check your blood pressure as advised'],
    learnTitle: 'The second trimester',
    learn: 'Many people feel better now. It is a good time to plan gentle exercise, ask about classes, and talk about work and leave.',
    focus: ['Stay active with gentle exercise', 'Log your blood pressure', 'Plan prenatal classes', 'Take your prenatal vitamin'],
  },
  {
    from: 18, to: 22, size: 'a banana',
    baby: 'You may start to feel the first flutters. Your baby can hear sounds, and the anatomy scan checks how everything is growing.',
    symptoms: ['First baby movements', 'Back ache', 'Leg cramps', 'Heartburn'],
    carePlan: ['Anatomy ultrasound (around 18–22 weeks)', 'Regular blood pressure checks'],
    learnTitle: 'Your anatomy scan',
    learn: 'This detailed ultrasound looks at your baby\'s growth, organs and the placenta. Bring your questions and someone for support if you like.',
    focus: ['Note when you feel movements', 'Log your blood pressure', 'Sleep on your side', 'Stay hydrated'],
  },
  {
    from: 23, to: 27, size: 'an ear of corn',
    baby: 'Your baby\'s lungs and brain are developing quickly, and your baby responds to your voice.',
    symptoms: ['Swelling in feet and ankles', 'Trouble sleeping', 'Braxton Hicks tightenings'],
    carePlan: ['Glucose screening (around 24–28 weeks)', 'Blood count check', 'Ask about the whooping cough vaccine'],
    learnTitle: 'Preeclampsia warning signs',
    learn: 'Call your care team if you have a severe headache, changes in vision, pain under the ribs, or sudden swelling of the face or hands.',
    focus: ['Complete your daily check-in', 'Monitor blood pressure', 'Stay active', 'Prepare for your glucose test'],
  },
  {
    from: 28, to: 32, size: 'an eggplant',
    baby: 'Your baby opens their eyes, has regular sleep and wake times, and is putting on weight.',
    symptoms: ['Shortness of breath', 'Heartburn', 'Needing to pee often again', 'Tiredness returns'],
    carePlan: ['Visits usually every 2 weeks', 'Whooping cough vaccine (27–36 weeks)', 'Learn your baby\'s movement pattern'],
    learnTitle: 'Getting to know your baby\'s movements',
    learn: 'Learn what is normal for your baby. If movements slow down or change, contact your care team straight away. Do not wait until the next day.',
    focus: ['Notice your baby\'s movements', 'Monitor blood pressure', 'Start a birth plan', 'Rest with your feet up'],
  },
  {
    from: 33, to: 36, size: 'a honeydew melon',
    baby: 'Your baby\'s lungs are maturing and your baby is settling into position for birth.',
    symptoms: ['Pressure low in the pelvis', 'Trouble sleeping', 'More frequent tightenings'],
    carePlan: ['Group B strep test (around 36–37 weeks)', 'Talk through your birth plan', 'Plan your route to the hospital'],
    learnTitle: 'Preparing for birth',
    learn: 'Pack your bag, install the car seat, and know who to call when labor starts or your waters break.',
    focus: ['Pack your hospital bag', 'Notice your baby\'s movements', 'Monitor blood pressure', 'Finish your birth plan'],
  },
  {
    from: 37, to: 45, size: 'a small watermelon',
    baby: 'Your baby is full term and ready to meet you. Most babies arrive within two weeks either side of the due date.',
    symptoms: ['Tightenings that come and go', 'Loss of the mucus plug', 'Feeling ready to be done'],
    carePlan: ['Weekly visits', 'Know the signs of labor', 'Discuss what happens if you go past your due date'],
    learnTitle: 'Signs that labor is starting',
    learn: 'Regular, stronger contractions, your waters breaking, or bleeding are reasons to call. Call straight away if movements slow down.',
    focus: ['Notice your baby\'s movements', 'Keep your bag ready', 'Rest when you can', 'Keep your phone charged'],
  },
];

export interface PostpartumStage { from: number; to: number; focus: string[] }

export const POSTPARTUM_STAGES: PostpartumStage[] = [
  { from: 0, to: 1, focus: ['Rest and accept help', 'Track bleeding and pain', 'Feed your baby on cue', 'Take medicines as prescribed'] },
  { from: 2, to: 5, focus: ['Complete your postpartum wellness check-in', 'Monitor mood, sleep and energy', 'Track recovery (bleeding, pain)', 'Get feeding support'] },
  { from: 6, to: 12, focus: ['Attend your postpartum check-up', 'Monitor mood, sleep and energy', 'Talk about birth control', 'Ease back into activity'] },
  { from: 13, to: 104, focus: ['Keep checking in on your mood', 'Keep up your own appointments', 'Move your body gently', 'Ask for support when you need it'] },
];

export function stageForWeek(week: number): StageContent {
  return PREGNANCY_STAGES.find(s => week >= s.from && week <= s.to) ?? PREGNANCY_STAGES[PREGNANCY_STAGES.length - 1];
}

export function postpartumStage(week: number): PostpartumStage {
  return POSTPARTUM_STAGES.find(s => week >= s.from && week <= s.to) ?? POSTPARTUM_STAGES[POSTPARTUM_STAGES.length - 1];
}

export const TRIMESTER_NAMES: Record<1 | 2 | 3, string> = { 1: 'First Trimester', 2: 'Second Trimester', 3: 'Third Trimester' };
export const TRIMESTER_SHORT: Record<1 | 2 | 3, string> = { 1: 'first trimester', 2: 'second trimester', 3: 'third trimester' };
