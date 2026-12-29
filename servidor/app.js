// Aplicación de práctica. Tratala como caja negra: el contrato está en LEEME.md.
const http = require('node:http');
const { randomUUID } = require('node:crypto');

const PUERTO = 4010;
const PLANES = { BASICO: 100, PLUS: 250 };
const PAISES = {
  AR: { moneda: 'ARS', impuesto: 0.21 },
  CL: { moneda: 'CLP', impuesto: 0.21 },
  PE: { moneda: 'PEN', impuesto: 0.18 },
};
const ESTADOS = ['ACTIVA', 'SUSPENDIDA'];
const tokens = new Set();
const lineas = new Map();

function alta(iccid, pais, plan, estado) {
  const l = { id: randomUUID(), iccid, pais, plan, estado };
  lineas.set(l.id, l);
  return l;
}
function ver(l) {
  if (l.destino && Date.now() >= l.listoEn) {
    l.estado = l.destino;
    delete l.destino;
  }
  const { id, iccid, pais, plan, estado } = l;
  return { id, iccid, pais, plan, estado };
}
function cambiar(l, destino) {
  l.estado = 'EN_PROCESO';
  l.destino = destino;
  l.listoEn = Date.now() + 1000 + Math.random() * 2000;
}

alta('8954000000000000001', 'AR', 'BASICO', 'ACTIVA');
alta('8954000000000000002', 'AR', 'PLUS', 'SUSPENDIDA');
alta('8956000000000000001', 'CL', 'BASICO', 'ACTIVA');
alta('8951000000000000001', 'PE', 'PLUS', 'ACTIVA');

const PAGINA = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Líneas</title>
<style>body{font-family:Arial;margin:2rem;color:#1d296b}td,th{padding:.4rem 1rem;border:1px solid #bfc5dd;text-align:left}div{margin:.6rem 0}[hidden]{display:none}</style></head>
<body><main><h1>Líneas IoT</h1>
<section id="ingreso"><form><div><label for="u">Usuario</label> <input id="u"></div>
<div><label for="c">Clave</label> <input id="c" type="password"></div><button>Ingresar</button><p role="alert"></p></form></section>
<section id="listado" hidden><label for="p">País</label> <select id="p"><option value="">Todos</option><option>AR</option><option>CL</option><option>PE</option></select>
<p role="status"></p><table><thead><tr><th>ICCID</th><th>País</th><th>Estado</th></tr></thead><tbody></tbody></table></section></main>
<script>
const $=s=>document.querySelector(s);let token;const roto=new URLSearchParams(location.search).get('falla')==='filtro';
const espera=()=>new Promise(r=>setTimeout(r,400+Math.random()*1200));
async function cargar(){const p=$('#p').value;$('[role=status]').textContent='Cargando…';await espera();
const r=await fetch('/api/lineas'+(p&&!roto?'?pais='+p:''),{headers:{authorization:'Bearer '+token}});const l=await r.json();
$('tbody').replaceChildren(...l.map(d=>{const f=document.createElement('tr');for(const v of [d.iccid,d.pais,d.estado]){const c=document.createElement('td');c.textContent=v;f.append(c)}return f}));
$('[role=status]').textContent=l.length+' líneas'}
$('form').onsubmit=async e=>{e.preventDefault();const r=await fetch('/api/sesion',{method:'POST',body:JSON.stringify({usuario:$('#u').value,clave:$('#c').value})});
if(!r.ok){$('[role=alert]').textContent='Usuario o clave incorrectos';return}token=(await r.json()).token;$('#ingreso').hidden=true;$('#listado').hidden=false;cargar()};
$('#p').onchange=cargar;
</script></body></html>`;

function leer(req) {
  return new Promise((ok, mal) => {
    let t = '';
    req.on('data', (c) => (t += c));
    req.on('end', () => {
      try { ok(t ? JSON.parse(t) : {}); } catch (e) { mal(e); }
    });
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  const json = (codigo, cuerpo) => {
    res.writeHead(codigo, { 'content-type': 'application/json; charset=utf-8' });
    res.end(cuerpo === undefined ? undefined : JSON.stringify(cuerpo));
  };
  if (url.pathname === '/salud') return json(200, { ok: true });
  if (url.pathname === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(PAGINA);
  }
  let cuerpo;
  try { cuerpo = (await leer(req)) ?? {}; } catch { return json(400, { error: 'JSON inválido' }); }

  if (url.pathname === '/api/sesion' && req.method === 'POST') {
    if (cuerpo.usuario !== 'qa' || cuerpo.clave !== 'qa123') return json(401, { error: 'Credenciales inválidas' });
    const token = randomUUID();
    tokens.add(token);
    return json(200, { token });
  }
  if (!tokens.has((req.headers.authorization || '').replace('Bearer ', ''))) return json(401, { error: 'Token inválido' });

  if (url.pathname === '/api/cotizacion' && req.method === 'GET') {
    const pais = PAISES[url.searchParams.get('pais')];
    const neto = PLANES[url.searchParams.get('plan')];
    if (!pais || !neto) return json(400, { error: 'País o plan inválido' });
    const impuesto = Math.round(neto * pais.impuesto * 100) / 100;
    return json(200, { moneda: pais.moneda, neto, impuesto, total: neto + impuesto });
  }
  if (url.pathname === '/api/lineas' && req.method === 'GET') {
    const p = url.searchParams.get('pais');
    return json(200, [...lineas.values()].filter((l) => !p || l.pais === p).map(ver));
  }
  if (url.pathname === '/api/lineas' && req.method === 'POST') {
    const { iccid, pais, plan } = cuerpo;
    if (typeof iccid !== 'string' || !/^89\d{17}$/.test(iccid)) return json(400, { error: 'ICCID inválido' });
    if (!PAISES[pais] || !PLANES[plan]) return json(400, { error: 'País o plan inválido' });
    if ([...lineas.values()].some((l) => l.iccid === iccid)) return json(409, { error: 'El ICCID ya existe' });
    return json(201, ver(alta(iccid, pais, plan, 'INACTIVA')));
  }
  if (url.pathname === '/api/lineas/masivo/estado' && req.method === 'POST') {
    const { ids, estado } = cuerpo;
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > 11) return json(400, { error: 'Cantidad de líneas inválida' });
    if (!ESTADOS.includes(estado)) return json(400, { error: 'Estado inválido' });
    if (ids.some((i) => !lineas.has(i))) return json(404, { error: 'Hay líneas inexistentes' });
    ids.forEach((i) => cambiar(lineas.get(i), estado));
    return json(202, { aceptadas: ids.length });
  }
  const [, id, accion] = url.pathname.match(/^\/api\/lineas\/([^/]+)(\/estado)?$/) || [];
  if (id) {
    const l = lineas.get(id);
    if (!l) return json(404, { error: 'Línea inexistente' });
    if (accion && req.method === 'PATCH') {
      if (!ESTADOS.includes(cuerpo.estado)) return json(400, { error: 'Estado inválido' });
      cambiar(l, cuerpo.estado);
      return json(202, ver(l));
    }
    if (!accion && req.method === 'GET') return json(200, ver(l));
    if (!accion && req.method === 'DELETE') { lineas.delete(id); return json(204); }
  }
  return json(404, { error: 'Ruta inexistente' });
}).listen(PUERTO, '127.0.0.1');
