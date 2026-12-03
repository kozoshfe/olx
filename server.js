const http = require('http');
const fs = require('fs');
const path = require('path');
const {normalize: normalizeConfiguration} = require('./configuration');

const root = __dirname;
const checklistPath = path.join(root, 'checklist.json');
const configurationPath = path.join(root, 'configuration.json');
const port = Number(process.env.PORT) || 4175;
const contentTypes = {
  '.png': 'image/png',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8'
};

function sendJson(response, status, data){
  response.writeHead(status, {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store'});
  response.end(JSON.stringify(data));
}
function validChecklist(value){
  return Array.isArray(value) && value.every(item => item && typeof item.label === 'string' && ['line', 'options'].includes(item.type));
}

http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if(url.pathname === '/api/configuration'){
    if(request.method === 'GET'){
      try {
        return sendJson(response, 200, normalizeConfiguration(JSON.parse(fs.readFileSync(configurationPath, 'utf8'))));
      } catch {
        return sendJson(response, 500, {error:'Не вдалося прочитати конфігурацію.'});
      }
    }
    if(request.method === 'POST'){
      let body = '';
      let tooLarge = false;
      request.on('data', chunk => {
        if(tooLarge) return;
        body += chunk;
        if(Buffer.byteLength(body) > 256 * 1024){
          tooLarge = true;
          sendJson(response, 413, {error:'Конфігурація завелика.'});
        }
      });
      request.on('end', () => {
        if(tooLarge) return;
        let configuration;
        try { configuration = normalizeConfiguration(JSON.parse(body)); }
        catch(error) { return sendJson(response, 400, {error:error.message}); }
        try {
          fs.writeFileSync(`${configurationPath}.tmp`, `${JSON.stringify(configuration, null, 2)}\n`, 'utf8');
          fs.renameSync(`${configurationPath}.tmp`, configurationPath);
          return sendJson(response, 200, configuration);
        } catch {
          return sendJson(response, 500, {error:'Не вдалося зберегти конфігурацію. Спробуйте ще раз.'});
        }
      });
      return;
    }
    return sendJson(response, 405, {error:'Метод не підтримується'});
  }
  if(url.pathname === '/api/checklist'){
    if(request.method === 'GET'){
      fs.readFile(checklistPath, 'utf8', (error, data) => {
        if(error) return sendJson(response, 500, {error:'Не вдалося прочитати чек-лист'});
        try { sendJson(response, 200, JSON.parse(data)); }
        catch { sendJson(response, 500, {error:'Файл чек-листа має некоректний формат'}); }
      });
      return;
    }
    if(request.method === 'POST'){
      let body = '';
      request.on('data', chunk => {
        body += chunk;
        if(body.length > 1024 * 1024) request.destroy();
      });
      request.on('end', () => {
        try {
          const checklist = JSON.parse(body);
          if(!validChecklist(checklist)) return sendJson(response, 400, {error:'Некоректні дані чек-листа'});
          fs.writeFile(checklistPath, `${JSON.stringify(checklist, null, 2)}\n`, 'utf8', error => {
            if(error) return sendJson(response, 500, {error:'Не вдалося зберегти чек-лист'});
            sendJson(response, 200, {ok:true});
          });
        } catch { sendJson(response, 400, {error:'Некоректний JSON'}); }
      });
      return;
    }
    return sendJson(response, 405, {error:'Метод не підтримується'});
  }

  const relativePath = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const filePath = path.resolve(root, relativePath);
  if(!filePath.startsWith(`${root}${path.sep}`)){
    response.writeHead(403); response.end('Forbidden'); return;
  }
  fs.readFile(filePath, (error, data) => {
    if(error){ response.writeHead(404); response.end('Not found'); return; }
    response.writeHead(200, {'Content-Type':contentTypes[path.extname(filePath)] || 'application/octet-stream', 'Cache-Control':'no-store'});
    response.end(data);
  });
}).listen(port, '127.0.0.1', () => console.log(`Генератор відкритий: http://127.0.0.1:${port}`));
