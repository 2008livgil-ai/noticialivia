'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = __dirname;
const dataDir = path.join(root, 'data');
const dataFile = path.join(dataDir, 'database.json');
const port = Number(process.env.PORT || 3000);

const admin = {
  username: 'Lívia (Editora-Chefe)',
  email: 'livia@2008',
  password: '654321',
  role: 'admin'
};

const initialPosts = [
  {
    id: 'post-1',
    createdAt: 2000,
    headline: 'O Primeiro Capítulo de 365 Dias: Um Novo Começo Cheio de Luz',
    category: 'Momentos Especiais',
    text: 'Hoje inauguramos oficialmente as páginas digitais deste ano extraordinário. Cada fotografia e vídeo arquivado aqui conta uma história real, um sorriso espontâneo e as pequenas conquistas que transformam dias comuns em memórias eternas.\n\nAssine gratuitamente para revelar todas as imagens e gravações desta edição.',
    mediaType: 'image',
    mediaData: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80',
    caption: 'Paisagem dourada marcando o início da jornada anual. Foto: Arquivo da Redação.',
    date: 'Edição de Estreia • 2026',
    author: 'Por Lívia'
  },
  {
    id: 'post-2',
    createdAt: 1000,
    headline: 'Em Movimento: Bastidores e Registros em Vídeo do Dia a Dia',
    category: 'Viagens & Passeios',
    text: 'Alguns momentos pedem mais do que uma fotografia estática — pedem movimento e a sensação viva de acompanhar cada passeio. Confira este registro audiovisual de demonstração na edição.',
    mediaType: 'video',
    mediaData: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
    caption: 'Registro em vídeo capturado ao ar livre. Vídeo: Arquivo Digital.',
    date: 'Edição Audiovisual • 2026',
    author: 'Por Lívia'
  }
];

if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

function loadDatabase() {
  try {
    if (fs.existsSync(dataFile)) {
      return JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    }
  } catch (error) {
    console.error('Não foi possível ler o banco:', error.message);
  }
  return { posts: [...initialPosts], users: [] };
}

let database = loadDatabase();

function saveDatabase() {
  fs.writeFileSync(dataFile, JSON.stringify(database, null, 2));
}

const tokens = new Map();

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const digest = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${digest}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.startsWith('scrypt:')) return false;
  const [, salt, digest] = stored.split(':');
  const candidate = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(digest, 'hex'), Buffer.from(candidate, 'hex'));
}

function getAdminFromRequest(req) {
  const authorization = req.headers.authorization || '';
  if (!authorization.startsWith('Bearer ')) return null;
  const token = authorization.slice(7);
  const session = tokens.get(token);
  return session && session.role === 'admin' ? session : null;
}

function publicUser(user) {
  return { username: user.username, email: user.email, role: user.role };
}

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 30 * 1024 * 1024) {
        reject(new Error('Arquivo muito grande'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
  });
}

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  try {
    if (pathname === '/api/posts' && req.method === 'GET') {
      return sendJson(res, 200, database.posts);
    }

    if (pathname.startsWith('/api/posts/') && req.method === 'PUT') {
      if (!getAdminFromRequest(req)) return sendJson(res, 401, { error: 'Acesso negado' });
      const id = pathname.slice('/api/posts/'.length);
      const post = await readJson(req);
      if (!post || post.id !== id) return sendJson(res, 400, { error: 'Matéria inválida' });
      database.posts = [post, ...database.posts.filter(item => item.id !== id)];
      saveDatabase();
      return sendJson(res, 200, database.posts);
    }

    if (pathname.startsWith('/api/posts/') && req.method === 'DELETE') {
      if (!getAdminFromRequest(req)) return sendJson(res, 401, { error: 'Acesso negado' });
      const id = pathname.slice('/api/posts/'.length);
      database.posts = database.posts.filter(item => item.id !== id);
      saveDatabase();
      return sendJson(res, 200, database.posts);
    }

    if (pathname === '/api/users' && req.method === 'GET') {
      return sendJson(res, 200, database.users.map(publicUser));
    }

    if (pathname.startsWith('/api/users/') && req.method === 'PUT') {
      const email = decodeURIComponent(pathname.slice('/api/users/'.length)).toLowerCase();
      const user = await readJson(req);
      if (!user || !user.username || !user.email || !user.password) {
        return sendJson(res, 400, { error: 'Usuário inválido' });
      }
      const existing = database.users.find(item => item.email === email);
      const nextUser = {
        username: user.username,
        email,
        password: existing ? existing.password : hashPassword(user.password),
        role: 'reader'
      };
      database.users = [...database.users.filter(item => item.email !== email), nextUser];
      saveDatabase();
      return sendJson(res, 200, database.users.map(publicUser));
    }

    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const credentials = await readJson(req);
      const email = String(credentials.email || '').toLowerCase();
      const user = database.users.find(item => item.email === email);
      if (!user || !verifyPassword(String(credentials.password || ''), user.password)) {
        return sendJson(res, 401, { error: 'E-mail ou senha incorretos' });
      }
      const token = crypto.randomBytes(24).toString('hex');
      const session = { ...publicUser(user), token };
      tokens.set(token, session);
      return sendJson(res, 200, session);
    }

    if (pathname === '/api/auth/livia' && req.method === 'POST') {
      const credentials = await readJson(req);
      if (String(credentials.email || '').toLowerCase() !== admin.email ||
          String(credentials.password || '') !== admin.password) {
        return sendJson(res, 401, { error: 'Acesso negado' });
      }
      const token = crypto.randomBytes(24).toString('hex');
      const session = { username: admin.username, email: admin.email, role: admin.role, token };
      tokens.set(token, session);
      return sendJson(res, 200, session);
    }

    let relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const filePath = path.resolve(root, relativePath);
    if (!filePath.startsWith(root + path.sep) && filePath !== path.join(root, 'index.html')) {
      return sendJson(res, 403, { error: 'Acesso negado' });
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      return sendJson(res, 404, { error: 'Não encontrado' });
    }
    const extension = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': mimeTypes[extension] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } catch (error) {
    sendJson(res, 400, { error: error.message || 'Requisição inválida' });
  }
});

saveDatabase();
server.listen(port, '0.0.0.0', () => {
  console.log(`Vida da Lívia disponível em http://localhost:${port}`);
});
