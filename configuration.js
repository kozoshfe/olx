(function(root){
  const defaults = [
    {id:'hp-elitebook-850-g7', brand:'HP', model:'EliteBook 850 G7'},
    {id:'hp-zbook-g4', brand:'HP', model:'Zbook G4'},
    {id:'hp-zbook-g5', brand:'HP', model:'Zbook G5'},
    {id:'hp-zbook-g6', brand:'HP', model:'Zbook G6'}
  ];
  const defaultProcessors = ['i5-10210U', 'i5-10310U', 'i7-8750H', 'i7-9850H', 'i7-7820HQ']
    .map((name, index) => ({id:`cpu-${index + 1}`, name}));
  const defaultGraphics = [
    'HD Graphics 620', 'Intel UHD Graphics 620', 'Intel UHD Graphics 630',
    'Intel UHD Graphics', 'Intel Iris Xe Graphics', 'NVIDIA Quadro M1200',
    'NVIDIA Quadro M2000', 'NVIDIA Quadro M2200', 'NVIDIA Quadro P600',
    'NVIDIA Quadro P1000', 'NVIDIA Quadro P2000', 'NVIDIA Quadro T1000', 'NVIDIA Quadro T2000'
  ].map((name, index) => ({id:`gpu-${index + 1}`, name}));
  const clean = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  const key = value => clean(value).toLocaleLowerCase('uk');
  function normalizeComponents(items, fallback, label){
    // Older saved configurations contain only models. An empty list remains empty.
    if(items === undefined) items = fallback;
    if(!Array.isArray(items) || items.length > 500) throw new Error(`Некоректний список: ${label}.`);
    const ids = new Set();
    const names = new Set();
    return items.map(item => {
      if(!item || typeof item.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(item.id) || ids.has(item.id)){
        throw new Error('Некоректний ідентифікатор запису.');
      }
      const name = clean(item.name);
      if(!name) throw new Error('Вкажіть назву.');
      if(name.length > 120) throw new Error('Назва — до 120 символів.');
      const nameKey = key(name);
      if(nameKey === key('Інше')) throw new Error('«Інше» вже доступне для ручного введення.');
      if(names.has(nameKey)) throw new Error('Така назва вже є у списку.');
      ids.add(item.id);
      names.add(nameKey);
      return {id:item.id, name};
    });
  }
  function normalize(value){
    if(!value || value.version !== 1 || !Array.isArray(value.models) || value.models.length > 500){
      throw new Error('Некоректний формат конфігурації.');
    }
    const ids = new Set();
    const names = new Set();
    const brands = new Map();
    const models = value.models.map(item => {
      if(!item || typeof item.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(item.id) || ids.has(item.id)){
        throw new Error('Некоректний ідентифікатор моделі.');
      }
      let brand = clean(item.brand);
      const model = clean(item.model);
      if(!brand || !model) throw new Error('Вкажіть марку та модель ноутбука.');
      if(brand.length > 60 || model.length > 120) throw new Error('Марка — до 60 символів, модель — до 120.');
      const brandKey = key(brand);
      brand = brands.get(brandKey) || brand;
      brands.set(brandKey, brand);
      const nameKey = JSON.stringify([brandKey, key(model)]);
      if(names.has(nameKey)) throw new Error('Така модель цієї марки вже є у списку.');
      ids.add(item.id);
      names.add(nameKey);
      return {id:item.id, brand, model};
    });
    return {
      version:1,
      models,
      processors:normalizeComponents(value.processors, defaultProcessors, 'процесори'),
      graphics:normalizeComponents(value.graphics, defaultGraphics, 'відеокарти')
    };
  }
  const api = {defaults, defaultProcessors, defaultGraphics, clean, key, normalize};
  if(typeof module === 'object' && module.exports) module.exports = api;
  else root.NotebookConfiguration = api;
})(globalThis);
