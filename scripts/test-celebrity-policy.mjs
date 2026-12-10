import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {isCelebrityStory} from '../functions/_lib/celebrity-policy.js';
const source=(await fs.readFile(new URL('../functions/api/celebrities.js',import.meta.url),'utf8')).replace('"../_lib/celebrity-policy.js"',JSON.stringify(new URL('../functions/_lib/celebrity-policy.js',import.meta.url).href));
const {parseFeed,FEEDS}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {parseFeed,FEEDS};').toString('base64'));
const articles=[
 ['How much should rice farmers plant for Philippine self-sufficiency? Not a lot','opinion/rice-farmers',false],
 ['You did not dance… you did not mourn','opinion/you-did-not-dance',false],
 ['Let Filipinos build in their dorm rooms','opinion/let-filipinos-build',false],
 ['New year, new lineup for Ginebra?','sports/basketball/new-year',false],
 ['IIF sees Philippine growth plunging amid governance woes','business/the-economy/growth',false],
 ['Yassi Pressman on Coco Martin’s engagement to Julia Montes','entertainment/celebrities/yassi-pressman',true],
];
test('a mislabeled entertainment RSS feed cannot bypass the article desk',()=>{
 const xml='<rss><channel>'+articles.map(([title,path])=>`<item><title>${title}</title><link>https://mb.com.ph/article/123/${path}</link><pubDate>${new Date().toUTCString()}</pubDate></item>`).join('')+'</channel></rss>';
 const actual=parseFeed(xml,FEEDS.find(x=>x.source==='Manila Bulletin'));
 assert.deepEqual(actual.map(x=>x.headline),[articles[5][0]]);
});
test('Google curation and generic nationality, star, and romance words are not sufficient',()=>{
 for(const headline of ['Filipino farmers seek more funding','Star witness testifies at budget hearing','Government agencies engage with transport operators','Korean stock market rises','A wedding in the local village'])assert.equal(isCelebrityStory({headline,url:'https://news.google.com/rss/articles/123'}),false,headline);
 assert.equal(isCelebrityStory({headline:'Filipino actress announces her first film',url:'https://news.google.com/rss/articles/123'}),true);
});
test('arts desks, dedicated arts publishers, and explicit category metadata remain available',()=>{
 assert.equal(isCelebrityStory({headline:'An unexpected reunion',url:'https://www.philstar.com/entertainment/2026/12/10/123/story'}),true);
 assert.equal(isCelebrityStory({headline:'James Cameron & Lightstorm land pact',url:'https://deadline.com/2026/12/james-cameron-pact/'}),true);
 assert.equal(isCelebrityStory({headline:'A new chapter for Kathryn',url:'https://mb.com.ph/article/123/a-new-chapter',categories:['Entertainment']}),true);
 assert.equal(isCelebrityStory({headline:'Film star joins basketball charity game',url:'https://mb.com.ph/article/123/sports/basketball/game',categories:['Entertainment']}),false);
});
