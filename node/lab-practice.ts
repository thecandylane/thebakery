// Stock practice targets. Only the desk pulls images; every service starts on the existing Lab fence.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { LabTarget, PracticeAccount, PracticeCopy, PracticeKind } from '../client/lab-types.ts';
import { answers, boxOf, docker, dockerLines, down, imageId, service, up } from './lab-net.ts';

const WP = 'wordpress@sha256:ffef0dca1f0fc4357bfef3856ebd1ba18f7b394378277122eaa4524ca2619d43'; // 6.9.1 PHP 8.3 Apache, multi-platform index
const MARIA = 'mariadb@sha256:a106fece95d9c406df814614fb6c7922df0687a04b38810c794223e12758eca0'; // 11.4.14, multi-platform index
// Multi-platform index digests published on Docker Hub, for the same recipe on every machine.
export const STOCK = {
  wordpress: { port: 80, images: { web: WP, db: MARIA } },
  vampi: { port: 5000, images: { web: 'erev0s/vampi@sha256:d3d562f8fc1660767228018cc9f48a26782321a3f142f319b13592061284bd71' } },
  crapi: { port: 80, images: {
    web: 'crapi/crapi-web@sha256:b27d246c646bd33898e7d1d2095b6e7576c0993a7b81a73aa7386929493d7151',
    identity: 'crapi/crapi-identity@sha256:5d1db5b3ba8e02bc68711ec6fc4e35ed7cd8b87e63785ece9e7ff5b5e36c5260',
    community: 'crapi/crapi-community@sha256:8ba0c7eda86ae065a673f1fa554d0109a24f25c5a8d65097ae024e5ee715c54e',
    workshop: 'crapi/crapi-workshop@sha256:d4d2d94d35a31e211b04d5a771881f5ae13e358e8fa0804463ae3bace05dd815',
    postgres: 'postgres@sha256:834a046089d76edd1d2e81c4741f3ad5d1853646ededc86c2708936aad31c1ed', // 14.24
    mongo: 'mongo@sha256:52c42cbab240b3c5b1748582cc13ef46d521ddacae002bbbda645cebed270ec0', // 4.4.29
    mail: 'crapi/mailhog@sha256:015c23f79d40c9dc1800cd0a458503b89aeda3b585a12c37d53829d6c7d61fdd',
    gateway: 'crapi/gateway-service@sha256:97dade9daf0e758547b1686e2d3303c8c9b79838167f728a9211f0ee1f4622b0',
    chatbot: 'crapi/crapi-chatbot@sha256:36d274d54182a8baddba7ede17282035bb43ab9cb9cf87927e1fe7109901e0aa',
    chroma: 'chromadb/chroma@sha256:1e0b73a187a28757c572acba508c46f48c9e8b0acaf5c20e6d95cdedce1acdf6',
  } },
} as const;
const CRAPI_NAMES = ['postgresdb', 'mongodb', 'mailhog', 'crapi-identity', 'crapi-community', 'crapi-workshop', 'crapi-web', 'crapi-chatbot', 'chromadb'];
export const reservedPracticeName = (name: string) => name === 'wordpress-db' || CRAPI_NAMES.includes(name);
export function practiceTarget(kind: unknown, taken: string[]): LabTarget {
  if (typeof kind !== 'string' || !Object.hasOwn(STOCK, kind)) throw new Error('Which practice target?');
  const k = kind as PracticeKind;
  if (taken.includes(k)) throw new Error(`There is a ${k} already`);
  if (k === 'crapi' && taken.some((n) => CRAPI_NAMES.includes(n)) || k === 'wordpress' && taken.includes('wordpress-db')) throw new Error('A practice service name is already in use');
  return { name: k, practice: k, port: STOCK[k].port, copy: '' };
}

