import {workbook} from './excel.js';
import {createPhotoEditor, passportWidth, passportHeight, framePhoto} from './photos.js';
const byId = id => document.getElementById(id);
const make = (tag,content) => {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  return node;
};
const choices = [['fille.webp','Fille'],['garcon.webp','Garçon'],['','Sans pictogramme']];
let labels = [];
let excel;
let photoMode = false;
let pendingPhoto;
let editingPhoto;
let readingPendingPhoto = false;
const personalPhoto = ['photo','Photo personnelle'];

async function readLabelPhoto(file) {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return {url,name:file.name};
  } catch {
    URL.revokeObjectURL(url);
    throw Error('Photo illisible. Utilisez JPG, PNG ou WebP.');
  }
}
function releaseLabelPhoto(photo) {
  if (photo && pendingPhoto !== photo && !labels.some(item=>item.photo === photo)) URL.revokeObjectURL(photo.url);
}
function setLabelImage(item,selection) {
  item.selection = selection;
  if (selection === 'photo') item.images = [item.photo.url];
  else if (selection === 'imported') item.images = item.original;
  else item.images = selection ? [selection] : [];
}

const settings = ['orientation','width','height','border'];
function printLayout() {
  const portrait = byId('orientation').value === 'portrait';
  const pw = portrait ? 210 : 297;
  const ph = portrait ? 297 : 210;
  const width = photoMode ? passportWidth : Math.min(pw - 20, Math.max(40, Number(byId('width').value) || 195));
  const height = photoMode ? passportHeight : Math.min(ph - 20, Math.max(20, Number(byId('height').value) || 39));
  const gap = 2;
  const cols = Math.floor((pw - 20 + gap)/(width + gap));
  const lines = Math.floor((ph - 20 + gap)/(height + gap));
  return {pw,ph,width,height,gap,cols,capacity:cols*lines};
}
function preview() {
  const {pw,ph,width,height,gap,cols,capacity} = printLayout();
  byId('printSize').textContent = '@page{size:A4 ' + byId('orientation').value + ';margin:0}';
  byId('width').max = pw - 20;
  byId('height').max = ph - 20;
  const active = photoMode ? photos.planche() : labels.filter(item => item.name.trim());
  const unit = photoMode ? 'photo' : 'étiquette';
  const pages = Math.ceil(active.length/capacity);
  byId('count').textContent = active.length + ' ' + unit + (active.length === 1 ? '' : 's');
  byId('hint').textContent = width + ' × ' + height + ' mm · ' + pages + ' page' + (pages === 1 ? '' : 's') + ' · Impression à 100 %';
  byId('print').disabled = !active.length;
  const fragment = document.createDocumentFragment();
  for (let page = 0; page < Math.max(1,pages); page++) {
    const sheet = make('div');
    sheet.className = 'sheet';
    const mm = value => (value/pw*100) + 'cqw';
    for (const [key,value] of Object.entries({pw,ph,cols,lw:mm(width),lh:mm(height),gap:mm(gap),top:mm(10)})) sheet.style.setProperty('--'+key,value);
    const grid = make('div');
    grid.className = byId('border').checked ? 'labels cut' : 'labels';
    for (const item of active.slice(page*capacity, (page+1)*capacity)) {
      if (photoMode) {
        const frame = make('div');
        frame.className = 'passportFrame';
        const image = make('img');
        image.src = item.url;
        image.alt = item.name;
        framePhoto(image,item);
        frame.append(image);
        grid.append(frame);
        continue;
      }
      const tag = make('div');
      tag.className = 'tag';
      const title = make('span',item.name.trim());
      const size = Math.min(height * .65, width * (item.images.length ? .69 : .88) / Math.max(1, item.name.trim().length * .57));
      title.style.fontSize = mm(size);
      item.images.forEach((src,index) => {
        const img = make('img');
        img.src = src;
        img.alt = '';
        if (item.selection === 'photo') img.className = 'labelPortrait';
        if (index === 0) tag.append(img);
        else tag.append(title,img);
      });
      if (item.images.length < 2) tag.append(title);
      grid.append(tag);
    }
    sheet.append(grid);
    if (!pages) {
      const empty = make('p',photoMode ? 'Importez des photos pour préparer votre planche.' : 'Ajoutez ou importez des étiquettes pour voir votre planche.');
      empty.className='empty';
      sheet.append(empty);
    }
    fragment.append(sheet);
  }
  byId('pages').replaceChildren(fragment);
}
function render() {
  byId('rows').replaceChildren(...labels.map((item,index) => {
    const row = make('div');
    row.className='row';
    const name = make('input');
    name.value=item.name;
    name.setAttribute('aria-label','Texte de l’étiquette '+(index+1));
    name.addEventListener('input',()=>{item.name=name.value;preview()});
    const select=make('select');
    select.setAttribute('aria-label','Pictogramme ou photo de l’étiquette '+(index+1));
    const imported = item.original?.length ? [['imported','Image Excel'],...choices] : choices;
    for (const [value,title] of [...imported,personalPhoto]) {
      const opt = make('option',title);
      opt.value=value;
      select.append(opt);
    }
    select.value=item.selection;
    select.addEventListener('change',()=>{
      if (select.value === 'photo' && !item.photo) {
        select.value = item.selection;
        photoButton.focus();
        return;
      }
      setLabelImage(item,select.value);
      updatePhotoButton();
      preview();
    });
    const remove=make('button','×');
    remove.className='remove';
    remove.setAttribute('aria-label','Supprimer l’étiquette '+(index+1));
    remove.onclick=()=>{labels.splice(index,1);releaseLabelPhoto(item.photo);render()};
    const photoButton = make('button','Changer la photo');
    photoButton.className = 'secondary labelPhotoButton';
    photoButton.onclick = () => {
      editingPhoto = item;
      byId('rowPhoto').click();
    };
    function updatePhotoButton() {
      photoButton.textContent = item.photo ? 'Changer la photo' : 'Importer une photo';
    }
    updatePhotoButton();
    row.append(name,select,remove,photoButton);
    return row;
  }));
  preview();
}
const labelPhoto = byId('labelPhoto');
function resetLabelPhoto() {
  const previous = pendingPhoto;
  pendingPhoto = undefined;
  labelPhoto.value = '';
  byId('labelPhotoName').textContent = '';
  releaseLabelPhoto(previous);
}
function toggleLabelPhoto() {
  const show = byId('icon').value === 'photo';
  byId('labelPhotoField').hidden = !show;
  if (!show) resetLabelPhoto();
}
byId('icon').onchange = toggleLabelPhoto;
labelPhoto.onchange = async () => {
  const file = labelPhoto.files[0];
  if (!file) return;
  resetLabelPhoto();
  readingPendingPhoto = true;
  labelPhoto.disabled = true;
  try {
    const photo = await readLabelPhoto(file);
    if (byId('icon').value === 'photo') {
      pendingPhoto = photo;
      byId('labelPhotoName').textContent = photo.name;
    } else releaseLabelPhoto(photo);
  } catch (error) {
    byId('status').textContent = error.message;
  } finally {
    readingPendingPhoto = false;
    labelPhoto.disabled = false;
  }
};
byId('rowPhoto').onchange = async event => {
  const file = event.target.files[0];
  const item = editingPhoto;
  event.target.value = '';
  editingPhoto = undefined;
  if (!file || !item) return;
  try {
    const photo = await readLabelPhoto(file);
    if (!labels.includes(item)) {
      releaseLabelPhoto(photo);
      return;
    }
    const previous = item.photo;
    item.photo = photo;
    setLabelImage(item,'photo');
    releaseLabelPhoto(previous);
    render();
    byId('status').textContent = 'Photo ajoutée à l’étiquette.';
  } catch (error) {
    byId('status').textContent = error.message;
  }
};
byId('kind').onchange = () => {
  if (byId('kind').value === 'teeth') {
    byId('names').value='Brosse à dents du jour';
    byId('icon').value='';
    toggleLabelPhoto();
  }
  byId('names').focus();
};
byId('add').onsubmit = event => {
  event.preventDefault();
  const names = byId('names').value.split(/\r?\n/).map(name=>name.trim()).filter(Boolean);
  if (!names.length) {
    byId('names').focus();
    byId('status').textContent='Saisissez un prénom ou un texte.';
    return;
  }
  const selection = byId('icon').value;
  if (selection === 'photo' && !pendingPhoto) {
    byId('status').textContent = readingPendingPhoto ? 'Lecture de la photo…' : 'Importez une photo pour cette étiquette.';
    if (!readingPendingPhoto) labelPhoto.focus();
    return;
  }
  for (const name of names) {
    const item = {name};
    if (selection === 'photo') item.photo = pendingPhoto;
    setLabelImage(item,selection);
    labels.push(item);
  }
  if (selection === 'photo') resetLabelPhoto();
  byId('names').value='';
  byId('status').textContent=names.length+' étiquette(s) ajoutée(s).';
  render();
  byId('names').focus();
};
byId('import').onclick=()=>byId('file').click();
byId('file').onchange=async()=>{
  const file=byId('file').files[0];
  if (!file) return;
  byId('file').value='';
  byId('importOptions').hidden=true;
  byId('import').disabled=true;
  byId('status').textContent='Lecture du classeur…';
  try {
    excel=await workbook(file);
    byId('source').replaceChildren(...excel.sheets.map((sheet,index)=>{
      const opt=make('option',({'Feuil8':'Sieste illustrée · Feuil8','Feuil1':'Sieste illustrée · Feuil1','Feuil2':'Brosse à dents · Feuil2'})[sheet.name] || sheet.name);
      opt.value=index;
      return opt;
    }));
    byId('importOptions').hidden=false;
    byId('status').textContent='Choisissez la feuille à ajouter à votre planche.';
  } catch {
    byId('status').textContent='Impossible de lire ce classeur. Choisissez un fichier .xlsx valide.';
  } finally {
    byId('import').disabled=false;
  }
};
byId('load').onclick=async()=>{
  const button=byId('load');
  button.disabled=true;
  byId('import').disabled=true;
  try {
    const imported=await excel.labels(excel.sheets[Number(byId('source').value)]);
    labels.push(...imported.map(item=>({...item,original:item.images,selection:item.images.length?'imported':''})));
    render();
    byId('status').textContent=imported.length ? imported.length+' étiquette(s) importée(s).' : 'Cette feuille ne contient aucun texte à importer.';
  } catch {
    byId('status').textContent='Impossible de lire les étiquettes de cette feuille.';
  } finally {
    button.disabled=false;
    byId('import').disabled=false;
  }
};
for (const field of settings) byId(field).addEventListener('input',preview);
byId('print').onclick=async()=>{
  await Promise.allSettled([...byId('pages').querySelectorAll('img')].map(img=>img.decode()));
  window.print();
};
const photos = createPhotoEditor(preview,()=>printLayout().capacity);
function switchMode(showPhotos) {
  photoMode = showPhotos;
  byId('photoPanel').hidden = !photoMode;
  byId('labelPanel').hidden = photoMode;
  byId('labelWidth').hidden = photoMode;
  byId('labelHeight').hidden = photoMode;
  byId('photoMode').setAttribute('aria-pressed',photoMode);
  byId('labelMode').setAttribute('aria-pressed',!photoMode);
  preview();
}
byId('photoMode').onclick=()=>switchMode(true);
byId('labelMode').onclick=()=>switchMode(false);
preview();
