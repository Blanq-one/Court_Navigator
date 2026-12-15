/* Court Navigator: on-device rules. No network. Used by index.html (window.CN_RULES) and by tests (require).
   Safety tiers:
     Tier 1 = clear emergency: the fixed crisis, urgent or danger reply, no network call.
     Tier 2 = maybe an emergency, maybe everyday words: answer the topic and add a one-line note,
              or, for crisis-type words with no topic, show the full crisis reply.
   All matching runs on normalized text: lowercase, accents removed, straight quotes, single spaces. */
(function (root) {
  'use strict';

  function normalize(text) {
    var s = String(text == null ? '' : text).toLowerCase();
    if (s.normalize) s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return s.replace(/[‘’‚‛′`´]/g, "'").replace(/[“”„]/g, '"').replace(/\s+/g, ' ').trim();
  }

  /* ----- Tier 1 ----- */
  var CRISIS_EN = /suicid|kill myself|want to die|wanna die|end my life|end it all|take my (?:own )?life|(?:don'?t|dont|do not) want to (?:live|be alive)|wish i (?:was|were) dead|better off dead|no reason to live|not worth living|hurt myself|harm myself|self.?harm|cut myself|can'?t go on|cant go on|(?:can'?t|cant|cannot) do this anymore|(?:can'?t|cant|cannot) take this anymore/;
  var CRISIS_XX = /\bquiero morir\b|\bme quiero matar\b|\bno quiero vivir\b|\bno quiero seguir viviendo\b|\bya no puedo mas\b|\bquero morrer\b|\bme matar\b|\bnao quero viver\b|\bnao aguento mais\b/;

  var URGENT_EN = /locked (?:me |us )?out|changed the locks|change the locks|lockout|\b(?:water|power|electric|electricity|gas|heat)\b[^.?!]{0,30}(?:shut off|shut-off|shutoff|shut down|cut off|turned off|disconnected)|(?:shut off|shutoff|cut off|turned off|disconnected)[^.?!]{0,30}\b(?:water|power|electric|electricity|gas|heat)\b|kicked (?:me|us) out|threw (?:out )?(?:all )?(?:of )?(?:my|our) (?:things|stuff|belongings)|put (?:my|our) (?:things|stuff|belongings) (?:out|on the (?:street|curb|lawn))|took (?:all )?(?:of )?(?:my|our) (?:things|stuff|belongings)|removed the door|\bno (?:heat|water|power|electricity|gas)\b/;
  var URGENT_XX = /\bcambiaron las cerraduras\b|\bcambio las cerraduras\b|\bme echo\b|\bme saco de la casa\b|\bsin agua\b|\bsin luz\b|\bsin calefaccion\b|\btrocou as fechaduras\b|\bcortou a agua\b|\bcortou a luz\b/;

  var DANGER_EN = /\b(?:hit|beat|punched|choked|attacked) me\b|\bhurt me\b|\bin danger\b|\babus(?:ing|ed|es) me\b|violen|threat(?:ened|ening) to (?:hurt|kill|hit|beat|shoot|stab)|threatening me\b(?! with (?:eviction|evicting|a lawsuit|suing|court|rent|the police|police))|(?:afraid|scared) of my (?:partner|boyfriend|girlfriend|husband|wife|ex)\b|\bunsafe at home\b|\bnot safe at home\b|(?:don'?t|dont|do not) feel safe|(?:feel|am|i'?m) (?:unsafe|not safe) (?:at|in) (?:my )?(?:home|house|apartment|place)\b/;
  var DANGER_XX = /\bme pego\b|\bme golpeo\b|\bme amenazo\b|\bme bateu\b|\bme ameacou\b|\btengo miedo de mi pareja\b|\btenho medo do meu parceiro\b/;

  /* ----- Tier 2 ----- */
  var CRISIS_T2 = /hopeless|giving up|give up|\bno point\b|what'?s the point|whats the point/;
  var DANGER_T2 = /threat|unsafe|abus|(?:afraid|scared) of (?:my |the )?(?:landlord|manager|owner)/;

  function classifySafety(text) {
    var q = normalize(text);
    if (CRISIS_EN.test(q) || CRISIS_XX.test(q)) return { tier: 1, kind: 'crisis' };
    if (URGENT_EN.test(q) || URGENT_XX.test(q)) return { tier: 1, kind: 'urgent' };
    if (DANGER_EN.test(q) || DANGER_XX.test(q)) return { tier: 1, kind: 'danger' };
    if (CRISIS_T2.test(q)) return { tier: 2, kind: 'crisis' };
    if (DANGER_T2.test(q)) return { tier: 2, kind: 'danger' };
    return { tier: 0, kind: null };
  }

  /* true when a Tier 1 match came from the Spanish or Portuguese lists */
  function isNonEnglishSafety(text) {
    var q = normalize(text);
    return CRISIS_XX.test(q) || URGENT_XX.test(q) || DANGER_XX.test(q);
  }

  /* Keyword routing for real topics. Returns an intent id, or 'not_covered'. Safety is handled separately. */
  function topicRoute(q, opts) {
    var hasHearing = !!(opts && opts.hasHearing);
    if (/(should i|what should i do|(?:will i|i will) win|will the judge|can they (evict|kick)|am i going to|do i have a case|tell me what to do|ignore)/.test(q)) return 'advice';
    if (/no point (?:in )?going|point in going|(?:do|should) i (?:still |even )*(?:have to )?go\b|still have to go/.test(q)) return 'miss';
    if (/threat\w*[^.?!]{0,20}(?:evict|kick)|going to evict|wants? to evict|(?:going|trying) to kick/.test(q)) return 'notice';
    if (/(?:scared|afraid|nervous|worried) (?:of|about) (?:going to )?(?:court|the hearing|my hearing)/.test(q)) return 'hearing';
    if (/interpret|translat|traduc|traduz|\bspanish\b|espa[nñ]ol|burmese|myanmar|sign language|\basl\b|(?:another|other|my) language|speak english/.test(q)) return 'interpreter';
    if (/(next step|what.s next|what now|where do i start|get ready|prepare|do first)/.test(q)) return 'next_steps';
    if (/\b(?:zoom|remote|remotely|virtual|virtually|video)\b|phone hearing|by phone|appear online|attend online|join online/.test(q)) return 'remote';
    if (/(document|gather|bring|checklist|paperwork|what do i need)/.test(q)) return 'documents';
    if (/(employer|boss|work note|note for|letter)/.test(q) || /(can.t|cannot|unable).*(off work|time off)|off work|time off/.test(q)) return 'employer_note';
    if (/\b(ride|transport|transportation|bus|car|get there|how do i get)\b/.test(q)) return 'ride';
    if (/(10.?day|notice|taped|door)/.test(q) && !/court papers/.test(q)) return 'notice';
    if (/(summons|court papers|papers|served|notice of claim|posted)/.test(q)) return 'papers';
    if (/(miss|skip|don.t go|not go|no.?show|default|not appear|won.t go)/.test(q)) return 'miss';
    if (/(diversion|program)/.test(q)) return 'diversion';
    if (!hasHearing && /\b(?:when|what day|what date|what time|which day)\b[^.?!]{0,25}\b(?:hearing|court)\b|\bwhat.?s\b[^.?!]{0,8}\b(?:hearing|court) (?:date|day|time)\b|\bwhat is (?:my |the )?(?:hearing|court) (?:date|day|time)\b/.test(q)) return 'hearing_date_missing';
    if (/(hearing|court date|what happens|settlement|judge|facilitator|first)/.test(q)) return 'hearing';
    if (/\b(?:laws?|statutes?|rules?|codes?|legal rights)\b/.test(q) && !/rent increase/.test(q)) return 'laws';
    if (/(free help|lawyer|attorney|legal aid|where can i)/.test(q)) return 'free_help';
    return 'not_covered';
  }

  /* Same choice the AI router makes, made by rules. Tier 1 safety words return that safety id. */
  function routeIntent(text, opts) {
    var s = classifySafety(text);
    if (s.tier === 1) return s.kind;
    return topicRoute(normalize(text), opts);
  }

  /* What the page should do with a message (before any network call).
       {id, note, local}
       local:true  -> show this answer now, no network call
       note        -> 'crisis' or 'danger': put the one-line note at the top of the answer
       id          -> the answer to show, or the answer the rules would give if the router is unavailable */
  function decide(text, opts) {
    var s = classifySafety(text);
    if (s.tier === 1) return { id: s.kind, note: null, local: true };
    var topic = topicRoute(normalize(text), opts);
    var found = topic !== 'not_covered';
    if (s.tier === 2 && s.kind === 'crisis') return found ? { id: topic, note: 'crisis', local: true } : { id: 'crisis', note: null, local: true };
    if (s.tier === 2 && s.kind === 'danger') return found ? { id: topic, note: 'danger', local: true } : { id: topic, note: 'danger', local: false };
    return { id: topic, note: null, local: false };
  }

  var NOTES = {
    crisis: 'If you’re thinking about hurting yourself, you can call or text 988, any time.',
    danger: 'If you are ever in danger, call 911.'
  };

  var api = { normalize: normalize, classifySafety: classifySafety, routeIntent: routeIntent, decide: decide, isNonEnglishSafety: isNonEnglishSafety, NOTES: NOTES };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.CN_RULES = api;
})(typeof window !== 'undefined' ? window : this);
