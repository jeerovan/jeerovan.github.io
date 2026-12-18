import {packs} from './packs.mjs'

// Three-letter Tesseract code, English label, native name, search aliases.
// Keep variants separate when they require different trained data.
const labels=`afr|Afrikaans||af
amh|Amharic|አማርኛ|am
ara|Arabic|العربية|ar
asm|Assamese|অসমীয়া|as
aze|Azerbaijani|Azərbaycanca|az Azeri Latin
aze_cyrl|Azerbaijani (Cyrillic)|Азәрбајҹан|az Azeri
bel|Belarusian|Беларуская|be
ben|Bengali|বাংলা|bn Bangla
bod|Tibetan|བོད་ཡིག|bo
bos|Bosnian|Bosanski|bs
bre|Breton|Brezhoneg|br
bul|Bulgarian|Български|bg
cat|Catalan|Català|ca Valencian
ceb|Cebuano|Sinugbuanong Binisaya|Bisaya
ces|Czech|Čeština|cs
chi_sim|Chinese (Simplified)|简体中文|zh zh-Hans Mandarin
chi_sim_vert|Chinese (Simplified, vertical)|简体中文 · 竖排|zh zh-Hans Mandarin
chi_tra|Chinese (Traditional)|繁體中文|zh zh-Hant Mandarin
chi_tra_vert|Chinese (Traditional, vertical)|繁體中文 · 直排|zh zh-Hant Mandarin
chr|Cherokee|ᏣᎳᎩ
cos|Corsican|Corsu|co
cym|Welsh|Cymraeg|cy
dan|Danish|Dansk|da
deu|German|Deutsch|de
deu_latf|German (Fraktur)|Deutsch · Fraktur|de frk blackletter
div|Dhivehi|ދިވެހި|dv Divehi Maldivian
dzo|Dzongkha|རྫོང་ཁ|dz Bhutan
ell|Greek|Ελληνικά|el Modern Greek
eng|English||en
enm|Middle English||English historical
epo|Esperanto||eo
est|Estonian|Eesti|et
eus|Basque|Euskara|eu
fao|Faroese|Føroyskt|fo
fas|Persian|فارسی|fa Farsi
fil|Filipino|Tagalog|tl
fin|Finnish|Suomi|fi
fra|French|Français|fr
frm|Middle French|Moyen français|French historical
fry|Western Frisian|Frysk|fy
gla|Scottish Gaelic|Gàidhlig|gd
gle|Irish|Gaeilge|ga Irish Gaelic
glg|Galician|Galego|gl
grc|Ancient Greek|Ἑλληνική|Greek historical
guj|Gujarati|ગુજરાતી|gu
hat|Haitian Creole|Kreyòl ayisyen|ht
heb|Hebrew|עברית|he
hin|Hindi|हिन्दी|hi हिंदी
hrv|Croatian|Hrvatski|hr
hun|Hungarian|Magyar|hu
hye|Armenian|Հայերեն|hy
iku|Inuktitut|ᐃᓄᒃᑎᑐᑦ|iu
ind|Indonesian|Bahasa Indonesia|id
isl|Icelandic|Íslenska|is
ita|Italian|Italiano|it
ita_old|Italian (historical)|Italiano antico|Old Italian
jav|Javanese|Basa Jawa|jv
jpn|Japanese|日本語|ja
jpn_vert|Japanese (vertical)|日本語 · 縦書き|ja
kan|Kannada|ಕನ್ನಡ|kn
kat|Georgian|ქართული|ka
kat_old|Georgian (historical)|ძველი ქართული|Old Georgian
kaz|Kazakh|Қазақша|kk
khm|Khmer|ខ្មែរ|km Cambodian
kir|Kyrgyz|Кыргызча|ky Kirghiz
kmr|Kurdish (Kurmanji)|Kurmancî|ku Northern Kurdish
kor|Korean|한국어|ko
kor_vert|Korean (vertical)|한국어 · 세로쓰기|ko
lao|Lao|ລາວ|lo Laotian
lat|Latin|Latina|la
lav|Latvian|Latviešu|lv
lit|Lithuanian|Lietuvių|lt
ltz|Luxembourgish|Lëtzebuergesch|lb
mal|Malayalam|മലയാളം|ml
mar|Marathi|मराठी|mr
mkd|Macedonian|Македонски|mk
mlt|Maltese|Malti|mt
mon|Mongolian|Монгол|mn
mri|Māori|Te reo Māori|mi Maori
msa|Malay|Bahasa Melayu|ms
mya|Burmese|မြန်မာ|my Myanmar
nep|Nepali|नेपाली|ne
nld|Dutch|Nederlands|nl Flemish
nor|Norwegian|Norsk|no
oci|Occitan|Occitan|oc
ori|Odia|ଓଡ଼ିଆ|or Oriya
pan|Punjabi|ਪੰਜਾਬੀ|pa Panjabi Gurmukhi
pol|Polish|Polski|pl
por|Portuguese|Português|pt Brazilian
pus|Pashto|پښتو|ps Pushto
que|Quechua|Runasimi|qu
ron|Romanian|Română|ro
rus|Russian|Русский|ru
san|Sanskrit|संस्कृतम्|sa संस्कृत
sin|Sinhala|සිංහල|si Sinhalese
slk|Slovak|Slovenčina|sk
slv|Slovenian|Slovenščina|sl Slovene
snd|Sindhi|سنڌي|sd सिन्धी
spa|Spanish|Español|es Castellano
spa_old|Spanish (historical)|Español antiguo|Old Spanish
sqi|Albanian|Shqip|sq
srp|Serbian (Cyrillic)|Српски|sr
srp_latn|Serbian (Latin)|Srpski|sr
sun|Sundanese|Basa Sunda|su
swa|Swahili|Kiswahili|sw
swe|Swedish|Svenska|sv
syr|Syriac|ܣܘܪܝܝܐ|Aramaic
tam|Tamil (experimental)|தமிழ்|ta
tat|Tatar|Татарча|tt
tel|Telugu|తెలుగు|te
tgk|Tajik|Тоҷикӣ|tg
tha|Thai|ไทย|th
tir|Tigrinya|ትግርኛ|ti
ton|Tongan|Lea faka-Tonga|to Tonga
tur|Turkish|Türkçe|tr
uig|Uyghur|ئۇيغۇرچە|ug Uighur
ukr|Ukrainian|Українська|uk
urd|Urdu|اردو|ur
uzb|Uzbek|Oʻzbekcha|uz Latin
uzb_cyrl|Uzbek (Cyrillic)|Ўзбекча|uz
vie|Vietnamese|Tiếng Việt|vi
yid|Yiddish|ייִדיש|yi
yor|Yoruba|Yorùbá|yo`

const normalize=text=>text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').trim()
export const languages=labels.split('\n').map(row=>{
  const [code,name,native='',aliases='']=row.split('|')
  const [size,hash]=packs[code]
  return {code,name,native,size,remote:!!hash,search:normalize([code,name,native,aliases].join(' '))}
}).sort((a,b)=>a.name.localeCompare(b.name,'en'))

export function findLanguages(query) {
  const q=normalize(query)
  if(!q) return languages
  const parts=q.split(/\s+/)
  const rank=lang=>lang.code===q || lang.search.split(' ').includes(q)?0:1
  return languages.filter(lang=>parts.every(part=>lang.search.includes(part))).sort((a,b)=>rank(a)-rank(b))
}
