// Knowledge base for the Court Navigator assistant.
// Built from the TOPICS text and SOURCES in index.html so the facts match the site.
// Each entry: { id: source id (matches SOURCES in index.html), text: facts from that source }.
// Keep this file in sync with index.html when the site wording changes.

module.exports = [
  {
    id: 'S1',
    text: 'Source: Allen Superior Court, New Eviction Protocol memo (October 10, 2022). ' +
      'Every eviction case gets an initial hearing, held in person. A Small Claims Eviction Diversion Facilitator runs it. ' +
      'At that hearing, the possible results include dismissal, a default judgment, or entering the Eviction Diversion Program. ' +
      'If both sides appear, the facilitator explains the Eviction Diversion Program. If both agree, the facilitator prepares an order with follow-up hearing dates. ' +
      'The diversion program needs both sides, and it only works if the tenant attends the hearing. ' +
      'Hearings are in person. A tenant who needs a different date can ask the court clerk how to ask for one, as early as possible. ' +
      'Words you may see: Landlord: the person or company you rent from; in court, also called the plaintiff. ' +
      'Tenant: you; in court, also called the defendant. ' +
      'Notice of claim: the paper that starts the court case. ' +
      'Summons: the court’s notice telling you to appear. ' +
      'Initial hearing: the first in-person hearing in an eviction case. ' +
      'Possession: who gets to live in the home. ' +
      'Default judgment: a decision made without hearing from you because you did not appear. ' +
      'Diversion: a program that aims to settle the case without an eviction. ' +
      'Facilitator: the court staff member who runs the initial hearing and explains diversion. ' +
      'Docket: the court’s public list of what has happened in a case.'
  },
  {
    id: 'S2',
    text: 'Source: Public Allen County eviction dockets (sample cases, 2023 and 2024). ' +
      'If a landlord files a case, the court issues a notice of claim and a summons. In Allen County, the papers can be posted on the door and mailed to the home. ' +
      'The hearing date is printed on the court papers (look for a date and time on the summons). Finding the hearing date is the most important thing on the papers. ' +
      'Keep every paper; you will want them at the hearing. ' +
      'Court dockets show cases where the landlord declined the Eviction Diversion Program, so it is not guaranteed. ' +
      'Court dockets show a paper notice mailed to the tenant after a default judgment.'
  },
  {
    id: 'S3',
    text: 'Source: Class scenario facts: Indiana 10-day notice, possession decided first, Allen County settlement conference. ' +
      'A 10-day notice is a message from the landlord. It is not a court paper, and it does not mean a judge has decided anything. ' +
      'In Indiana, paying what you owe within the 10 days stops the lease from ending. ' +
      'If the 10 days pass, the landlord may file a case with the court. That is when court papers come. ' +
      'Whether the tenant can stay in the home (possession) is decided first. Money owed is decided at a later hearing. ' +
      'Allen County sets every eviction for a settlement conference.'
  },
  {
    id: 'S4',
    text: 'Source: Indiana Small Claims Rule 10(B): default judgment when a defendant does not appear. ' +
      'If a tenant does not appear, the court can enter a default judgment. That means the judge can decide the case without hearing from the tenant. ' +
      'If a tenant truly cannot attend, the site’s guidance is to tell the court clerk before the hearing, instead of simply not going.'
  },
  {
    id: 'S5',
    text: 'Source: Fox & Wines (2024), Coding evictions: St. Joseph County court watch eviction study. ' +
      'This study watched 655 eviction filings in St. Joseph County, Indiana, in 2023. It describes that county in that year, not every Indiana court. ' +
      'In those cases, court papers were usually served by copy service: one copy was left at the home and one copy was mailed. ' +
      'Notice before the first hearing (the time between service of the papers and the first hearing) ranged from 0 to 46 days and averaged about 20 days. ' +
      'The study found no small claims rule that set a minimum time between service and the first hearing. ' +
      'About half of tenants (48 to 49 percent) appeared at their first hearing.'
  },
  {
    id: 'S6',
    text: 'Source: Indiana Judicial Branch, How court staff can and cannot assist with your case. ' +
      'Court staff must stay impartial, which means they cannot take either side. ' +
      'Court staff can explain how the court works, give general rules, forms, and instructions, and check papers to see if they are complete. ' +
      'Court staff cannot give legal advice. ' +
      'What a person tells court staff is not confidential.'
  }
];
