export const passportWidth = 35;
export const passportHeight = 45;

export function framePhoto(image, photo) {
  const frameRatio = passportWidth / passportHeight;
  const width = Math.max(1, photo.ratio / frameRatio) * photo.zoom;
  const height = Math.max(1, frameRatio / photo.ratio) * photo.zoom;
  image.style.width = width * 100 + '%';
  image.style.height = height * 100 + '%';
  image.style.left = (1 - width) * photo.x + '%';
  image.style.top = (1 - height) * photo.y + '%';
}

export function createPhotoEditor(onChange, sheetCapacity) {
  const byId = id => document.getElementById(id);
  const photos = [];
  const input = byId('photos');
  const picker = byId('pickPhotos');
  const cameraInput = byId('cameraPhoto');
  const cameraButton = byId('takePhoto');
  const status = byId('photoStatus');
  function addCard(photo) {
    const fragment = byId('photoTemplate').content.cloneNode(true);
    const card = fragment.querySelector('article');
    const image = card.querySelector('img');
    card.querySelector('.photoName').textContent = photo.name;
    image.src = photo.url;
    framePhoto(image,photo);
    const remove = card.querySelector('button');
    remove.setAttribute('aria-label','Supprimer ' + photo.name);
    remove.onclick = () => {
      photos.splice(photos.indexOf(photo),1);
      card.remove();
      onChange();
      URL.revokeObjectURL(photo.url);
      status.textContent = photos.length ? 'Photo supprimée.' : 'Importez des photos JPG, PNG ou WebP.';
      picker.focus();
    };
    for (const control of card.querySelectorAll('input[type="range"]')) {
      control.addEventListener('input',()=>{
        photo[control.dataset.field] = Number(control.value);
        framePhoto(image,photo);
        onChange();
      });
    }
    const copies = card.querySelector('[data-field="copies"]');
    const less = card.querySelector('[data-copy-action="less"]');
    const more = card.querySelector('[data-copy-action="more"]');
    const sheet = card.querySelector('[data-copy-action="sheet"]');
    function setCopies(value, syncField = true) {
      photo.copies = Math.min(Number(copies.max),Math.max(Number(copies.min),Math.floor(Number(value)) || 1));
      if (syncField) copies.value = photo.copies;
      less.disabled = photo.copies <= Number(copies.min);
      more.disabled = photo.copies >= Number(copies.max);
      onChange();
    }
    less.disabled = true;
    copies.oninput = () => setCopies(copies.value,false);
    copies.onchange = () => setCopies(copies.value);
    less.onclick = () => setCopies(photo.copies - 1);
    more.onclick = () => setCopies(photo.copies + 1);
    sheet.onclick = () => setCopies(sheetCapacity());
    byId('photoRows').append(fragment);
  }
  picker.onclick = () => input.click();
  cameraButton.onclick = () => cameraInput.click();
  async function addPhotos(event) {
    const source = event.currentTarget;
    const files = Array.from(source.files);
    source.value = '';
    if (!files.length) return;
    picker.disabled = true;
    cameraButton.disabled = true;
    status.textContent = 'Lecture des photos…';
    let added = 0;
    for (const file of files) {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.src = url;
      try {
        await image.decode();
        const photo = {url,name:file.name,ratio:image.naturalWidth/image.naturalHeight,zoom:1,x:50,y:50,copies:1};
        photos.push(photo);
        addCard(photo);
        added++;
      } catch {
        URL.revokeObjectURL(url);
      }
    }
    const failed = files.length - added;
    status.textContent = added + ' photo(s) importée(s).' + (failed ? ' ' + failed + ' fichier(s) illisible(s). Utilisez JPG, PNG ou WebP.' : '');
    picker.disabled = false;
    cameraButton.disabled = false;
    onChange();
  }
  input.addEventListener('change',addPhotos);
  cameraInput.addEventListener('change',addPhotos);
  return {planche:()=>photos.flatMap(photo=>Array(photo.copies).fill(photo))};
}
