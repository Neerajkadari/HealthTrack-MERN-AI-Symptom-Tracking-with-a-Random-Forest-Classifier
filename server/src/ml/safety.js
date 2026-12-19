/**
 * ml/safety.js
 * -----------------------------------------------------------------------------
 * Purpose: two text jobs that sit around the model.
 *
 *   1. checkRedFlags - fixed phrase rules that spot emergency warning signs in
 *      the patient's own words. These are deliberately NOT part of the model:
 *      a model mistake must never be able to hide "chest pain".
 *   2. matchVocabulary - turn a free-text symptom description ("throwing up")
 *      into the model's own symptom names ("Vomiting").
 *
 * Both are plain string work with no dependencies, which keeps them testable.
 */

// The emergency phrases, written from widely published warning-sign lists
// (stroke FAST signs, heart-attack warning lists, general first-aid guidance).
// Each rule fires at most once per entry.
const RED_FLAG_RULES = [
  {
    code: 'chest_pain',
    label: 'Chest pain',
    phrases: ['chest pain', 'chest tightness', 'pressure in my chest', 'chest pressure'],
    message: 'Chest pain can signal a heart or lung emergency.',
  },
  {
    code: 'breathing',
    label: 'Difficulty breathing',
    phrases: ['breathless', 'shortness of breath', 'short of breath', 'difficulty breathing', "can't breathe", 'cannot breathe', 'trouble breathing'],
    message: 'Struggling to breathe needs urgent medical attention.',
  },
  {
    code: 'one_sided_weakness',
    label: 'One-sided weakness',
    phrases: ['weakness of one body side', 'one side weak', 'weakness on one side', 'arm weakness', 'face drooping', 'facial droop'],
    message: 'Weakness or drooping on one side is a possible stroke warning.',
  },
  {
    code: 'slurred_speech',
    label: 'Slurred speech',
    phrases: ['slurred speech', 'slurring', 'difficulty speaking'],
    message: 'Slurred speech is a possible stroke warning.',
  },
  {
    code: 'confusion',
    label: 'Confusion or reduced awareness',
    phrases: ['confusion', 'confused', 'altered sensorium', 'disoriented', 'fainted', 'passed out', 'unconscious', 'coma'],
    message: 'Sudden confusion or loss of consciousness can be medically urgent.',
  },
  {
    code: 'coughing_blood',
    label: 'Coughing blood',
    phrases: ['blood in sputum', 'coughing blood', 'coughing up blood', 'cough blood'],
    message: 'Coughing up blood warrants urgent medical review.',
  },
  {
    code: 'internal_bleeding',
    label: 'Possible internal bleeding',
    phrases: ['stomach bleeding', 'vomiting blood', 'blood in stool', 'black stool', 'bloody stool'],
    message: 'Signs of internal bleeding need emergency care.',
  },
  {
    code: 'fast_heart_rate',
    label: 'Very fast heart rate',
    phrases: ['fast heart rate', 'racing heart', 'heart racing', 'palpitations'],
    message: 'A racing heart together with other symptoms can be urgent.',
  },
];

// Everyday words people type, mapped to the dataset's own column names.
const SYNONYMS = {
  fever: 'High Fever',
  temperature: 'High Fever',
  tired: 'Fatigue',
  exhausted: 'Fatigue',
  'short of breath': 'Breathlessness',
  'shortness of breath': 'Breathlessness',
  "can't breathe": 'Breathlessness',
  'throwing up': 'Vomiting',
  'sore throat': 'Patches In Throat',
  'runny nose': 'Runny Nose',
  'belly pain': 'Abdominal Pain',
  'stomach ache': 'Stomach Pain',
  'tummy ache': 'Stomach Pain',
  dizzy: 'Dizziness',
  itchy: 'Itching',
  rash: 'Skin Rash',
  chills: 'Chills',
  'joint ache': 'Joint Pain',
  'body ache': 'Muscle Pain',
  'loose motion': 'Diarrhoea',
  diarrhea: 'Diarrhoea',
  'pounding heart': 'Fast Heart Rate',
  'racing heart': 'Fast Heart Rate',
};

// Words that, when they appear immediately before a phrase, mean the patient
// does NOT have it. "no chest pain" must not raise the chest pain rule.
const NEGATION = /\b(no|not|without|denies|never)\s+(any\s+)?$/;

/** Lower-case and collapse spaces so phrase matching is predictable. */
function normalise(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\u2019/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Find emergency phrases in a piece of free text.
 * Simple negation is skipped: "no chest pain" does not fire the rule.
 *
 * @param {string} text the patient's own words
 * @returns {{code: string, label: string, message: string, matchedPhrase: string}[]}
 */
function checkRedFlags(text) {
  const haystack = normalise(text);
  const hits = [];
  if (!haystack) return hits;

  for (const rule of RED_FLAG_RULES) {
    for (const phrase of rule.phrases) {
      const index = haystack.indexOf(phrase);
      if (index === -1) continue;
      // Look at the few words just before the phrase for a negation.
      if (NEGATION.test(haystack.slice(Math.max(0, index - 12), index))) continue;
      hits.push({ code: rule.code, label: rule.label, message: rule.message, matchedPhrase: phrase });
      break; // one hit per rule per entry is enough
    }
  }
  return hits;
}

/**
 * Turn free text into the model's symptom names.
 *
 * Two passes: exact word matches against the model's own vocabulary, then the
 * synonym list for the everyday words the dataset does not contain.
 *
 * @param {string} text patient's description and notes
 * @param {string[]} vocabulary display names the model knows, e.g. "High Fever"
 * @returns {string[]} matched names, in the order found, no duplicates
 */
function matchVocabulary(text, vocabulary) {
  const haystack = normalise(text);
  const found = [];
  if (!haystack) return found;

  // Pass 1: the model's own names, matched on word boundaries.
  for (const name of vocabulary) {
    const pattern = new RegExp(`\\b${name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
    if (pattern.test(haystack) && !found.includes(name)) found.push(name);
  }

  // Pass 2: everyday words that mean one of those names.
  for (const [phrase, name] of Object.entries(SYNONYMS)) {
    if (haystack.includes(phrase) && vocabulary.includes(name) && !found.includes(name)) {
      found.push(name);
    }
  }
  return found;
}

module.exports = { RED_FLAG_RULES, SYNONYMS, checkRedFlags, matchVocabulary, normalise };
