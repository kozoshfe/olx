const configurationStorageKey = 'laptop-generator-configuration-v1';
let notebookConfiguration = NotebookConfiguration.normalize({version:1, models:NotebookConfiguration.defaults});
let configurationMode = 'loading';
let configurationSaving = false;
let activeCatalog = 'models';
const editingCatalogIds = {models:null, processors:null, graphics:null};
const configurationCatalogs = {
  models: {
    form:'model_form', input:'config_model', save:'save_model', cancel:'cancel_model_edit', select:'olx_model', field:'model',
    title:'Збережені моделі', add:'Додати модель', added:'Модель додано до параметрів', updated:'Модель оновлено', deleted:'Модель видалено'
  },
  processors: {
    form:'processor_form', input:'config_processor', save:'save_processor', cancel:'cancel_processor_edit', select:'olx_cpu', field:'cpu',
    title:'Збережені процесори', add:'Додати процесор', added:'Процесор додано до параметрів', updated:'Процесор оновлено', deleted:'Процесор видалено'
  },
  graphics: {
    form:'graphics_form', input:'config_graphics', save:'save_graphics', cancel:'cancel_graphics_edit', select:'olx_gpu', field:'gpu',
    title:'Збережені відеокарти', add:'Додати відеокарту', added:'Відеокарту додано до параметрів', updated:'Відеокарту оновлено', deleted:'Відеокарту видалено'
  }
};

function catalogItemName(kind, item){
  return kind === 'models' ? `${item.brand} ${item.model}` : item.name;
}

function selectedLaptopName(){
  const selected = document.getElementById('olx_model').value;
  if(selected !== 'Інше') return selected;
  return [document.getElementById('olx_model_custom').value.trim(),
    document.getElementById('olx_model_details').value.trim()].filter(Boolean).join(' ');
}

function selectedLaptopBrand(){
  const selectedId = document.getElementById('olx_model').selectedOptions[0]?.dataset.entryId;
  const selected = notebookConfiguration.models.find(item => item.id === selectedId);
  if(selected) return selected.brand;
  const name = selectedLaptopName();
  return configurationBrands().sort((a, b) => b.length - a.length)
    .find(brand => name === brand || name.startsWith(`${brand} `)) || name.split(' ')[0];
}

function configurationBrands(){
  return [...new Set(notebookConfiguration.models.map(item => item.brand))];
}

function refreshConfigurationOptions(){
  Object.entries(configurationCatalogs).forEach(([kind, catalog]) => {
    const select = document.getElementById(catalog.select);
    const previousValue = select.value;
    const previousId = select.selectedOptions[0]?.dataset.entryId;
    const items = notebookConfiguration[kind];
    const selected = items.find(item => item.id === previousId);
    select.replaceChildren(...items.map(item => {
      const name = catalogItemName(kind, item);
      const option = new Option(name, name);
      option.dataset.entryId = item.id;
      return option;
    }), new Option('Інше', 'Інше'));
    const preferredValue = selected ? catalogItemName(kind, selected) : previousValue;
    if([...select.options].some(option => option.value === preferredValue)) select.value = preferredValue;
    toggleCustomField('olx', catalog.field);
  });
  generateOlx();
  generateTelegram();
}

function renderCatalogList(){
  const kind = activeCatalog;
  const items = notebookConfiguration[kind];
  const list = document.getElementById('model_list');
  document.getElementById('catalog_list_title').textContent = configurationCatalogs[kind].title;
  document.getElementById('model_count').textContent = kind === 'models'
    ? `Марок: ${configurationBrands().length} · Моделей: ${items.length}` : `Усього: ${items.length}`;
  document.getElementById('config_brands').replaceChildren(...configurationBrands().map(brand => new Option(brand, brand)));
  list.replaceChildren();
  if(!items.length){
    const empty = document.createElement('p');
    empty.className = 'model-empty';
    empty.textContent = 'Список порожній.';
    list.append(empty);
  }
  items.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'model-row';
    row.dataset.entryId = item.id;
    const name = document.createElement('div');
    name.className = 'model-name';
    if(kind === 'models'){
      const brand = document.createElement('span');
      brand.className = 'model-brand';
      brand.textContent = item.brand;
      name.append(brand);
    }
    const title = document.createElement('strong');
    title.textContent = kind === 'models' ? item.model : item.name;
    name.append(title);
    const actions = document.createElement('div');
    actions.className = 'model-actions';
    [['Вище', -1, index === 0], ['Нижче', 1, index === items.length - 1]]
      .forEach(([label, direction, unavailable]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'model-action';
        button.textContent = label;
        button.dataset.direction = String(direction);
        button.dataset.unavailable = String(unavailable);
        button.setAttribute('aria-label', `Перемістити ${catalogItemName(kind, item)} ${label.toLowerCase()}`);
        button.addEventListener('click', () => moveCatalogItem(kind, item.id, direction));
        actions.append(button);
      });
    [['Редагувати', 'edit', () => editCatalogItem(kind, item.id)], ['Видалити', 'danger', () => deleteCatalogItem(kind, item.id)]]
      .forEach(([label, style, action]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `model-action ${style}`;
        button.textContent = label;
        button.setAttribute('aria-label', `${label} ${catalogItemName(kind, item)}`);
        button.addEventListener('click', action);
        actions.append(button);
      });
    row.append(name, actions);
    list.append(row);
  });
  setConfigurationBusy(configurationSaving);
}

