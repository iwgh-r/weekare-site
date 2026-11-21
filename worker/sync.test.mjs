// Run: node worker/sync.test.mjs  (from weekare-site)
// Exercises pairing, the connected-device list and disconnecting a device against an in-memory bucket.
import assert from 'node:assert/strict';
import {handleSync} from './sync.mjs';

const store = new Map();
let etags = 0;
const object = (key, v) => ({key, etag: v.etag, customMetadata: v.meta, body: v.body, text: async () => v.body, json: async () => JSON.parse(v.body)});
const BUCKET = {
  async get(key) { const v = store.get(key); return v ? object(key, v) : null; },
  async head(key) { const v = store.get(key); return v ? object(key, v) : null; },
  async put(key, body, options = {}) {
    const previous = store.get(key);
    if (options.onlyIf?.etagMatches && previous?.etag !== options.onlyIf.etagMatches) return null;
    if (options.onlyIf?.etagDoesNotMatch === '*' && previous) return null;
    store.set(key, {body: String(body), etag: 'e' + (++etags), meta: options.customMetadata});
    return {};
  },
  async delete(key) { store.delete(key); },
  async list({prefix}) { return {objects: [...store.keys()].filter(k => k.startsWith(prefix)).map(k => object(k, store.get(k))), truncated: false}; },
};

async function call(method, body, token) {
  const headers = {'Content-Type': 'application/json'};
  if (token) headers.Authorization = 'Bearer ' + token;
  const url = new URL('https://weekare.test/api/planner');
  const response = await handleSync(new Request(url, {method, headers, body: body ? JSON.stringify(body) : undefined}), {BUCKET}, url);
  return [response.status, response.status === 204 ? null : await response.json().catch(() => null)];
}

const [, pc] = await call('POST', {action: 'create', name: 'Windows PC'});
const [, invite] = await call('POST', {action: 'invite'}, pc.token);
const [, phone] = await call('POST', {action: 'join', invite: invite.invite, name: 'Android 휴대폰'});
assert.equal((await call('POST', {action: 'join', invite: invite.invite}))[0], 410, 'an invite works only once');

let [, list] = await call('POST', {action: 'devices'}, pc.token);
assert.equal(list.devices.length, 2);
assert.equal(list.devices.find(d => d.current).name, 'Windows PC');
const other = list.devices.find(d => !d.current);
assert.equal(other.name, 'Android 휴대폰');

assert.deepEqual((await call('POST', {action: 'revoke', device: other.id}, pc.token))[1], {revoked: true});
assert.equal((await call('GET', null, phone.token))[0], 401, 'a disconnected device can no longer sync');
[, list] = await call('POST', {action: 'devices'}, pc.token);
assert.equal(list.devices.length, 1);
assert.equal((await call('POST', {action: 'devices'}, 'x'.repeat(43)))[0], 401);

console.log('sync server: all checks passed');
