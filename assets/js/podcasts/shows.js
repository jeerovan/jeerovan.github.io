// Public publisher feeds. Keep working RSS links even if the search index changes.
export const featured=[
  [1041684187,"The History of India Podcast","Kit Patrick","History","https://rss.libsyn.com/shows/72278/destinations/309639.xml","in","English"],
  [1213337541,"Kahani Suno · कहानी सुनो","Sameer Goswami","Fiction","https://anchor.fm/s/2ce54f80/podcast/rss","in","Hindi"],
  [1528059675,"The Tamil Podcast With Me Kanmani","Mercy Nilaa","Stories for Kids","https://anchor.fm/s/30c5dc78/podcast/rss","in","Tamil"],
  [1816903603,"Malayalam Podcast · കാലം പറഞ്ഞ കഥകള്‍","JoeFos","History","https://anchor.fm/s/aadbabdc/podcast/rss","in","Malayalam"],
  [73329284,"Science Friday","Science Friday and WNYC Studios","Science","https://feeds.simplecast.com/h18ZIZD_","us","English"],
  [160904630,"TED Talks Daily","TED","Society & Culture","https://feeds.acast.com/public/shows/67587e77c705e441797aff96","us","English"],
  [343580439,"The Infinite Monkey Cage","BBC Radio 4","Science","https://podcasts.files.bbci.co.uk/b00snr0w.rss","gb","English"],
  [201598403,"Coffee Break Spanish","Coffee Break Languages","Languages","https://feeds.acast.com/public/shows/985e7c00-8945-4e0d-a4da-b93049180ce1","es","English"],
  [527614348,"Radio Ambulante","Radio Ambulante","Documentary","https://www.omnycontent.com/d/playlist/e73c998e-6e60-432f-8610-ae210140c5b1/b3c9b6e7-72ba-45c4-aff9-b1e7012d213b/092b66a8-4329-4183-bb12-b1e7012d216f/podcast.rss","mx","Spanish"],
  [1482297423,"Easy German","Easy German","Languages","https://proxyfeed.svmaudio.com/feeds/easygerman/feed.xml","de","German"],
  [1231472946,"InnerFrench","InnerFrench","Languages","https://podcast.innerfrench.com/feed.xml","fr","French"],
  [1550709885,"Japanese with Shun","Shun","Languages","https://feeds.redcircle.com/e8ab057c-683d-4375-a197-2dcc42d4f851","jp","Japanese"]
].map(([id,title,author,genre,feed,country,language])=>({id,title,author,genre,feed,country,language}))

export const markets='in us gb au ca nz ie za sg jp kr de fr es it br mx ar nl be se no dk fi pl at ch ae sa il tr id my ph th tw hk vn ng ke eg pt co cl pe ro cz hu gr ua pk lk'.split(' ')
