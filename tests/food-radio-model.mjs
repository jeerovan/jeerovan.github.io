import assert from 'node:assert/strict'
import {barcode,foodRecord,parseLabel,scale,validRecord} from '../assets/js/food/nutrition.mjs'
import {station,streamUrl,validStation} from '../assets/js/radio/directory.mjs'

assert.equal(barcode('8901 2620 1001 6'),'8901262010016')
assert.equal(barcode('0036000291452'),'036000291452')
assert.equal(barcode('96385074'),'96385074')
assert.equal(barcode('8901262010018'),null)
assert.equal(barcode('123'),null)
const p=foodRecord({product_name:'Test',serving_size:'1 biscuit (25 g)',nutriments:{
  sodium_100g:0.2,sugars_100g:24,proteins_100g:0,'energy-kj_100g':418.4
},allergens_tags:['en:milk','en:soybeans'],additives_tags:['en:e300']},'8901262010016')
assert(validRecord(p))
assert.equal(p.portion,25)
assert.equal(p.allergens,'milk, soybeans')
assert.equal(p.additives,'E300')
assert.equal(p.values.salt,.5)
assert(Math.abs(p.values['energy-kcal']-100)<1e-8)
const serving=scale(p.values,p.portion)
assert.equal(serving.proteins,0)
assert.equal(serving.sugars,6)
assert.equal(serving.fiber,null)
assert.equal(serving.salt,.125)
const drink=foodRecord({product_quantity_unit:'ml',serving_size:'25 g'},'96385074')
assert.equal(drink.unit,'ml')
assert.equal(drink.portion,100)
const ocr=parseLabel('Per 50 g\nEnergy 840 kJ / 200 kcal\nFat 8 g\nSaturated fat 1,5 g\nTotal Sugars 6g\nAdded sugars 2g\nProtein <1 g\nSodium 200 mg')
assert.equal(ocr.basis,50)
assert.deepEqual(ocr.values,{'energy-kcal':200,fat:8,'saturated-fat':1.5,sugars:6,salt:.5})
assert.equal(scale(ocr.values,100,ocr.basis).sugars,12)
assert.equal(parseLabel('Per 250 ml\nSalt 0.05g\nSodium 30 mg').values.salt,.05)
assert.deepEqual(parseLabel('Per serving (30 g)\nFat .5 g\nSalt .03g\nProtein 1 g'),
  {basis:30,unit:'g',values:{fat:.5,salt:.03,proteins:1}})
assert.deepEqual(parseLabel('Per serving: 125 ml\nEnergy 2 kJ / .5 kcal\nTotal sugars ,8 g'),
  {basis:125,unit:'ml',values:{'energy-kcal':.5,sugars:.8}})
assert.deepEqual(parseLabel('Fat 12 %\nSugars 4%\nSodium 350\nProtein 2 g 10%').values,{proteins:2})
assert.equal(foodRecord({nutrition_data_per:'100ml'},'96385074').unit,'ml')
console.log('Barcode checks, per-serving nutrition, missing values, units and label parsing passed')

const sample={name:'Station',stationuuid:'12345678-1234-1234-1234-123456789abc',
  url_resolved:'https://radio.example/live',countrycode:'IN',geo_lat:0,geo_long:0}
assert(validStation(station(sample)))
assert.equal(station(sample).lat,0)
assert.equal(station({...sample,geo_lat:120}).lat,null)
assert.equal(station({...sample,lastcheckok:0}),null)
assert.equal(station({...sample,url_resolved:'http://radio.example/live'}),null)
assert.equal(station({...sample,url_resolved:'https://radio.example/live.m3u8'}).hls,true)
for(const url of ['javascript:void(0)','https://localhost','https://127.0.0.1/','https://a:b@radio.example/']) assert.equal(streamUrl(url),null)
console.log('Station filtering, map coordinates and stream URL checks passed')
