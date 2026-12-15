const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const config = { TEST_MMDD: '0214' };
const props = {
  getProperty: key => config[key] || null,
  setProperty: (k,v) => {config[k]=v},
  setProperties: obj => Object.assign(config,obj)
};
const ctx = { PropertiesService: { getScriptProperties: () => props } };
vm.runInNewContext(fs.readFileSync('Code.gs','utf8'), ctx);
assert.equal(ctx.testDate_(), '2000-02-14');
config.TEST_MMDD='0230';
assert.throws(() => ctx.testDate_());
assert.throws(() => ctx.indeks42_(), /MUSIC_ZIP_ID/);
assert(ctx.matches_('0214_Test.png','2027-02-14'));
assert(!ctx.matches_('0214_Test.png','2027-02-15'));
const records=[['0214','0214_Test.png','OK','test']];
for(const status of ['CEK','TERBIT']){
  const history=[['2027-02-14|test',null,'0214_Test.png',status]];
  assert.equal(ctx.agenda_(records,'2027-02-14',history)[0].status,status);
  assert.equal(ctx.agenda_(records,'2028-02-14',history)[0].status,'ANTRE');
}
const tracks=new Set();
for(let i=0;i<10;i++){const n=ctx.bag_()[0]; tracks.add(n);ctx.consume_(n)}
assert.equal(tracks.size,10);
console.log('OK');
