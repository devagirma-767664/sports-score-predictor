import {
  competitionRulesVersion,
  privacyNoticeVersion,
  type AppLocale,
} from '@kickoff/shared';

export type LegalDocumentKind = 'rules' | 'privacy';

interface LegalSection {
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocumentCopy {
  eyebrow: string;
  title: string;
  intro: string;
  versionLabel: string;
  version: string;
  draftTitle: string;
  draftBody: string;
  contentsLabel: string;
  back: string;
  questionsTitle: string;
  questionsBody: string;
  contact: string;
  sections: LegalSection[];
}

const english: Record<LegalDocumentKind, LegalDocumentCopy> = {
  rules: {
    eyebrow: 'Fair play first',
    title: 'Score challenge rules',
    intro: 'Read these simple rules before sending a score prediction.',
    versionLabel: 'Document version',
    version: competitionRulesVersion,
    draftTitle: 'Launch review required',
    draftBody: 'This is an operational draft. Eligibility, licensing, prize and claim terms must be approved by Ethiopian legal counsel before the public launch.',
    contentsLabel: 'On this page',
    back: 'Back to the score challenge',
    questionsTitle: 'Have a question about the rules?',
    questionsBody: 'Contact the all sport team before entering if anything is unclear.',
    contact: 'Contact the team',
    sections: [
      {
        title: 'Free participation',
        paragraphs: ['The score challenge is free. No purchase, payment or money stake is required. Sponsor support does not change a participant’s chance of winning.'],
      },
      {
        title: 'Who may enter',
        paragraphs: ['Participants must be legally eligible to enter this type of promotion in Ethiopia and must use a phone number they control. Final age and geographic restrictions must be approved before launch.'],
      },
      {
        title: 'One prediction per phone',
        paragraphs: ['Each normalized phone number may submit one prediction for each score challenge.'],
        bullets: [
          'Enter an accurate name and phone number before the displayed deadline.',
          'A submitted score is final and cannot be edited.',
          'Creating multiple identities or using another person’s phone may result in disqualification.',
        ],
      },
      {
        title: 'Result and winner selection',
        paragraphs: ['The administrator verifies the official final score before any winner is selected.'],
        bullets: [
          'Only exact-score predictions are eligible for the prize.',
          'If several people predict the exact score, the earliest submitted prediction wins; the prediction ID breaks an exact timestamp tie.',
          'If no prediction is exact, no winner is selected unless a different rule was clearly announced before entries opened.',
        ],
      },
      {
        title: 'Winner contact and prize',
        paragraphs: ['The team calls the selected winner using the submitted number and manages prize delivery outside this website. The winner may be asked to confirm eligibility. If the entry is invalid or eligibility cannot be confirmed, the entry may be disqualified and a replacement winner selected.'],
      },
      {
        title: 'Match changes and fair operation',
        paragraphs: ['A challenge may be locked, postponed or cancelled when the football match changes, a serious technical problem occurs, or fair operation cannot be maintained. Administrative decisions and winner draws are recorded for review.'],
      },
    ],
  },
  privacy: {
    eyebrow: 'Your information',
    title: 'Privacy notice',
    intro: 'This notice explains what the score challenge collects and how that information is used.',
    versionLabel: 'Document version',
    version: privacyNoticeVersion,
    draftTitle: 'Launch review required',
    draftBody: 'This is an operational draft. The final data-controller identity, retention schedule and participant-rights process must be approved and configured before the public launch.',
    contentsLabel: 'On this page',
    back: 'Back to the score challenge',
    questionsTitle: 'Questions about your information?',
    questionsBody: 'Contact the all sport team to ask how your information is handled or to make a privacy request.',
    contact: 'Contact the team',
    sections: [
      {
        title: 'Information we collect',
        paragraphs: ['When you enter, the platform collects your name, phone number, predicted score, submission time and the versions of the rules and privacy notice you accepted. It also records limited security and aggregate sponsor-ad information.'],
      },
      {
        title: 'Why we use it',
        bullets: [
          'Record your prediction and enforce one entry per phone for each game.',
          'Score entries and select an eligible exact-score winner.',
          'Call the selected winner and keep an auditable competition record.',
          'Protect the service from duplicate, automated or abusive activity.',
        ],
        paragraphs: [],
      },
      {
        title: 'How the phone number is protected',
        paragraphs: ['The service normalizes and hashes the phone number for duplicate checking and stores the contact copy encrypted. Public pages, sponsor reports and winner artwork never show the phone number.'],
      },
      {
        title: 'Who receives information',
        paragraphs: ['Authorized all sport staff may access a selected winner’s contact details. Delivery providers may process limited data needed to host the service or send the private winner notification. Sponsors receive aggregate ad counts only—not participant names or phone numbers.'],
      },
      {
        title: 'Cookies and sponsor measurement',
        paragraphs: ['The browser stores the selected language and may receive a private anonymous viewer cookie so sponsor views and clicks can be counted without exposing a participant identity. Future third-party advertising will require a separate consent review before it is enabled.'],
      },
      {
        title: 'Retention and deletion',
        paragraphs: ['Competition records are kept only for the challenge, prize, dispute, security and legal needs approved for launch. The final retention period and deletion process are not yet configured; the service must not publicly launch until they are documented and implemented.'],
      },
      {
        title: 'Your choices and requests',
        paragraphs: ['You can choose not to enter. You may contact the team to ask about access, correction, deletion, objection or another request available under applicable law. Some records may need to be retained to protect competition integrity or meet legal duties.'],
      },
    ],
  },
};

const amharic: Record<LegalDocumentKind, LegalDocumentCopy> = {
  rules: {
    eyebrow: 'ፍትሐዊ ተሳትፎ',
    title: 'የውጤት ግምት ደንቦች',
    intro: 'የውጤት ግምትዎን ከመላክዎ በፊት እነዚህን ቀላል ደንቦች ያንብቡ።',
    versionLabel: 'የሰነዱ እትም',
    version: competitionRulesVersion,
    draftTitle: 'ከማስጀመር በፊት የሕግ ግምገማ ያስፈልጋል',
    draftBody: 'ይህ የአሠራር ረቂቅ ነው። የብቃት፣ የፈቃድ፣ የሽልማትና የሽልማት መቀበያ ደንቦች ለሕዝብ ከመጀመሩ በፊት በኢትዮጵያ የሕግ ባለሙያ መጽደቅ አለባቸው።',
    contentsLabel: 'በዚህ ገጽ ውስጥ',
    back: 'ወደ ውጤት ግምቱ ይመለሱ',
    questionsTitle: 'ስለ ደንቦቹ ጥያቄ አለዎት?',
    questionsBody: 'ግልጽ ያልሆነ ነገር ካለ ከመሳተፍዎ በፊት የall sport ቡድንን ያነጋግሩ።',
    contact: 'ቡድኑን ያግኙ',
    sections: [
      {
        title: 'ነፃ ተሳትፎ',
        paragraphs: ['የውጤት ግምቱ ነፃ ነው። ግዢ፣ ክፍያ ወይም የገንዘብ ውርርድ አያስፈልግም። የስፖንሰር ድጋፍ የተሳታፊን የማሸነፍ ዕድል አይቀይርም።'],
      },
      {
        title: 'ማን መሳተፍ ይችላል',
        paragraphs: ['ተሳታፊዎች በኢትዮጵያ እንዲህ ባለ ፕሮሞሽን ለመሳተፍ በሕግ ብቁ መሆንና በራሳቸው ቁጥጥር ሥር ያለ ስልክ ቁጥር መጠቀም አለባቸው። የዕድሜና የመኖሪያ ቦታ ገደቦች ከማስጀመር በፊት መጽደቅ አለባቸው።'],
      },
      {
        title: 'በአንድ ስልክ አንድ ግምት',
        paragraphs: ['እያንዳንዱ በአንድ ዓይነት የተቀመጠ ስልክ ቁጥር ለእያንዳንዱ የውጤት ግምት አንድ ጊዜ ብቻ መሳተፍ ይችላል።'],
        bullets: [
          'ከተጠቀሰው የመዝጊያ ሰዓት በፊት ትክክለኛ ስምና ስልክ ቁጥር ያስገቡ።',
          'አንዴ የተላከ ግምት የመጨረሻ ነው፤ ማስተካከል አይቻልም።',
          'ብዙ ማንነቶችን መፍጠር ወይም የሌላ ሰው ስልክ መጠቀም ከውድድሩ ሊያስወጣ ይችላል።',
        ],
      },
      {
        title: 'ውጤትና አሸናፊ ምርጫ',
        paragraphs: ['አሸናፊ ከመመረጡ በፊት አስተዳዳሪው ይፋዊውን የመጨረሻ ውጤት ያረጋግጣል።'],
        bullets: [
          'በትክክል የተገመተ ውጤት ብቻ ለሽልማት ብቁ ነው።',
          'ብዙ ሰዎች ውጤቱን በትክክል ከገመቱ፣ ትክክለኛውን ግምት ቀድሞ ያስገባው ተሳታፊ ያሸንፋል። ሁለት ግምቶች በተመሳሳይ ጊዜ ከገቡ፣ የግምት መለያቸው ውሳኔ ይሰጣል።',
          'ትክክለኛ ግምት ከሌለ ግምት ከመከፈቱ በፊት ሌላ ደንብ በግልጽ ካልተገለጸ አሸናፊ አይመረጥም።',
        ],
      },
      {
        title: 'አሸናፊን ማግኘትና ሽልማት',
        paragraphs: ['ቡድኑ በተላከው ስልክ ቁጥር ለተመረጠው አሸናፊ ይደውላል፤ ሽልማቱንም ከድረ ገጹ ውጭ ያስረክባል። አሸናፊው ብቁነቱን እንዲያረጋግጥ ሊጠየቅ ይችላል። መረጃው ትክክል ካልሆነ ወይም ብቁነት ማረጋገጥ ካልተቻለ ተሳታፊው ሊሰረዝና ሌላ አሸናፊ ሊመረጥ ይችላል።'],
      },
      {
        title: 'የጨዋታ ለውጥና ፍትሐዊ አሠራር',
        paragraphs: ['የእግር ኳስ ጨዋታው ሲቀየር፣ ከባድ የቴክኒክ ችግር ሲከሰት ወይም ፍትሐዊ አሠራርን ማስቀጠል ሳይቻል የውጤት ግምቱ ሊዘጋ፣ ሊራዘም ወይም ሊሰረዝ ይችላል። የአስተዳደር ውሳኔዎችና የአሸናፊ ምርጫዎች ለማጣራት ይመዘገባሉ።'],
      },
    ],
  },
  privacy: {
    eyebrow: 'የእርስዎ መረጃ',
    title: 'የግል መረጃ አጠባበቅ ማስታወቂያ',
    intro: 'ይህ ማስታወቂያ የውጤት ግምቱ የሚሰበስበውን መረጃና መረጃው እንዴት እንደሚጠቀም ያብራራል።',
    versionLabel: 'የሰነዱ እትም',
    version: privacyNoticeVersion,
    draftTitle: 'ከማስጀመር በፊት የሕግ ግምገማ ያስፈልጋል',
    draftBody: 'ይህ የአሠራር ረቂቅ ነው። የመረጃ ተቆጣጣሪው ሕጋዊ ስም፣ የመረጃ ማቆያ ጊዜና የተሳታፊ መብት መጠየቂያ ሂደት ለሕዝብ ከመጀመሩ በፊት መጽደቅና መዘጋጀት አለበት።',
    contentsLabel: 'በዚህ ገጽ ውስጥ',
    back: 'ወደ ውጤት ግምቱ ይመለሱ',
    questionsTitle: 'ስለ መረጃዎ ጥያቄ አለዎት?',
    questionsBody: 'መረጃዎ እንዴት እንደሚያዝ ለመጠየቅ ወይም የግል መረጃ ጥያቄ ለማቅረብ የall sport ቡድንን ያነጋግሩ።',
    contact: 'ቡድኑን ያግኙ',
    sections: [
      {
        title: 'የምንሰበስበው መረጃ',
        paragraphs: ['ሲሳተፉ መድረኩ ስምዎን፣ ስልክ ቁጥርዎን፣ የገመቱትን ውጤት፣ የላኩበትን ጊዜና የተቀበሏቸውን የደንብና የግል መረጃ ማስታወቂያ እትሞች ይሰበስባል። ውስን የደህንነትና ጠቅላላ የስፖንሰር ማስታወቂያ መረጃም ይመዘገባል።'],
      },
      {
        title: 'መረጃውን ለምን እንጠቀማለን',
        paragraphs: [],
        bullets: [
          'ግምትዎን ለመመዝገብና በአንድ ጨዋታ በአንድ ስልክ አንድ ተሳትፎ ብቻ መኖሩን ለማረጋገጥ።',
          'ግምቶችን ለማስቆጠርና ብቁ የሆነ ትክክለኛ ውጤት ገማች አሸናፊ ለመምረጥ።',
          'ለተመረጠው አሸናፊ ለመደወልና ሊጣራ የሚችል የውድድር መዝገብ ለመጠበቅ።',
          'አገልግሎቱን ከተደጋጋሚ፣ አውቶማቲክ ወይም አላግባብ አጠቃቀም ለመጠበቅ።',
        ],
      },
      {
        title: 'ስልክ ቁጥሩ እንዴት ይጠበቃል',
        paragraphs: ['ስርዓቱ ተደጋጋሚ ተሳትፎን ለመከላከል ስልክ ቁጥሩን በአንድ ዓይነት ቅርጽ ያስቀምጥና በማይነበብ መለያ ይቀይረዋል፤ የመገናኛ ቅጂውንም በምስጠራ ያከማቻል። የሕዝብ ገጾች፣ የስፖንሰር ሪፖርቶችና የአሸናፊ ባነሮች ስልክ ቁጥሩን አያሳዩም።'],
      },
      {
        title: 'መረጃውን ማን ያገኛል',
        paragraphs: ['ፈቃድ ያላቸው የall sport ሠራተኞች የተመረጠውን አሸናፊ የመገናኛ መረጃ ሊያዩ ይችላሉ። የአገልግሎት አቅራቢዎች ድረ ገጹን ለማስተናገድ ወይም የግል የአሸናፊ ማሳወቂያ ለመላክ የሚያስፈልገውን ውስን መረጃ ሊያቀናብሩ ይችላሉ። ስፖንሰሮች የሚያገኙት ጠቅላላ የማስታወቂያ ቁጥር ብቻ ነው፤ የተሳታፊ ስምና ስልክ ቁጥር አያገኙም።'],
      },
      {
        title: 'ኩኪዎችና የስፖንሰር መለኪያ',
        paragraphs: ['አሳሹ የመረጡትን ቋንቋ ያስቀምጣል፤ የተሳታፊን ማንነት ሳያሳይ የስፖንሰር እይታና ጠቅታ ለመቁጠር የግል የሆነ ስም-አልባ የተመልካች ኩኪ ሊያገኝ ይችላል። ወደፊት የሚጨመር የሌላ ወገን ማስታወቂያ ከመከፈቱ በፊት የተለየ የፈቃድ ግምገማ ያስፈልገዋል።'],
      },
      {
        title: 'መረጃ ማቆያና መሰረዝ',
        paragraphs: ['የውድድር መዝገቦች ለግምቱ፣ ለሽልማቱ፣ ለቅሬታ ማጣራት፣ ለደህንነትና ለተፈቀዱ የሕግ ፍላጎቶች እስከሚያስፈልጉ ድረስ ብቻ ይቀመጣሉ። የመጨረሻው የማቆያ ጊዜና የመሰረዝ ሂደት ገና አልተዘጋጀም፤ በሰነድ ተቀምጦ ተግባራዊ ሳይሆን አገልግሎቱ ለሕዝብ መጀመር የለበትም።'],
      },
      {
        title: 'ምርጫዎችዎና ጥያቄዎችዎ',
        paragraphs: ['አለመሳተፍን መምረጥ ይችላሉ። በሕግ የሚፈቀድልዎትን መረጃ ማየት፣ ማስተካከል፣ ማሰረዝ፣ መቃወም ወይም ሌላ ጥያቄ ለማቅረብ ቡድኑን ማነጋገር ይችላሉ። የውድድሩን ፍትሐዊነት ለመጠበቅ ወይም የሕግ ግዴታን ለመወጣት አንዳንድ መዝገቦች መቀመጥ ሊኖርባቸው ይችላል።'],
      },
    ],
  },
};

export function legalDocument(locale: AppLocale, kind: LegalDocumentKind): LegalDocumentCopy {
  return (locale === 'am' ? amharic : english)[kind];
}