function setActiveCatalog(kind){
  if(!configurationCatalogs[kind] || configurationSaving) return;
  activeCatalog = kind;
  document.querySelectorAll('[data-catalog]').forEach(button => {
    const active = button.dataset.catalog === kind;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  document.querySelectorAll('[data-catalog-form]').forEach(form => { form.hidden = form.dataset.catalogForm !== kind; });
  setConfigurationError();
  renderCatalogList();
}

function setConfigurationBusy(busy){
  configurationSaving = busy;
  const disabled = busy || !['server', 'browser'].includes(configurationMode);
  document.querySelectorAll('[data-catalog-form] input, [data-catalog-form] button, #model_list button').forEach(control => {
    control.disabled = disabled || control.dataset.unavailable === 'true';
  });
  document.querySelectorAll('[data-catalog]').forEach(button => { button.disabled = busy; });
  Object.entries(configurationCatalogs).forEach(([kind, catalog]) => {
    document.getElementById(catalog.save).textContent = busy && activeCatalog === kind
      ? 'Збереження…' : editingCatalogIds[kind] ? 'Зберегти зміни' : catalog.add;
  });
}

function setConfigurationError(message = ''){
  const error = document.getElementById('configuration_error');
  error.textContent = message;
  error.hidden = !message;
}

function resetCatalogForm(kind){
  const catalog = configurationCatalogs[kind];
  editingCatalogIds[kind] = null;
  document.getElementById(catalog.form).reset();
  document.getElementById(catalog.cancel).hidden = true;
  setConfigurationError();
  setConfigurationBusy(configurationSaving);
}

function editCatalogItem(kind, id){
  const item = notebookConfiguration[kind].find(entry => entry.id === id);
  if(!item || configurationSaving) return;
  const catalog = configurationCatalogs[kind];
  editingCatalogIds[kind] = id;
  if(kind === 'models') document.getElementById('config_brand').value = item.brand;
  document.getElementById(catalog.input).value = kind === 'models' ? item.model : item.name;
  document.getElementById(catalog.cancel).hidden = false;
  setConfigurationError();
  setConfigurationBusy(false);
  document.getElementById(catalog.input).focus();
}

async function persistCatalogItems(kind, items){
  const next = NotebookConfiguration.normalize({...notebookConfiguration, [kind]:items});
  if(configurationMode === 'server'){
    const response = await fetch('/api/configuration', {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(next), signal:AbortSignal.timeout(8000)
    });
    if(!response.ok){
      const result = await response.json().catch(() => ({}));
      throw new Error(result.error || 'Не вдалося зберегти зміни. Спробуйте ще раз.');
    }
  }
  try { localStorage.setItem(configurationStorageKey, JSON.stringify(next)); }
  catch(error){
    if(configurationMode !== 'server') throw new Error('Не вдалося зберегти дані в браузері. Перевірте, чи дозволене локальне сховище.');
  }
  notebookConfiguration = next;
  refreshConfigurationOptions();
  renderCatalogList();
}

async function submitCatalogItem(event, kind){
  event.preventDefault();
  if(configurationSaving || !['server', 'browser'].includes(configurationMode)) return;
  const catalog = configurationCatalogs[kind];
  const editingId = editingCatalogIds[kind];
  setConfigurationError();
  const item = {id:editingId || `entry-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`};
  const value = document.getElementById(catalog.input).value;
  if(kind === 'models'){
    item.brand = document.getElementById('config_brand').value;
    item.model = value;
  } else item.name = value;
  const items = editingId ? notebookConfiguration[kind].map(entry => entry.id === editingId ? item : entry) : [...notebookConfiguration[kind], item];
  setConfigurationBusy(true);
  let saved = false;
  try {
    await persistCatalogItems(kind, items);
    resetCatalogForm(kind);
    if(kind === 'models') document.getElementById('config_brand').value = notebookConfiguration.models.find(entry => entry.id === item.id).brand;
    showToast(editingId ? catalog.updated : catalog.added);
    saved = true;
  } catch(error){
    setConfigurationError(error.name === 'TimeoutError' ? 'Збереження не підтверджено. Перевірте з’єднання та спробуйте ще раз.' : error.message);
  } finally {
    setConfigurationBusy(false);
    if(saved) document.getElementById(catalog.input).focus();
  }
}

async function deleteCatalogItem(kind, id){
  if(configurationSaving || !['server', 'browser'].includes(configurationMode)) return;
  const catalog = configurationCatalogs[kind];
  setConfigurationError();
  setConfigurationBusy(true);
  try {
    await persistCatalogItems(kind, notebookConfiguration[kind].filter(item => item.id !== id));
    if(editingCatalogIds[kind] === id) resetCatalogForm(kind);
    showToast(catalog.deleted);
  } catch(error){ setConfigurationError(error.message); }
  finally {
    setConfigurationBusy(false);
    document.getElementById(catalog.input).focus();
  }
}

async function moveCatalogItem(kind, id, direction){
  if(configurationSaving || !['server', 'browser'].includes(configurationMode) || ![-1, 1].includes(direction)) return;
  const items = [...notebookConfiguration[kind]];
  const index = items.findIndex(item => item.id === id);
  const targetIndex = index + direction;
  if(index < 0 || targetIndex < 0 || targetIndex >= items.length) return;
  const item = items[index];
  [items[index], items[targetIndex]] = [items[targetIndex], items[index]];
  setConfigurationError();
  setConfigurationBusy(true);
  try {
    await persistCatalogItems(kind, items);
    showToast(`${catalogItemName(kind, item)}: позиція ${targetIndex + 1} з ${items.length}`);
  } catch(error){
    setConfigurationError(error.message);
    showToast('Не вдалося зберегти порядок. Спробуйте ще раз.');
  } finally {
    setConfigurationBusy(false);
    const row = [...document.querySelectorAll('#model_list .model-row')].find(element => element.dataset.entryId === id);
    const button = row?.querySelector(`[data-direction="${direction}"]:not(:disabled)`) || row?.querySelector('button:not(:disabled)');
    button?.focus({preventScroll:true});
    row?.scrollIntoView({block:'nearest'});
  }
}

async function loadNotebookConfiguration(){
  configurationMode = 'loading';
  setConfigurationBusy(false);
  setConfigurationError();
  document.getElementById('retry_configuration').hidden = true;
  try {
    const saved = localStorage.getItem(configurationStorageKey);
    if(saved) notebookConfiguration = NotebookConfiguration.normalize(JSON.parse(saved));
  } catch(error) { /* Use the server or built-in values if the browser cache is unavailable. */ }
  configurationMode = 'browser';
  if(location.protocol !== 'file:' && !location.hostname.endsWith('.github.io')){
    try {
      const response = await fetch('/api/configuration', {cache:'no-store', signal:AbortSignal.timeout(5000)});
      if(response.ok){
        const saved = await response.json();
        if(!Array.isArray(saved.processors) || !Array.isArray(saved.graphics)){
          throw new Error('Перезапустіть локальний сервер, щоб увімкнути процесори й відеокарти.');
        }
        notebookConfiguration = NotebookConfiguration.normalize(saved);
        configurationMode = 'server';
      } else if(![404,405].includes(response.status)){
        throw new Error('Не вдалося завантажити конфігурацію. Повторіть спробу.');
      }
    } catch(error){
      configurationMode = 'error';
      setConfigurationError(error.message === 'Перезапустіть локальний сервер, щоб увімкнути процесори й відеокарти.'
        ? error.message : 'Не вдалося завантажити конфігурацію. Перевірте з’єднання та повторіть спробу.');
      document.getElementById('retry_configuration').hidden = false;
    }
  }
  refreshConfigurationOptions();
  renderCatalogList();
}

function initializeNotebookConfiguration(){
  Object.entries(configurationCatalogs).forEach(([kind, catalog]) => {
    document.getElementById(catalog.form).addEventListener('submit', event => submitCatalogItem(event, kind));
    document.getElementById(catalog.cancel).addEventListener('click', () => resetCatalogForm(kind));
  });
  document.querySelectorAll('[data-catalog]').forEach(button => button.addEventListener('click', () => setActiveCatalog(button.dataset.catalog)));
  document.getElementById('retry_configuration').addEventListener('click', loadNotebookConfiguration);
  loadNotebookConfiguration();
}
