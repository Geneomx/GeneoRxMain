/**
 * Postpartum recovery and feeding guidance shown on the postpartum tiles.
 * General education only. PROVISIONAL: the client's clinician must review this text before release.
 * Warning signs follow the widely used POST-BIRTH list (AWHONN).
 */
export type PostpartumTopic = 'physical' | 'feeding';

export interface TopicSection { title: string; points: string[]; tone?: 'urgent' | 'call' }

export const POSTPARTUM_TOPICS: Record<PostpartumTopic, { title: string; intro: string; sections: TopicSection[] }> = {
  physical: {
    title: 'Physical Recovery',
    intro: 'Your body needs time to heal after birth, whether you had a vaginal birth or a cesarean.',
    sections: [
      { title: 'Bleeding', points: [
        'Bleeding (lochia) is normal for up to about 6 weeks and should slowly get lighter and change from red to pink or brown.',
        'Use pads, not tampons, until your care team says otherwise.',
      ] },
      { title: 'Healing and pain', points: [
        'Soreness, cramps and tiredness are common in the first weeks.',
        'Keep stitches or a cesarean wound clean and dry, and take pain relief as your care team advised.',
        'Avoid lifting anything heavier than your baby until you are told it is safe.',
      ] },
      { title: 'Rest and eating well', points: [
        'Sleep when your baby sleeps when you can, and accept help with meals and chores.',
        'Drink plenty of water and keep taking your vitamins if your care team advised it.',
      ] },
      { tone: 'urgent', title: 'Call emergency services if you have', points: [
        'Chest pain',
        'Trouble breathing or shortness of breath',
        'Seizures',
        'Thoughts of hurting yourself or your baby',
      ] },
      { tone: 'call', title: 'Call your care team if you have', points: [
        'Bleeding that soaks through one pad an hour, or blood clots the size of an egg or bigger',
        'An incision that is not healing, is red, or is leaking',
        'A red, swollen or painful leg that is warm to the touch',
        'A temperature of 100.4°F (38°C) or higher',
        'A headache that does not go away, or changes in your vision',
      ] },
    ],
  },
  feeding: {
    title: 'Feeding Support',
    intro: 'However you feed your baby, breast milk, formula or both, support is available.',
    sections: [
      { title: 'Feeding cues', points: [
        'Newborns usually feed 8 to 12 times in 24 hours.',
        'Early signs of hunger include stirring, rooting and bringing hands to the mouth. Crying is a late sign.',
      ] },
      { title: 'Is my baby getting enough?', points: [
        'By about day 5, most babies have 6 or more wet diapers a day.',
        'Your baby\'s weight is checked at early visits. Ask your care team if you are worried.',
      ] },
      { title: 'Breastfeeding comfort', points: [
        'A deep latch helps prevent sore nipples. A lactation consultant can check the latch with you.',
        'Some tenderness is common at first; cracked or bleeding nipples are a reason to ask for help.',
      ] },
      { tone: 'call', title: 'Call your care team if', points: [
        'A breast is red, hot, painful or lumpy, or you have a fever or flu-like symptoms',
        'Your baby has fewer wet diapers, seems very sleepy, or is hard to wake for feeds',
        'Your baby\'s skin or eyes look more yellow',
      ] },
    ],
  },
};
