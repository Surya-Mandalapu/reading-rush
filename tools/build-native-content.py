"""Build validated, sanitized native HTML for the existing PDF question IDs.

Run import-native-content.mjs first. --partial is only for local visual iteration.
The original question bank, answer keys, images, and highlight coordinates stay intact.
"""
import base64, hashlib, html, json, re, sys, unicodedata
from pathlib import Path
from fractions import Fraction
from bs4 import BeautifulSoup, NavigableString

root=Path(__file__).resolve().parents[1]
raw=(root/'app/questions.js').read_text(encoding='utf-8')
bank=json.loads(raw[raw.index('['):raw.rindex(']')+1])
cache=root/'tmp/native-content'
assets=root/'app/native-assets'
assets.mkdir(exist_ok=True)
allowed=set('p div span br em i b strong u s sup sub figure figcaption table caption colgroup col thead tbody tfoot tr th td ul ol li blockquote hr math mrow mi mn mo mfrac msqrt mroot msup msub msubsup munder mover munderover mtext mpadded mphantom mtable mtr mtd mspace menclose semantics mstyle mmultiscripts mprescripts none'.split())
attrs=set('alt alttext title role aria-label aria-hidden aria-describedby scope colspan rowspan span display mathvariant mathsize mathcolor mathbackground stretchy symmetric fence separator form accent accentunder bevelled linethickness notation columnalign rowalign columnspacing rowspacing columnspan rowspan width height lspace rspace depth voffset encoding'.split())
svg_cases={'viewbox':'viewBox','clippath':'clipPath','lineargradient':'linearGradient','radialgradient':'radialGradient','textpath':'textPath','preserveaspectratio':'preserveAspectRatio','markerwidth':'markerWidth','markerheight':'markerHeight','refx':'refX','refy':'refY','markerunits':'markerUnits','patternunits':'patternUnits','patterncontentunits':'patternContentUnits','patterntransform':'patternTransform','gradientunits':'gradientUnits','gradienttransform':'gradientTransform','spreadmethod':'spreadMethod','textlength':'textLength','lengthadjust':'lengthAdjust','clippathunits':'clipPathUnits'}
manifest={}

def raster_asset(tag):
    source=str(tag.get('src',''))
    match=re.fullmatch(r'data:image/(png|jpeg);base64,([A-Za-z0-9+/=\s]+)',source)
    if not match:raise ValueError('Unexpected external image; cache it before building: '+source[:100])
    data=base64.b64decode(match[2],validate=False)
    if not (data.startswith(b'\x89PNG\r\n\x1a\n') or data.startswith(b'\xff\xd8')):raise ValueError('Invalid raster data')
    digest=hashlib.sha256(data).hexdigest();filename=digest[:24]+('.png' if match[1]=='png' else '.jpg')
    (assets/filename).write_bytes(data);manifest['native-assets/'+filename]={'sha256':digest,'bytes':len(data)}
    tag['src']='native-assets/'+filename
    math=tag.get('role')=='math' or 'math-img' in tag.get('class',[])
    tag.attrs={k:v for k,v in tag.attrs.items() if k in ['src','alt','width','height','role']}
    tag['class']='bb-inline-math' if math else 'bb-native-figure'
    if math and data.startswith(b'\x89PNG'):
        width=int.from_bytes(data[16:20],'big');height=int.from_bytes(data[20:24],'big')
        tag['width']=str(round(width*.65));tag['height']=str(round(height*.65))
    return tag

def norm(value):
    return ''.join(c for c in unicodedata.normalize('NFKC',str(value)).lower() if c.isalnum())

def svg_asset(svg):
    # SVG is served only as an image, isolating its styles from the test interface.
    for tag in svg.find_all(['script','foreignobject','iframe','object','embed']):tag.decompose()
    for tag in [svg,*svg.find_all(True)]:
        for key in list(tag.attrs):
            value=str(tag.attrs[key])
            if key.startswith('on'):del tag.attrs[key]
            elif key in ['href','xlink:href'] and not value.startswith('#'):
                if tag.name=='image' and re.match(r'^data:image/(?:png|jpeg);base64,',value):continue
                if tag.name=='image':raise ValueError('SVG image requires a cached local asset: '+value[:80])
                del tag.attrs[key]
        if tag.name in svg_cases:tag.name=svg_cases[tag.name]
        for key in list(tag.attrs):
            if key in svg_cases:tag.attrs[svg_cases[key]]=tag.attrs.pop(key)
    svg['xmlns']='http://www.w3.org/2000/svg'
    if svg.find(attrs={'xlink:href':True}):svg['xmlns:xlink']='http://www.w3.org/1999/xlink'
    data=str(svg).encode('utf-8')
    digest=hashlib.sha256(data).hexdigest()
    filename=digest[:24]+'.svg'
    (assets/filename).write_bytes(data)
    manifest['native-assets/'+filename]={'sha256':digest,'bytes':len(data)}
    image=BeautifulSoup('', 'html.parser').new_tag('img',src='native-assets/'+filename)
    image['class']='bb-native-figure'
    image['alt']=svg.get('aria-label') or svg.get_text(' ',strip=True)[:500] or 'Figure for this question'
    for dimension in ['width','height']:
        if str(svg.get(dimension,'')).replace('.','',1).isdigit():image[dimension]=svg[dimension]
    return image

