// Englische Fassung von Datenschutzerklärung und Impressum (Übersetzung; maßgeblich ist die deutsche Fassung).
// Beim Ändern von content.ts hier mitziehen.

import { operatorComplete, type Operator } from './operator';
import type { Block, LegalDoc } from './content';

export const LEGAL_UPDATED_EN = '11 December 2026';

const MISSING = 'The operator details will be added before publication.';
const BINDING = 'This is a translation for your convenience. The German version is legally binding.';

function operatorBlocks(op: Operator): Block[] {
  if (!operatorComplete(op)) return [MISSING];
  return [`${op.name}\n${op.street}\n${op.city}\nGermany`, `Email: [${op.email}](mailto:${op.email})`];
}

export function privacyDocEn(op: Operator): LegalDoc {
  return {
    lang: 'en',
    title: 'Privacy policy',
    intro: `Last updated: ${LEGAL_UPDATED_EN}. This policy applies to the “Noppi Bricks” app in the browser and as an Android app. ${BINDING}`,
    sections: [
      { title: 'Controller', blocks: operatorBlocks(op) },
      {
        title: 'In short',
        blocks: [
          {
            list: [
              'No ads, no analytics or tracking services, no selling of data.',
              'Without an online account, your collection, instructions and photos stay on your device.',
              'Data only leaves your device when you use one of the online features described below.',
              'PDF instructions are never uploaded.',
            ],
          },
        ],
      },
      {
        title: 'Data on your device',
        blocks: [
          'The app stores sets, instructions (PDF), step splits, build progress, photos, parts lists and settings in the storage of the browser or the app on your device. The operator has no access to it.',
          'Which holidays you celebrate and how far you are in the advent calendar stays on this device only; it is neither synced nor backed up. The app works out the holiday dates itself from the date.',
          'Birthdays you enter in the settings (name or nickname, day and month – no year) and the sticker book also stay on this device and are never transferred to online storage. They are only included in your backup file so that they are not lost when you switch to a new device. The app works out the collection birthday and the year in review on the device from your sets.',
          'You delete this data by deleting sets in the app, clearing the site data in your browser or uninstalling the app. A backup (ZIP file) is a file on your device – where it goes after that is up to you.',
          'The app does not set cookies for advertising or analytics. It only stores what the features need (e.g. the sign-in to your online account or whether a help tip has already been shown).',
        ],
      },
      {
        title: 'Hosting of the app',
        blocks: [
          'The app is delivered via GitHub Pages (GitHub, Inc., USA). When the app loads, the server processes technically necessary data: IP address, time, requested file and browser identifier. This is necessary to deliver the app securely (Art. 6(1)(f) GDPR). GitHub also processes data in the USA, based on the EU-US Data Privacy Framework and the EU Standard Contractual Clauses. More in [GitHub’s privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).',
        ],
      },
      {
        title: 'Online account (optional)',
        blocks: [
          'With an online account, your data is synced between phone, tablet and PC. For this the app uses Supabase (Supabase, Inc., USA) with servers in Frankfurt am Main, Germany.',
          'Processed data: email address, password (only as an encrypted hash), the secret for the authenticator code, sign-in times and IP addresses (Supabase security log) and the synced content: sets with notes, prices and storage locations, step splits, build progress and build time, missing parts, set and diary photos, custom brands, settings and – if entered – your Rebrickable key. PDF instructions are not uploaded.',
          'The purpose is syncing between your devices (Art. 6(1)(b) GDPR). Every row in the database is tied to your account by a security rule; access is only possible with your password and authenticator code.',
          'The data is kept until you delete it. Under Settings → Online account → “Delete account” your account and all data and photos stored online are deleted; the data on your devices is kept.',
          'A data processing agreement is in place with Supabase. Transfers to the USA (e.g. for maintenance) are based on the EU Standard Contractual Clauses. More in [Supabase’s privacy policy](https://supabase.com/privacy).',
        ],
      },
      {
        title: 'Noppi Bricks Plus',
        blocks: [
          'Plus is purchased in the Android app via Google Play (Google Ireland Limited, Ireland). Payment data is processed exclusively by Google; [Google’s privacy policy](https://policies.google.com/privacy) applies.',
          'The operator only receives the purchase confirmation from Google (product, purchase ID, term, status). It is stored with your online account so that Plus is unlocked on all your devices, and sent back to Google for verification (Art. 6(1)(b) GDPR). The app also counts how often you use the instructions search and the barcode search each month to keep within the quota.',
        ],
      },
      {
        title: 'Instructions search, set details and barcode',
        blocks: [
          'These features are only available with an online account. The app sends the brand, set number, set name or the digits of the barcode to a server function at Supabase (Frankfurt). It searches the brands’ websites, brickset.com and the search service Tavily (Tavily, USA) and downloads PDFs it finds directly from the respective page. These services only receive the search terms – not your IP address, email address or other details about you.',
          'The camera image used for barcode scanning is only analysed on your device.',
        ],
      },
      {
        title: 'Rebrickable',
        blocks: [
          'If you enter your own Rebrickable key, the app requests set details, parts lists and build ideas directly from your device at rebrickable.com. Set or part numbers, your key and – for technical reasons – your IP address are sent to Rebrickable. The app loads pictures of sets and parts from cdn.rebrickable.com.',
        ],
      },
      {
        title: 'Image recognition with Brickognize',
        blocks: [
          '“Read parts list from instructions” and “Find a part by photo” use the image recognition service Brickognize (api.brickognize.com). Only after you agree does the app send small images of single parts from the instructions or a downscaled photo without location data – never whole pages or the PDF. For technical reasons the service receives your IP address.',
          'The legal basis is your consent (Art. 6(1)(a) GDPR). You can withdraw it at any time under Settings → Privacy; the app will then ask again before the next use.',
        ],
      },
      {
        title: 'Pictures and links from other sites',
        blocks: [
          'Set pictures found when adding a set are loaded directly from the brand’s website or from Rebrickable. The respective server receives your IP address.',
          'Links (e.g. price comparison, brand websites, instructions on Rebrickable, Google Drive) only open when you tap them. The privacy policies of the respective providers apply there.',
        ],
      },
      {
        title: 'Your rights',
        blocks: [
          'You have the right of access (Art. 15 GDPR), rectification (Art. 16), erasure (Art. 17), restriction of processing (Art. 18), data portability (Art. 20) and to object (Art. 21). You can withdraw consent you have given at any time with effect for the future. Please contact the address above.',
          'You can also lodge a complaint with a data protection supervisory authority, for example in your country of residence (Art. 77 GDPR).',
        ],
      },
      {
        title: 'Changes',
        blocks: ['When new features are added, this policy will be updated. The current version in the app applies.'],
      },
    ],
  };
}

export function imprintDocEn(op: Operator): LegalDoc {
  return {
    lang: 'en',
    title: 'Legal notice',
    intro: BINDING,
    sections: [
      { title: 'Information pursuant to § 5 DDG (German Digital Services Act)', blocks: operatorBlocks(op) },
      {
        title: 'Responsible for the content pursuant to § 18(2) MStV',
        blocks: operatorComplete(op) ? [`${op.name}, address as above`] : [MISSING],
      },
      {
        title: 'Trademarks',
        blocks: [
          'LEGO® is a trademark of the LEGO Group, which does not sponsor, authorise or endorse this app. All other trademarks and brand names belong to their respective owners. Noppi Bricks is an independent project and not affiliated with any of the brands mentioned.',
        ],
      },
      {
        title: 'Data sources',
        blocks: [
          'Set and part data and build ideas come from [Rebrickable](https://rebrickable.com/), image recognition from [Brickognize](https://brickognize.com/). Building instructions belong to the respective brands; the app only downloads them to your device for your personal use.',
        ],
      },
      {
        title: 'Consumer dispute resolution',
        blocks: ['We are neither willing nor obliged to take part in dispute resolution proceedings before a consumer arbitration board.'],
      },
    ],
  };
}
