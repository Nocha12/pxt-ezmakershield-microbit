// Toolbox design and saved-project compatibility checks.
// Input: .dev/blocks-info.json written by `node scripts/makecode.cjs check --suite`.
// - Compatibility: every block keeps the same blockId, function, parameters and return type as the
//   published API baseline (scripts/tests/blocks-api.json), so saved projects still open.
// - Design: one color per toolbox subcategory, declared subcategory/group order with an icon per group,
//   Korean group names, one-line Korean block text with the same inputs as English.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const info=JSON.parse(fs.readFileSync(path.join(root,'.dev/blocks-info.json'),'utf8'));
const baseline=JSON.parse(fs.readFileSync(path.join(__dirname,'tests/blocks-api.json'),'utf8'));
const ko=JSON.parse(fs.readFileSync(path.join(root,'_locales/ko/pxt-ezmakershield-microbit-strings.json'),'utf8'));
let checks=0;
function check(value,message){assert(value,message);checks++;}

// 1. Compatibility with saved projects.
const api=block=>({qName:block.qName,blockId:block.attributes.blockId,retType:block.retType,parameters:block.parameters});
check(JSON.stringify(info.blocks.map(api))===JSON.stringify(baseline.blocks),
    'Block API changed (blockId/function/parameters/return type). Saved projects would break.');

// 2. Toolbox structure.
const ns=info.namespace;
const subcategories=ns.subcategories||[];
const usedSubcategories=[...new Set(info.blocks.map(b=>b.attributes.subcategory).filter(Boolean))];
check(usedSubcategories.every(s=>subcategories.includes(s)),'Every subcategory must be listed in the namespace subcategories order');
const groups=ns.groups||[];
const groupIcons=ns.groupIcons||[];
check(groups.length>0&&groupIcons.length===groups.length,'Namespace groups need one icon each');
check(groupIcons.every(icon=>typeof icon==='string'&&icon.length>0),'Empty group icon');
check(new Set(groups).size===groups.length,'Duplicate group names');
for(const group of groups)check(typeof ko['{id:group}'+group]==='string'&&ko['{id:group}'+group].length>0,group+': missing Korean group name');
const rows=new Map();
for(const block of info.blocks){
    const key=block.attributes.subcategory||'';
    if(!rows.has(key))rows.set(key,[]);
    rows.get(key).push(block);
}
for(const [subcategory,blocks] of rows){
    const label=subcategory||'(root)';
    const colors=new Set(blocks.map(b=>b.attributes.color||ns.color));
    check(colors.size===1,label+': blocks must share one color, got '+[...colors].join(','));
    const used=new Set(blocks.map(b=>b.attributes.group).filter(Boolean));
    if(blocks.length>1)check(used.size===0||blocks.every(b=>b.attributes.group),label+': every block needs a group once one does');
    for(const group of used)check(groups.includes(group),label+': group '+group+' not in namespace groups');
}
const allColors=new Set([...rows.values()].map(blocks=>blocks[0].attributes.color||ns.color));
check(allColors.size===rows.size,'Each subcategory must have its own color');

// 3. Korean block text.
const params=text=>(text.split('||')[0].match(/%\w+/g)||[]).concat((text.split('||')[1]||'').match(/%\w+/g)||[]).sort();
const multiRow=new Set(['ezmaker.setNeoPixelBar','ezmaker.setNeoPixelRing']);
for(const block of info.blocks){
    const text=ko[block.qName+'|block'];
    check(typeof text==='string',block.qName+': missing Korean block text');
    check(JSON.stringify(params(text))===JSON.stringify(params(block.attributes.block)),block.qName+': Korean inputs differ from English');
    if(!multiRow.has(block.qName))check(!text.split('||')[0].includes('|'),block.qName+': Korean block text must stay on one line');
    check(!/\s{2,}/.test(text),block.qName+': double space in Korean text');
}
// MakeCode stacks every input on its own row when a block has 4+ parameters and no inlineInputMode
// (pxtblocks/loader.ts), which made the NeoPixel blocks tall and ragged.
for(const block of info.blocks.filter(b=>b.parameters.length>=4))
    check(block.attributes.inlineInputMode==='inline',block.qName+': 4+ inputs need inlineInputMode=inline');
// Color rows of the bar/ring blocks: title row, then at most 7 color inputs per row.
for(const qName of multiRow){
    const block=info.blocks.find(b=>b.qName===qName);
    check(block.attributes.inlineInputMode==='inline',qName+': colors should stay inline in rows');
    for(const text of [block.attributes.block,ko[qName+'|block']]){
        const parts=text.split('|');
        check(parts.length>=2,qName+': title and colors on separate rows');
        check(parts.slice(1).every(part=>(part.match(/%c\d+/g)||[]).length<=7),qName+': too many colors on one row');
    }
}
console.log(`PASS: ${checks} toolbox design and block compatibility checks (${info.blocks.length} blocks, ${rows.size} toolbox rows).`);
