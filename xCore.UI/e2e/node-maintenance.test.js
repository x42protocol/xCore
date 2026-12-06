// Run with: node --test e2e/node-maintenance.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {nodeDirectory, stopNode, clearPeers, moveChainData} = require('../node-maintenance');

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'xcore-maintenance-test-'));
  t.after(() => fs.rm(root, {recursive: true, force: true}));
  return root;
}

test('peer cleanup waits for the managed node to exit and touches only the peer file', async t => {
  const directory = await fixture(t);
  await fs.writeFile(path.join(directory, 'fixture.wallet.json'), 'sample');
  const server = `
    const fs = require('fs'), path = require('path');
    const root = process.argv[1];
    const api = require('http').createServer((req, res) => {
      if (req.method === 'GET' && req.url === '/api/node/status') {
        return res.end(JSON.stringify({processId: process.pid, dataDirectoryPath: root}));
      }
      if (req.method === 'POST' && req.url === '/api/node/shutdown') {
        res.end('true');
        return setTimeout(() => {
          fs.writeFileSync(path.join(root, 'peers.json'), 'last flush');
          api.close(() => process.exit(0));
        }, 60);
      }
      res.writeHead(404).end();
    });
    api.listen(0, '127.0.0.1', () => process.send(api.address().port));
  `;
  const child = spawn(process.execPath, ['-e', server, directory], {stdio:['ignore','ignore','ignore','ipc']});
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill(); });
  const [port] = await once(child, 'message');
  await assert.rejects(nodeDirectory(port, {pid: child.pid + 1}));
  assert.equal(await nodeDirectory(port, child), await fs.realpath(directory));
  await stopNode(port, child);
  assert.equal(await fs.readFile(path.join(directory, 'peers.json'), 'utf8'), 'last flush');
  await clearPeers(directory);
  await clearPeers(directory);
  assert.deepEqual(await fs.readdir(directory), ['fixture.wallet.json']);
});

test('a redownload moves chain stores together and preserves wallet, configuration and peers', async t => {
  const directory = await fixture(t);
  for (const name of ['blocks', 'chain', 'coindb']) {
    await fs.mkdir(path.join(directory, name));
    await fs.writeFile(path.join(directory, name, 'index'), 'example');
  }
  for (const name of ['fixture.wallet.json','x42.conf','peers.json']) {
    await fs.writeFile(path.join(directory,name), name);
  }
  await moveChainData(directory);
  const entries = await fs.readdir(directory);
  const backup = entries.find(name => name.startsWith('before-redownload-'));
  assert.deepEqual((await fs.readdir(path.join(directory, backup))).sort(), ['blocks','chain','coindb']);
  for (const name of ['fixture.wallet.json','x42.conf','peers.json']) {
    assert.equal(await fs.readFile(path.join(directory,name),'utf8'),name);
  }
  await moveChainData(directory);
  assert.deepEqual(await fs.readdir(directory), entries);
});

test('unexpected store types abort before moving any chain store', async t => {
  const directory = await fixture(t);
  await fs.mkdir(path.join(directory, 'blocks'));
  await fs.writeFile(path.join(directory, 'chain'), 'unexpected');
  await assert.rejects(moveChainData(directory), /Unexpected chain data entry/);
  assert.deepEqual((await fs.readdir(directory)).sort(), ['blocks','chain']);
});

test('a failed second rename restores the first chain store', async t => {
  const directory = await fixture(t);
  await fs.mkdir(path.join(directory, 'blocks'));
  await fs.mkdir(path.join(directory, 'chain'));
  const rename = fs.rename;
  t.mock.method(fs, 'rename', async (source, destination) => {
    if (source === path.join(directory, 'chain')) throw new Error('simulated disk failure');
    return rename(source, destination);
  });
  await assert.rejects(moveChainData(directory), /simulated disk failure/);
  assert.deepEqual((await fs.readdir(directory)).sort(), ['blocks', 'chain']);
});