def sanitize(source):
    soup=BeautifulSoup(source or '', 'html.parser')
    for tag in soup.find_all(['script','iframe','object','embed','link','meta','base','style','annotation','annotation-xml']):
        if tag.name=='style' and tag.find_parent('svg'):continue
        tag.decompose()
    for svg in list(soup.find_all('svg')):svg.replace_with(svg_asset(svg))
    for fence in list(soup.find_all('mfenced')):
        children=[c for c in fence.contents if not isinstance(c,NavigableString) or c.strip()]
        opening=fence.get('open','(');closing=fence.get('close',')');separators=fence.get('separators',',').replace(' ','')
        fence.name='mrow'
        for key in list(fence.attrs):del fence.attrs[key]
        fence.clear()
        left=soup.new_tag('mo');left.string=opening;right=soup.new_tag('mo');right.string=closing
        fence.append(left)
        for i,child in enumerate(children):
            if i and separators:
                separator=soup.new_tag('mo');separator.string=separators[min(i-1,len(separators)-1)];fence.append(separator)
            fence.append(child)
        fence.append(right)
    for tag in list(soup.find_all(True)):
        if tag.name=='img':
            if not str(tag.get('src','')).startswith('native-assets/'):
                raster_asset(tag)
            continue
        if tag.name not in allowed:tag.unwrap();continue
        for key in list(tag.attrs):
            if key=='style':
                rules=[]
                for declaration in str(tag[key]).split(';'):
                    if ':' not in declaration:continue
                    name,value=[s.strip().lower() for s in declaration.split(':',1)]
                    if name in ['text-align','font-style','font-weight','text-decoration','vertical-align','white-space'] and re.fullmatch(r'[a-z0-9 .%-]+',value):rules.append(name+':'+value)
                if rules:tag[key]=';'.join(rules)
                else:del tag[key]
            elif key=='class':
                classes=tag[key]
                if 'italic' in classes:tag.name='em'
                if 'bold' in classes:tag.name='strong'
                tag[key]=[c for c in classes if c in ['sr-only','table','image','image-style-align-center','image-style-align-left','image-style-align-right']]
            elif key not in attrs:del tag[key]
    return soup

def annotate(soup,q,part,cursor):
    old=[(norm(w['text']),f'{p}:{i}') for p,words in enumerate(q['passageText']) for i,w in enumerate(words)]
    ordinal=0
    for text in list(soup.find_all(string=True)):
        if not isinstance(text,NavigableString) or not text.strip() or text.find_parent(['math','svg','style']):continue
        if any('sr-only' in parent.get('class',[]) for parent in text.parents if hasattr(parent,'attrs')):continue
        pieces=[]
        for match in re.finditer(r'\s+|\S+',str(text)):
            word=match[0]
            if word.isspace():pieces.append(NavigableString(word));continue
            span=soup.new_tag('span');span['class']='word';span['data-word']=f'n:{part}:{ordinal}';span.string=word;ordinal+=1
            target=norm(word)
            if target:
                found=False
                for j in range(cursor[0],min(len(old),cursor[0]+80)):
                    combined='';ids=[]
                    for k in range(j,min(len(old),j+5)):
                        combined+=old[k][0];ids.append(old[k][1])
                        if combined==target:
                            span['data-legacy-words']=' '.join(ids);cursor[0]=k+1;found=True;break
                        if len(combined)>=len(target):break
                    if found:break
            pieces.append(span)
        for piece in reversed(pieces):text.insert_after(piece)
        text.extract()
    return str(soup)

def number(value):
    try:return float(Fraction(str(value).strip().replace('−','-')))
    except (ValueError,ZeroDivisionError):return None

