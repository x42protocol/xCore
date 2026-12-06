// Local-only maintenance for the node process spawned by xCore.
const fs = require('fs').promises;
const path = require('path');
const http = require('http');

function nodeRequest(port, endpoint, method) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1', port, path: '/api/node/' + endpoint, method,
      headers: method === 'POST' ? {'Content-Type': 'application/json'} : {}
    }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('error', reject);
      response.on('data', chunk => { body += chunk; });
      response.on('end', () => {
        if (response.statusCode !== 200) return reject(new Error('Node returned HTTP ' + response.statusCode));
        resolve(body);
      });
    });
    req.setTimeout(10000, () => req.destroy(new Error('Node request timed out.')));
    req.on('error', reject);
    req.end(method === 'POST' ? 'true' : undefined);
  });
}

async function nodeDirectory(port, child) {
  const status = JSON.parse(await nodeRequest(port, 'status', 'GET'));
  if (!child.pid || status.processId !== child.pid || typeof status.dataDirectoryPath !== 'string' ||
      !path.isAbsolute(status.dataDirectoryPath)) throw new Error('Could not verify the local node directory.');
  const directory = await fs.realpath(status.dataDirectoryPath);
  if (path.parse(directory).root === directory) throw new Error('Invalid node directory.');
  return directory;
}

function stopNode(port, child) {
  return new Promise((resolve, reject) => {
    if (child.exitCode !== null || child.signalCode !== null) return reject(new Error('Node already stopped.'));
    function cleanup() {
      clearTimeout(timer);
      child.removeListener('exit', onExit);
    }
    function onExit(code) {
      cleanup();
      if (code === 0) resolve();
      else reject(new Error('Node did not stop cleanly.'));
    }
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Timed out waiting for the node to exit.'));
    }, 120000);
    child.once('exit', onExit);
    nodeRequest(port, 'shutdown', 'POST').catch(error => {
      cleanup();
      reject(error);
    });
  });
}

async function clearPeers(directory) {
  try { await fs.unlink(path.join(directory, 'peers.json')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

const chainData = ['blocks', 'chain', 'coinview', 'coindb', 'common', 'provenheaders',
  'finalizedBlock', 'index', 'polls', 'contracts', 'txdb'];

async function moveChainData(directory) {
  // Renames on one volume keep old data recoverable. Never enumerate and remove wallet files.
  const entries = [];
  for (const name of chainData) {
    try {
      const stat = await fs.lstat(path.join(directory, name));
      if (!stat.isDirectory()) throw new Error('Unexpected chain data entry: ' + name);
      entries.push(name);
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  if (!entries.length) return;
  const backup = await fs.mkdtemp(path.join(directory, 'before-redownload-'));
  const moved = [];
  try {
    for (const name of entries) {
      await fs.rename(path.join(directory, name), path.join(backup, name));
      moved.push(name);
    }
  } catch (error) {
    for (const name of moved.reverse()) await fs.rename(path.join(backup, name), path.join(directory, name));
    await fs.rmdir(backup);
    throw error;
  }
}

module.exports = {nodeDirectory, stopNode, clearPeers, moveChainData};
