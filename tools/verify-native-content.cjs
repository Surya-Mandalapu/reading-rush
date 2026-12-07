const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const raw=fs.readFileSync('app/questions.js','utf8').replace(/\r\n/g,'\n'),bank=JSON.parse(raw.slice(raw.indexOf('['),raw.lastIndexOf(']')+1)),manifest=JSON.parse(fs.readFileSync('app/native-content-manifest.json'));
assert.equal(manifest.questions,bank.length);assert.equal(manifest.expected,bank.length);assert.deepEqual(manifest.failures,[]);assert.deepEqual(manifest.missing,[]);assert.equal(manifest.originalBankSha256,crypto.createHash('sha256').update(raw).digest('hex'));
const all={};let bytes=0;
for(const [path,expected]of Object.entries({...manifest.assets,...manifest.shards})){assert.match(path,/^(native-assets\/[a-f0-9]{24}\.(svg|png|jpg)|question-content\/[a-f0-9]{2}\.json)$/);const data=fs.readFileSync('app/'+path);assert.equal(data.length,expected.bytes);assert.equal(crypto.createHash('sha256').update(data).digest('hex'),expected.sha256);bytes+=data.length;if(path.endsWith('.json'))Object.assign(all,JSON.parse(data));}
assert.deepEqual(Object.keys(all).sort(),bank.map(q=>q.id).sort());
for(const q of bank){const data=all[q.id];assert.ok(data.stem.trim(),q.id+' has a prompt');if(q.type==='multiple'){assert.deepEqual(Object.keys(data.choices),['A','B','C','D']);for(const text of Object.values(data.choices))assert.ok(text.trim(),q.id+' has all choice content');}
 for(const html of [data.stimulus,data.stem,...Object.values(data.choices),data.rationale]){assert.doesNotMatch(html,/<(?:script|iframe|object|embed|style|mfenced)\b/i);assert.doesNotMatch(html,/\son\w+\s*=/i);for(const match of html.matchAll(/src="([^"]+)"/g))assert.ok(manifest.assets[match[1]],q.id+' image is local and locked');}
}
assert.ok(fs.statSync('app/question-content.js').size<100000,'Content loader should stay small; questions load on demand');
const indexSource=fs.readFileSync('app/question-index.js','utf8'),metadata=JSON.parse(indexSource.slice(indexSource.indexOf('['),indexSource.lastIndexOf(']')+1));
assert.deepEqual(metadata,bank.map(({passageText,...q})=>q),'Compact metadata retains all question IDs, answer keys, and every other non-coordinate field');
assert.equal(Buffer.byteLength(indexSource),manifest.questionIndex.bytes);assert.equal(crypto.createHash('sha256').update(indexSource).digest('hex'),manifest.questionIndex.sha256);
console.log(`PASS: ${bank.length} source IDs, original grading bank unchanged, complete native stems/choices, sanitized markup, locked local images and lazy content shards (${bytes.toLocaleString()} bytes), no per-question runtime dependency on College Board.`);
