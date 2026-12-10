// A feed name or search query is not evidence that every returned story is arts news.
const ARTS_DESK = /(?:^|\/)(?:entertainment|showbiz|celebrities|celebrity|music|movies?|film|television|tv|theater|theatre|arts|culture)(?:\/|$)/i;
const OTHER_DESK = /(?:^|\/)(?:opinion|editorial|business|economy|politics|sports|weather|crime|national|nation|metro-manila|world-news|food|health|technology|transport)(?:\/|$)/i;
const SPECIALISTS = new Set(['pep.ph','variety.com','deadline.com','billboard.com','billboardphilippines.com','hollywoodreporter.com','people.com','eonline.com','etonline.com','usmagazine.com']);
const ARTS_CATEGORY = /^(?:entertainment|showbiz|celebrit(?:y|ies)|music|movies?|film|television|tv|theat(?:er|re)|arts(?: and culture)?|culture|hollywood|k-pop)(?:\s*[-/:|]\s*.+)?$/i;
const ARTS_HEADLINE = /\b(?:showbiz|celebrit(?:y|ies)|entertainment|hollywood|kapamilya|kapuso|actors?|actress(?:es)?|filmmakers?|films?|movies?|cinema|singers?|concerts?|performers?|musicians?|albums?|k-pop|p-pop|red carpet|tv series|teleserye|netflix|grammys?|emmys?|oscars?|billboard|box office|screenplay|soundtrack|casting|broadway|miss universe|beauty pageant)\b/i;
export function isCelebrityStory({headline='',title='',url='',categories=[]}={}) {
  let host='',path='';
  try {const parsed=new URL(url);if(!/^https?:$/.test(parsed.protocol))return false;host=parsed.hostname.toLowerCase().replace(/^www\./,'');path=decodeURIComponent(parsed.pathname);}catch{return false;}
  // Desk segments take precedence over words such as "star" or "Filipino" in a headline.
  if (OTHER_DESK.test(path) && !ARTS_DESK.test(path)) return false;
  if (ARTS_DESK.test(path)) return true;
  if (SPECIALISTS.has(host)) return true;
  if ((Array.isArray(categories)?categories:[]).some(x=>ARTS_CATEGORY.test(String(x).trim()))) return true;
  return ARTS_HEADLINE.test(String(headline||title));
}
