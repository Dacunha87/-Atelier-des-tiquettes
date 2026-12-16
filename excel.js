const all = (root, name) => Array.from(root.getElementsByTagNameNS('*', name));
const child = (root, name) => Array.from(root.children).find(node => node.localName === name);
const rel = node => node.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
const resolve = (file, target) => new URL(target, new URL(file, 'https://excel.local/')).pathname.slice(1);
const relPath = path => path.replace(/([^/]+)$/, '_rels/$1.rels');

function unzip(buffer) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder();
  let end = buffer.byteLength - 22;
  while (end >= Math.max(0, buffer.byteLength - 65557) && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0 || end < buffer.byteLength - 65557) throw Error('Classeur illisible.');
  const entries = new Map();
  let position = view.getUint32(end + 16, true);
  for (let i = 0; i < view.getUint16(end + 10, true); i++) {
    if (view.getUint32(position, true) !== 0x02014b50) throw Error('Archive Excel invalide.');
    const length = view.getUint16(position + 28,true);
    const name = decoder.decode(bytes.subarray(position + 46, position + 46 + length));
    entries.set(name, {
      offset:view.getUint32(position + 42,true), size:view.getUint32(position + 20,true),
      expanded:view.getUint32(position + 24,true), method:view.getUint16(position + 10,true)
    });
    position += 46 + length + view.getUint16(position + 30,true) + view.getUint16(position + 32,true);
  }
  return async name => {
    if (!entries.has(name)) return null;
    const {offset,size,method,expanded} = entries.get(name);
    if (expanded > 30_000_000 || ![0,8].includes(method)) throw Error('Archive Excel non prise en charge.');
    const start = offset + 30 + view.getUint16(offset + 26,true) + view.getUint16(offset + 28,true);
    const data = new Blob([bytes.subarray(start,start+size)]);
    return method === 0 ? data : new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
  };
}

export async function workbook(file) {
  const read = unzip(await file.arrayBuffer());
  const xml = async path => {
    const part = await read(path);
    const doc = new DOMParser().parseFromString(part ? await part.text() : '<empty/>','application/xml');
    if (doc.querySelector('parsererror')) throw Error('Contenu Excel invalide.');
    return doc;
  };
  const relationships = async path => new Map(all(await xml(relPath(path)), 'Relationship').filter(node => node.getAttribute('TargetMode') !== 'External').map(node => [node.getAttribute('Id'), resolve(path,node.getAttribute('Target'))]));
  const book = 'xl/workbook.xml';
  const [definition, links, strings] = await Promise.all([xml(book),relationships(book),xml('xl/sharedStrings.xml')]);
  const shared = all(strings,'si').map(item => all(item,'t').map(node => node.textContent).join(''));
  const sheets = all(definition,'sheet').map(node => ({name:node.getAttribute('name').trim(),path:links.get(rel(node))})).filter(sheet => sheet.path);
  if (!sheets.length) throw Error('Aucune feuille Excel trouvée.');
  const images = new Map();
  async function image(path) {
    if (!path || !/^xl\/media\/.+\.(png|jpe?g|gif|webp)$/i.test(path)) return '';
    if (!images.has(path)) images.set(path, (async () => {
      const blob = await read(path);
      return blob ? URL.createObjectURL(blob) : '';
    })());
    return images.get(path);
  }
  async function richImages() {
    const path = 'xl/richData/richValueRel.xml';
    const [meta,values,index,targets] = await Promise.all([xml('xl/metadata.xml'),xml('xl/richData/rdrichvalue.xml'),xml(path),relationships(path)]);
    const future = all(meta,'futureMetadata').find(node => node.getAttribute('name')==='XLRICHVALUE');
    const valueMeta = all(meta,'valueMetadata')[0];
    if (!future || !valueMeta) return [];
    const rich = all(values,'rv'), refs = all(index,'rel');
    return all(valueMeta,'rc').map(record => {
      const block = future.children[Number(record.getAttribute('v'))];
      const value = block && all(block,'rvb')[0];
      const item = value && rich[Number(value.getAttribute('i'))];
      const reference = item && refs[Number(child(item,'v')?.textContent)];
      return reference && targets.get(rel(reference));
    });
  }
  async function labels(sheet) {
    const doc = await xml(sheet.path);
    const rows = all(doc,'row');
    const nameColumn = /^Feuil[128]$/i.test(sheet.name) ? 'C' : 'A';
    const start = /^Feuil3$/i.test(sheet.name) ? 4 : /^(Feuil[128]|Prénoms)$/i.test(sheet.name) ? 1 : 3;
    const result = [];
    const drawing = all(doc,'drawing')[0];
    const anchored = new Map();
    if (drawing) {
      const path = (await relationships(sheet.path)).get(rel(drawing));
      if (path) {
        const [drawingDoc, targets] = await Promise.all([xml(path),relationships(path)]);
        for (const anchor of drawingDoc.documentElement.children) {
          const from = child(anchor,'from');
          const blip = all(anchor,'blip')[0];
          if (!from || !blip) continue;
          const row = Number(child(from,'row').textContent) + 1;
          const col = Number(child(from,'col').textContent);
          const target = targets.get(blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','embed'));
          if (!anchored.has(row)) anchored.set(row,[]);
          anchored.get(row).push({col,target});
        }
      }
    }
    const rich = /^Feuil1$/i.test(sheet.name) ? await richImages() : [];
    for (const row of rows) {
      const number = Number(row.getAttribute('r'));
      if (number < start) continue;
      const cell = Array.from(row.children).find(item => item.getAttribute('r') === nameColumn + number);
      if (!cell) continue;
      const type = cell.getAttribute('t');
      const raw = child(cell,'v')?.textContent;
      const value = type === 's' ? shared[Number(raw)] : type === 'inlineStr' ? all(cell,'t').map(node=>node.textContent).join('') : type === 'e' ? '' : raw;
      const name = value?.trim();
      if (!name) continue;
      const meta = Array.from(row.children).find(item => item.getAttribute('r') === 'A' + number)?.getAttribute('vm');
      const pictures = [...(anchored.get(number) ?? [])];
      if (/^Feuil2$/i.test(sheet.name)) pictures.push(...(anchored.get(number+1) ?? []).filter(item => item.col === 2));
      const imported = await Promise.all(pictures.sort((a,b)=>a.col-b.col).map(item=>image(item.target)));
      if (meta && rich[Number(meta)-1]) imported.unshift(await image(rich[Number(meta)-1]));
      result.push({name,images:[...new Set(imported.filter(Boolean))].slice(0,2)});
    }
    return result;
  }
  const order = ['Feuil8','Feuil1','Feuil2','Prénoms'];
  sheets.sort((a,b)=>(order.indexOf(a.name)+5)%5-(order.indexOf(b.name)+5)%5);
  return {sheets,labels};
}
