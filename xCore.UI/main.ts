import { app, BrowserWindow, ipcMain, Menu, nativeImage, screen, Tray, shell, dialog } from 'electron';
import * as path from 'path';
import * as url from 'url';
import * as os from 'os';
var pjson = require('./package.json');

const log = require('electron-log');
const { autoUpdater } = require('electron-updater');
const fs = require('fs');
const readChunk = require('read-chunk');

// Set the log level to info. This is only for logging in this Electron main process.
log.transports.file.level = 'info';

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  writeLog('Another instance of node is running. Quitting this instance.');
  app.quit();
} else {
  app.on('second-instance', (event, commandLine, workingDirectory) => {
    writeLog('Another instance of node is running. Attempting to show the UI.');

    // Someone tried to run a second instance, we should focus our window.
    if (mainWindow) {
      // If not visible, ensure we show it.
      if (!mainWindow.isVisible()) {
        mainWindow.show();
      }

      // If minimized, ensure we restore it.
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }

      // Eventually put focus on the window.
      mainWindow.focus();
    }
  });
}

if (os.arch() === 'arm') {
  writeLog('ARM: Disabling hardware acceleration.');
  app.disableHardwareAcceleration();
}

enum DaemonState {
  Unknown = 0,
  Starting = 1,
  Started = 2,
  Changing = 3,
  Stopping = 4,
  Stopped = 5,
  Failed = 6
}

interface Chain {
  name: string;
  tooltip: string;
  networkname: string;
  port?: number;
  rpcPort?: number;
  apiPort?: number;
  wsPort?: number;
  network: string;
  mode?: string;
  genesisDate?: Date;
  path?: string;
  datafolder?: string;
  upgradedbonversion: string;
}

interface Settings {
  openAtLogin: boolean;
  showInTaskbar: boolean;
}

// We don't want to support auto download.
autoUpdater.autoDownload = false;

// Keep a global reference of the window object, if you don't, the window will
// be closed automatically when the JavaScript object is garbage collected.
let mainWindow = null;
let daemonState: DaemonState;
let contents = null;
let currentNetwork: Chain;
let settings: Settings;
let hasDaemon = false;

const args = process.argv.slice(1);
const serve = args.some(val => val === '--serve');
const coin = { identity: 'x42', tooltip: 'xCore' };

require('electron-context-menu')({
  showInspectElement: serve
});

process.on('uncaughtException', (error) => {
  writeLog('Uncaught exception happened:');
  writeLog('Error: ' + error);
});

// New function to check time synchronization
function checkTimeSync(): Promise<boolean> {
  return new Promise((resolve) => {
    const https = require('https');
    const options = {
      hostname: 'worldtimeapi.org',
      path: '/api/ip',
      method: 'GET',
      timeout: 5000 // 5 seconds timeout
    };

    const req = https.request(options, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        resolve(false);
        return;
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          const apiData = JSON.parse(data);
          const apiTime = new Date(apiData.datetime);
          const localTime = new Date();
          const diff = Math.abs(apiTime.getTime() - localTime.getTime());
          const threshold = 30 * 1000; // 30 seconds threshold
          resolve(diff > threshold);
        } catch (e) {
          console.error('Error parsing time API response:', e);
          resolve(false);
        }
      });
    });

    req.on('error', (e) => {
      console.error('Time sync check request error:', e);
      resolve(false);
    });

    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });

    req.end();
  });
}

ipcMain.on('start-daemon', async (event, arg: Chain) => {
  if (daemonState === DaemonState.Started) {
    writeLog('Main process was instructed to start daemon, but it is already running. Ignoring request.');
    event.returnValue = 'OK';
    return;
  }

  if (pjson.upgradedbonversion) {
    arg.upgradedbonversion = pjson.version;
  }

  daemonState = DaemonState.Starting;

  // Validate the incoming chain argument
  assert(isNumber(arg.port));
  assert(isNumber(arg.rpcPort));
  assert(isNumber(arg.apiPort));
  assert(isNumber(arg.wsPort));
  assert(arg.network.length < 20);

  currentNetwork = arg;

  writeLog(currentNetwork);

  // Time synchronization check
  try {
    const isOutOfSync = await checkTimeSync();
    if (isOutOfSync) {
      const options = {
        type: 'warning',
        buttons: ['OK', 'Cancel'],
        title: 'Time Synchronization Warning',
        message: 'Your system clock is out of sync. This may cause issues with staking. Do you want to continue?',
        detail: 'Please synchronize your clock with an NTP server before proceeding.',
        defaultId: 1, // Default to Cancel
        cancelId: 1
      };
      const result = dialog.showMessageBoxSync(mainWindow, options);
      if (result === 1) { // User canceled
        event.returnValue = 'Time out of sync. User canceled staking.';
        daemonState = DaemonState.Stopped;
        return;
      }
    }
  } catch (error) {
    writeLog('Error during time synchronization check: ' + error);
  }

  if (arg.mode === 'manual') {
    daemonState = DaemonState.Started;
    const msg = 'xCore was started in development mode. This requires the user to be running the daemon manually.';
    writeLog(msg);
    event.returnValue = msg;
  } else {
    startDaemon(currentNetwork);
    event.returnValue = 'OK';
  }
});

// ... [Rest of the existing code remains unchanged]