// Save the recipe's registry digest and the immutable local image ID. Get also upgrades older saved recipes.
export async function getPractice(t: LabTarget, line: (s: string) => void): Promise<LabTarget> {
  const recipe = STOCK[t.practice!], images: Record<string, PracticeCopy> = {};
  for (const [name, digest] of Object.entries(recipe.images)) {
    line(`Getting ${name}`);
    if (!await imageId(digest)) await dockerLines(['pull', digest], line, 30 * 60000);
    const copy = await imageId(digest);
    if (!copy) throw new Error(`Could not get ${name}`);
    images[name] = { digest, copy };
  }
  return { ...t, images, copy: images.web!.copy };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function ready(box: string, args: string[], what: string): Promise<void> {
  for (let n = 0; n < 90; n++) {
    try { await docker(['exec', box, ...args], { wait: 5000 }); return; } catch { await sleep(2000); }
  }
  throw new Error(`${what} did not become ready`);
}
const ROLES = ['administrator', 'editor', 'author', 'contributor', 'subscriber'];
const INSTALL = readFileSync(join(import.meta.dirname, 'lab-wordpress.php'), 'utf8');

async function wordpress(lab: string, t: LabTarget, pluginDir: string | undefined): Promise<void> {
  const dbPass = randomBytes(24).toString('hex'), rootPass = randomBytes(24).toString('hex');
  await service(lab, t.name, { name: `${t.name}.db`, alias: 'wordpress-db', port: 3306, copy: t.images!.db!.copy,
    env: { MARIADB_DATABASE: 'wordpress', MARIADB_USER: 'wordpress', MARIADB_PASSWORD: dbPass, MARIADB_ROOT_PASSWORD: rootPass } });
  await ready(boxOf(lab, `${t.name}.db`), ['healthcheck.sh', '--connect', '--innodb_initialized'], 'WordPress database');
  await service(lab, t.name, { name: t.name, alias: t.name, port: t.port, copy: t.copy, primary: true,
    env: { WORDPRESS_DB_HOST: 'wordpress-db:3306', WORDPRESS_DB_USER: 'wordpress', WORDPRESS_DB_NAME: 'wordpress', WORDPRESS_DB_PASSWORD: dbPass,
      WORDPRESS_CONFIG_EXTRA: "define('WP_HTTP_BLOCK_EXTERNAL', true); define('AUTOMATIC_UPDATER_DISABLED', true); define('DISABLE_WP_CRON', true); define('WP_HOME', 'http://wordpress'); define('WP_SITEURL', 'http://wordpress');" } });
  if (!await answers(lab, t)) throw new Error('WordPress did not answer');
  const box = boxOf(lab, t.name);
  const accounts: PracticeAccount[] = ROLES.map((role) => ({ role, user: role, password: randomBytes(18).toString('hex') }));
  // The accounts are practice-only, passed on stdin, and stored outside the document root in the disposable container.
  await docker(['exec', '-i', box, 'sh', '-c', 'umask 077; cat > /tmp/lab-accounts.json'], { input: JSON.stringify(accounts) });
  await docker(['exec', '-i', box, 'sh', '-c', 'cat > /tmp/lab-install.php'], { input: INSTALL });
  await docker(['exec', box, 'php', '/tmp/lab-install.php'], { wait: 90000 });
  if (t.plugin && pluginDir) {
    // Some stock images already contain a bundled plugin. Replace its entire directory.
    await docker(['exec', box, 'rm', '-rf', `/var/www/html/wp-content/plugins/${t.plugin.slug}`]);
    await docker(['cp', pluginDir, `${box}:/var/www/html/wp-content/plugins/${t.plugin.slug}`], { wait: 90000 });
    // Activate as the web user. No plugin code runs on the host or with a network outside the fence.
    const activate = `require '/var/www/html/wp-load.php'; require_once ABSPATH . 'wp-admin/includes/plugin.php'; $plugins = get_plugins('/${t.plugin.slug}'); $main = '${t.plugin.slug}.php'; if (!isset($plugins[$main])) { if (count($plugins) !== 1) { fwrite(STDERR, 'Could not identify the main plugin file'); exit(2); } $main = array_key_first($plugins); } $r = activate_plugin('${t.plugin.slug}/' . $main); if (is_wp_error($r)) { fwrite(STDERR, 'Plugin activation failed: ' . $r->get_error_message()); exit(3); }`;
    await docker(['exec', '--user', 'www-data', box, 'php', '-r', activate], { wait: 90000 });
  }
}

export async function practiceAccounts(lab: string, t: LabTarget): Promise<PracticeAccount[]> {
  if (t.practice !== 'wordpress') throw new Error('This target has no seeded roles');
  try {
    const accounts = JSON.parse(await docker(['exec', boxOf(lab, t.name), 'cat', '/tmp/lab-accounts.json'])) as PracticeAccount[];
    if (!Array.isArray(accounts) || accounts.length !== ROLES.length || !ROLES.every((role, i) => accounts[i]?.role === role && accounts[i]?.user === role && /^[a-f0-9]{36}$/.test(accounts[i]?.password))) throw new Error('Invalid practice accounts');
    return accounts;
  }
  catch { throw new Error('Start WordPress to see its accounts'); }
}

// The access-control exercises use the upstream core services. All their aliases are private to this Lab.
async function startCrapi(lab: string, t: LabTarget, line: (s: string) => void): Promise<void> {
  const password = randomBytes(18).toString('hex'), key = randomBytes(24).toString('hex');
  const db = { DB_NAME: 'crapi', DB_USER: 'admin', DB_PASSWORD: password, DB_HOST: 'postgresdb', DB_PORT: '5432' };
  const mongo = { MONGO_DB_HOST: 'mongodb', MONGO_DB_PORT: '27017', MONGO_DB_USER: 'admin', MONGO_DB_PASSWORD: password, MONGO_DB_NAME: 'crapi' };
  const base = { ...db, ...mongo, LOG_LEVEL: 'INFO', IDENTITY_SERVICE: 'crapi-identity:8080', TLS_ENABLED: 'false' };
  // The identity service ends at once when one of these is missing. The mail and TLS ones are the recipe's own stand-ins: nothing here can send mail out, and TLS is off.
  const wanted = { ENABLE_SHELL_INJECTION: 'false', ENABLE_LOG4J: 'false', SMTP_HOST: 'smtp.example.com', SMTP_PORT: '587', SMTP_EMAIL: 'user@example.com', SMTP_PASS: 'none', SMTP_FROM: 'no-reply@example.com', SMTP_AUTH: 'true', SMTP_STARTTLS: 'true',
    TLS_KEYSTORE_TYPE: 'PKCS12', TLS_KEYSTORE: 'classpath:certs/server.p12', TLS_KEYSTORE_PASSWORD: 'passw0rd', TLS_KEY_PASSWORD: 'passw0rd', TLS_KEY_ALIAS: 'identity' };
  const start = async (name: string, alias: string, port: number, env: Record<string, string> = {}, args?: string[], primary = false) => {
    line(`Starting ${alias}`);
    const localName = primary ? t.name : `${t.name}.${name}`;
    await service(lab, t.name, { name: localName, alias, port, copy: t.images![name]!.copy, env, args, primary });
    if (!await answers(lab, { name: alias, port, copy: '' })) throw new Error(`${alias} did not answer`);
    return boxOf(lab, localName);
  };
  const pg = await start('postgres', 'postgresdb', 5432, { POSTGRES_USER: 'admin', POSTGRES_PASSWORD: password, POSTGRES_DB: 'crapi' }, ['postgres', '-c', 'max_connections=100']);
  await ready(pg, ['pg_isready', '-h', '127.0.0.1'], 'Postgres');
  await start('mongo', 'mongodb', 27017, { MONGO_INITDB_ROOT_USERNAME: 'admin', MONGO_INITDB_ROOT_PASSWORD: password });
  await start('mail', 'mailhog', 8025, { MH_MONGO_URI: `admin:${password}@mongodb:27017`, MH_STORAGE: 'mongodb' });
  await start('gateway', 'api.mypremiumdealership.com', 443);
  const identity = await start('identity', 'crapi-identity', 8080, { ...base, ...wanted, SERVER_PORT: '8080', JWT_SECRET: key, JWT_EXPIRATION: '604800000', MAILHOG_HOST: 'mailhog', MAILHOG_PORT: '1025', MAILHOG_DOMAIN: 'example.com', API_GATEWAY_URL: 'https://api.mypremiumdealership.com' });
  await ready(identity, ['/app/health.sh'], 'crAPI identity');
  const community = await start('community', 'crapi-community', 8087, { ...base, SERVER_PORT: '8087' });
  await ready(community, ['/app/health.sh'], 'crAPI community');
  const workshop = await start('workshop', 'crapi-workshop', 8000, { ...base, SERVER_PORT: '8000', SECRET_KEY: key, API_GATEWAY_URL: 'https://api.mypremiumdealership.com', FILES_LIMIT: '1000', GUNICORN_WORKERS: '2', GUNICORN_TIMEOUT: '120', GUNICORN_MAX_REQUESTS: '1000', GUNICORN_MAX_REQUESTS_JITTER: '50', DB_CONN_MAX_AGE: '600' });
  await ready(workshop, ['/app/health.sh'], 'crAPI workshop');
  await start('chroma', 'chromadb', 8000, { IS_PERSISTENT: 'TRUE' });
  await start('chatbot', 'crapi-chatbot', 5002, { ...base, SERVER_PORT: '5002', WEB_SERVICE: 'crapi', CHROMA_HOST: 'chromadb', CHROMA_PORT: '8000' });
  await start('web', t.name, 80, { COMMUNITY_SERVICE: 'crapi-community:8087', IDENTITY_SERVICE: 'crapi-identity:8080', WORKSHOP_SERVICE: 'crapi-workshop:8000', CHATBOT_SERVICE: 'crapi-chatbot:5002', MAILHOG_WEB_SERVICE: 'mailhog:8025', TLS_ENABLED: 'false' }, undefined, true);
}

export async function startPractice(lab: string, t: LabTarget, pluginDir: string | undefined, line: (s: string) => void): Promise<void> {
  if (!t.practice) return up(lab, t);
  if (!t.images || !t.copy) throw new Error('Get the target first');
  for (const [name, digest] of Object.entries(STOCK[t.practice].images)) {
    const part = t.images[name];
    if (!part?.copy || part.digest !== digest || await imageId(digest) !== part.copy) throw new Error('The pinned recipe has changed or a copy is missing. Get it again');
  }
  if (t.copy !== t.images.web?.copy) throw new Error('The pinned recipe has changed. Get it again');
  if (t.plugin && !pluginDir) throw new Error('The cached plugin is missing');
  await down(lab, t.name);
  try {
    if (t.practice === 'wordpress') await wordpress(lab, t, pluginDir);
    else if (t.practice === 'crapi') await startCrapi(lab, t, line);
    else {
      await service(lab, t.name, { name: t.name, alias: t.name, port: t.port, copy: t.copy, primary: true, env: { vulnerable: '1' } });
      if (!await answers(lab, t)) throw new Error('VAmPI did not answer');
      await docker(['exec', boxOf(lab, t.name), 'python', '-c', 'import urllib.request; urllib.request.urlopen("http://127.0.0.1:5000/createdb").read()']);
    }
  } catch (e) { await down(lab, t.name); throw e; }
}
