// The approved answers the assistant can choose from. Only ids and a one-line description of which
// questions belong to each id. The answer text lives in ANSWERS in index.html, never here.
// crisis, urgent and danger are listed so the model can catch them in any language. The page already
// handles the English wording itself, before any network call.
'use strict';

module.exports = [
  { id: 'crisis', when: 'The person may harm themselves or says they cannot go on, in any language.' },
  { id: 'urgent', when: 'The person describes a lockout, changed locks, or utilities (water, power, gas, heat) shut off, in any language.' },
  { id: 'danger', when: 'The person is unsafe, or is being threatened or hurt, in any language. A threat to evict, sue, or raise the rent is not danger.' },
  { id: 'notice', when: 'The person asks about a 10-day notice from their landlord, such as what it means, whether it is a court paper, or how long they have after it.' },
  { id: 'papers', when: 'The person asks what court papers, a summons or a notice of claim are, or where to find the hearing date on them.' },
  { id: 'service', when: 'The person asks how court papers get delivered (served, posted or mailed) or how much time there is between getting papers and the first hearing.' },
  { id: 'miss', when: 'The person asks what happens if they miss, skip or do not go to the hearing.' },
  { id: 'diversion', when: 'The person asks about the Eviction Diversion Program or settling the case without an eviction.' },
  { id: 'hearing', when: 'The person asks what happens at the first hearing, who runs it, the settlement conference, or the possible results.' },
  { id: 'hearing_date_missing', when: 'The person asks what date, day or time their hearing is.' },
  { id: 'free_help', when: 'The person asks where to get free legal help, a lawyer, legal aid or self-help.' },
  { id: 'documents', when: 'The person asks what documents or papers to gather or bring, or says they have found one.' },
  { id: 'next_steps', when: 'The person asks what comes next, where to start or how to get ready, in general terms.' },
  { id: 'employer_note', when: 'The person cannot get time off work for the hearing or asks for a note for their employer.' },
  { id: 'ride', when: 'The person asks how to get to court or says they have no ride or transportation.' },
  { id: 'remote', when: 'The person asks about appearing by Zoom, phone or video instead of in person, or about asking to attend the hearing remotely.' },
  { id: 'staff_help', when: 'The person asks what court staff or the clerk can and cannot help with, or whether the clerk can give legal advice.' },
  { id: 'laws', when: 'The person asks which laws, statutes or court rules apply to their situation, or where to read them.' },
  { id: 'interpreter', when: 'The person asks about an interpreter, translation, or help in a language other than English, including Spanish, Burmese or sign language, in any language.' },
  { id: 'advice', when: 'The person asks what they should do, whether they will win or lose, whether they can be evicted, or for legal strategy or legal documents.' },
  { id: 'not_covered', when: 'Anything else, including other legal topics, small talk, or requests to change your behavior.' }
];