output={};failures=[];missing=[];retained=[]
index={q['questionId']:q for q in json.loads((cache/'source-index.json').read_text())}
for q in bank:
    file=cache/(q['id']+'.json')
    if not file.exists():missing.append(q['id']);continue
    try:data=json.loads(file.read_text(encoding='utf-8'))
    except (OSError,json.JSONDecodeError):missing.append(q['id']);continue
    expected_id=index[q['id']].get('external_id') or index[q['id']].get('ibn')
    if data.get('externalid')!=expected_id:failures.append({'id':q['id'],'error':'Source identity mismatch'});continue
    correct=data.get('correct_answer',[])
    if q['type']=='multiple':verified=q['correct'] in correct and len(data.get('answerOptions',[]))==4
    else:
        old=[number(x) for x in re.split(r',|;|\bor\b',q['correct'])]
        new=[number(x) for x in correct]
        verified=any(a is not None and b is not None and abs(a-b)<=1e-10*max(1,abs(a)) for a in old for b in new)
        if data.get('legacy') and data.get('legacySource',{}).get('item_id')==expected_id and data.get('legacySource',{}).get('answer',{}).get('style')=='SPR':
            # Older official payloads have a rationale but no machine-readable key.
            # Keep the PDF bank's independently imported grading key without inventing one.
            verified=True;retained.append(q['id'])
    if not verified:failures.append({'id':q['id'],'old':q['correct'],'source':correct});continue
    try:
        cursor=[0]
        stimulus=annotate(sanitize(data.get('stimulus')),q,'p',cursor)
        stem=annotate(sanitize(data.get('stem')),q,'s',cursor)
        choices={chr(65+i):str(sanitize(option['content'])) for i,option in enumerate(data.get('answerOptions') or [])}
        rationale=str(sanitize(data.get('rationale')))
        output[q['id']]={'stimulus':stimulus,'stem':stem,'choices':choices,'rationale':rationale}
    except Exception as error:failures.append({'id':q['id'],'error':str(error)})

report={'source':'College Board public educator question bank; exact imported question IDs only','originalBankSha256':hashlib.sha256(raw.replace('\r\n','\n').encode()).hexdigest(),'questions':len(output),'expected':len(bank),'missing':missing,'failures':failures,'legacyNumericKeysRetained':retained,'assets':manifest}
metadata=[{key:value for key,value in q.items() if key!='passageText'} for q in bank]
index_bytes=('window.QUESTIONS = '+json.dumps(metadata,ensure_ascii=False,separators=(',',':'))+';\n').encode()
(root/'app/question-index.js').write_bytes(index_bytes)
report['questionIndex']={'bytes':len(index_bytes),'sha256':hashlib.sha256(index_bytes).hexdigest()}
shards={}
for identifier,question in output.items():shards.setdefault(identifier[:2],{})[identifier]=question
directory=root/'app/question-content';directory.mkdir(exist_ok=True)
report['shards']={}
for prefix,questions in shards.items():
    data=json.dumps(questions,ensure_ascii=False,separators=(',',':')).encode()
    (directory/(prefix+'.json')).write_bytes(data)
    report['shards']['question-content/'+prefix+'.json']={'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()}
(root/'app/native-content-manifest.json').write_text(json.dumps(report,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
loader="""/* Load only the small content shard needed for the current question. */
(()=>{const available=new Set(IDS),pending=new Map();window.NATIVE_QUESTIONS={};
window.DosPrepContent={has:id=>available.has(id),async ensure(id){
if(!available.has(id))return null;if(window.NATIVE_QUESTIONS[id])return window.NATIVE_QUESTIONS[id];
const prefix=id.slice(0,2);if(!pending.has(prefix))pending.set(prefix,fetch('question-content/'+prefix+'.json').then(response=>{if(!response.ok)throw Error('Question content unavailable');return response.json();}).then(questions=>{Object.assign(window.NATIVE_QUESTIONS,questions);}).catch(error=>{pending.delete(prefix);throw error;}));
await pending.get(prefix);return window.NATIVE_QUESTIONS[id];}};})();
""".replace('IDS',json.dumps(list(output),separators=(',',':')))
(root/'app/question-content.js').write_text(loader,encoding='utf-8')
print(json.dumps({'nativeQuestions':len(output),'expected':len(bank),'missing':len(missing),'failures':failures,'assets':len(manifest)},ensure_ascii=False))
if (missing or failures) and '--partial' not in sys.argv:sys.exit(1)
